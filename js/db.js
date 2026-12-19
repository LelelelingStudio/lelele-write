/* =========================================================
 * lelele-write / db.js
 * IndexedDB 本地优先封装。零后端，所有书稿只存本机。
 * 仓库: books / chapters / characters / codex / timeline /
 *       foreshadows / fragments / images / annotations /
 *       checkins / settings
 * 规则:
 *  - 每条记录带 schemaVersion、createdAt、updatedAt
 *  - 删除当前一律硬删（hardDelete），不留不可见的软删孤儿记录；del/restore 仅保留备用
 *  - 外键统一 {targetId, targetType}，删除主条目时级联清理
 * ========================================================= */
(function () {
  'use strict';

  const DB_NAME = 'lelele-write';
  const DB_VERSION = 1;
  const SCHEMA_VERSION = 1;

  const STORES = {
    books: { keyPath: 'id', indexes: [['updatedAt', 'updatedAt']] },
    chapters: { keyPath: 'id', indexes: [['bookId', 'bookId'], ['bookId-order', ['bookId', 'order']]] },
    characters: { keyPath: 'id', indexes: [['bookId', 'bookId']] },
    codex: { keyPath: 'id', indexes: [['bookId', 'bookId']] },
    timeline: { keyPath: 'id', indexes: [['bookId', 'bookId']] },
    foreshadows: { keyPath: 'id', indexes: [['bookId', 'bookId']] },
    fragments: { keyPath: 'id', indexes: [['bookId', 'bookId']] },
    images: { keyPath: 'id', indexes: [['bookId', 'bookId'], ['owner', ['ownerType', 'ownerId']]] },
    annotations: { keyPath: 'id', indexes: [['chapterId', 'chapterId']] },
    checkins: { keyPath: 'id', indexes: [['bookId-date', ['bookId', 'date']]] },
    settings: { keyPath: 'key' }
  };

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        Object.keys(STORES).forEach(function (name) {
          const cfg = STORES[name];
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, { keyPath: cfg.keyPath });
            (cfg.indexes || []).forEach(function (idx) {
              store.createIndex(idx[0], idx[1], { unique: false });
            });
          }
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { dbPromise = null; reject(req.error); }; // 首败不缓存，允许下次重试
    });
    return dbPromise;
  }

  function uid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function now() { return Date.now(); }

  function tx(store, mode) {
    return openDb().then(function (db) {
      return db.transaction(store, mode).objectStore(store);
    });
  }

  function reqToPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  /* ---- 通用 CRUD ---- */

  async function put(store, record) {
    const t = await tx(store, 'readwrite');
    const ts = now();
    record.schemaVersion = SCHEMA_VERSION;
    record.createdAt = record.createdAt || ts;
    record.updatedAt = ts;
    if (!record.id) record.id = uid();
    await reqToPromise(t.put(record));
    return record;
  }

  async function get(store, id) {
    const t = await tx(store, 'readonly');
    return reqToPromise(t.get(id));
  }

  async function del(store, id) {
    // 软删除：写 trashedAt，不真删，便于回收站恢复
    const rec = await get(store, id);
    if (!rec) return false;
    rec.trashedAt = now();
    await put(store, rec);
    return true;
  }

  async function restore(store, id) {
    const rec = await get(store, id);
    if (!rec) return false;
    delete rec.trashedAt;
    await put(store, rec);
    return true;
  }

  async function hardDelete(store, id) {
    const t = await tx(store, 'readwrite');
    await reqToPromise(t.delete(id));
  }

  async function list(store, index, query) {
    const t = await tx(store, 'readonly');
    let req;
    if (index) req = t.index(index).getAll(query);
    else req = t.getAll();
    const all = await reqToPromise(req);
    return all.filter(function (r) { return !r.trashedAt; });
  }

  async function listAll(store) {
    const t = await tx(store, 'readonly');
    return reqToPromise(t.getAll());
  }

  async function bulkPut(store, records) {
    const t = await tx(store, 'readwrite');
    for (const r of records) await reqToPromise(t.put(r));
  }

  /* ---- 级联清理 ----
   * 删一本书 / 一章时，清掉挂在它下面的从属记录。
   */
  async function cascadeDeleteBook(bookId) {
    // 先取章节，硬删其批注；其余从属一并硬删，不留不可见的软删孤儿记录
    const chapters = await list('chapters', 'bookId', bookId);
    for (const ch of chapters) {
      const notes = await list('annotations', 'chapterId', ch.id);
      for (const n of notes) await hardDelete('annotations', n.id);
    }
    const related = [
      ['chapters', 'bookId'], ['characters', 'bookId'], ['codex', 'bookId'],
      ['timeline', 'bookId'], ['foreshadows', 'bookId'], ['fragments', 'bookId']
    ];
    for (const [store, field] of related) {
      const rows = await list(store, field, bookId);
      for (const r of rows) await hardDelete(store, r.id);
    }
    // checkins 只有 bookId-date 复合索引，无 bookId 单字段索引，全量过滤后硬删
    const checkinRows = await listAll('checkins');
    for (const r of checkinRows) {
      if (r.bookId === bookId) await hardDelete('checkins', r.id);
    }
    // 图片本体作为素材保留，不随书删除
  }

  async function cascadeDeleteChapter(chapterId) {
    const notes = await list('annotations', 'chapterId', chapterId);
    for (const n of notes) await hardDelete('annotations', n.id);

    // 伏笔：指向被删章的埋设/回收字段置空
    const foreshadows = await listAll('foreshadows');
    for (const f of foreshadows) {
      let changed = false;
      if (f.plantedChapter === chapterId) { f.plantedChapter = null; changed = true; }
      if (f.payoffChapter === chapterId) { f.payoffChapter = null; changed = true; }
      if (changed) await put('foreshadows', f);
    }

    // 人物：chapterRefs 剔除被删章
    const chars = await listAll('characters');
    for (const ch of chars) {
      const refs = (ch.chapterRefs || []).filter(function (r) { return r !== chapterId; });
      if (refs.length !== (ch.chapterRefs || []).length) { ch.chapterRefs = refs; await put('characters', ch); }
    }

    // 图片：归属被删章的 ownerId 置空（图片本体保留，避免误删素材）
    const imgs = await listAll('images');
    for (const img of imgs) {
      if (img.ownerType === 'chapter' && img.ownerId === chapterId) {
        img.ownerType = 'fragment'; img.ownerId = null;
        await put('images', img);
      }
    }
  }

  /* ---- 设置 ---- */
  async function getSetting(key, fallback) {
    const t = await tx('settings', 'readonly');
    const r = await reqToPromise(t.get(key));
    return r ? r.value : fallback;
  }

  async function setSetting(key, value) {
    const t = await tx('settings', 'readwrite');
    await reqToPromise(t.put({ key: key, value: value, updatedAt: now() }));
  }

  window.WDB = {
    SCHEMA_VERSION, uid, put, get, del, restore, hardDelete, list, listAll,
    bulkPut, cascadeDeleteBook, cascadeDeleteChapter, getSetting, setSetting,
    stores: Object.keys(STORES)
  };
})();
