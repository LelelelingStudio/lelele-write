/* lelele-write / import.js  JSON 备份导入（校验 + 一律新书落地 + 外键重映射） */
(function () {
  'use strict';

  async function importJson(file, mode) {
    mode = mode || 'replace'; // 当前统一按新书导入；mode 预留 skip/merge
    const text = await file.text();
    let data;
    try { data = JSON.parse(text); }
    catch (e) { throw new Error(window.WI18N.t('errBadJson') + e.message); }

    // 结构校验：book 为对象、chapters 为数组
    if (!data || typeof data.book !== 'object' || !Array.isArray(data.chapters)) {
      throw new Error(window.WI18N.t('errBadBackup'));
    }
    if (data.schemaVersion && data.schemaVersion > window.WDB.SCHEMA_VERSION) {
      throw new Error(window.WI18N.t('errNewerBackup'));
    }

    // 一律生成全新书稿与全新 id，避免覆盖本机同 ID 内容
    const book = await window.WStore.createBook(Object.assign({}, data.book, {
      id: undefined, coverColor: data.book.coverColor || '#4f6ef7', meta: {}
    }));

    try {
      await populate(book.id, data);
      if (data.settings && typeof data.settings === 'object') await window.WTheme.restore(data.settings);
    } catch (e) {
      // 中途失败：回滚刚建的孤儿书及其从属，避免留下半成品
      await window.WDB.cascadeDeleteBook(book.id);
      await window.WDB.hardDelete('books', book.id);
      throw e;
    }

    return { book: book, chapters: data.chapters.length };
  }

  async function populate(bookId, data) {
    const idMap = {};        // 旧章 id → 新章 id
    const charMap = {};      // 旧人物 id → 新人物 id
    const codexMap = {};     // 旧设定 id → 新设定 id

    // 章节
    for (const c of data.chapters) {
      const oldId = c.id;
      const row = await window.WStore.createChapter(bookId, Object.assign({}, c, {
        id: undefined, bookId: bookId,
        snapshots: Array.isArray(c.snapshots) ? c.snapshots : []
      }));
      idMap[oldId] = row.id;
    }

    // 人物（先建，再回填重映射后的关系）
    for (const r of (data.characters || [])) {
      const oldId = r.id;
      const clean = Object.assign({}, r, { id: undefined, bookId: bookId, relations: [], chapterRefs: [] });
      const row = await window.WDB.put('characters', clean);
      charMap[oldId] = row.id;
    }
    // 回填人物关系：targetId 重映射到新人物（miss 置空，不挂旧 id）；chapterRefs 重映射到新章
    for (const r of (data.characters || [])) {
      const rels = (r.relations || []).map(function (rel) {
        return Object.assign({}, rel, { targetId: charMap[rel.targetId] || null });
      });
      const refs = (r.chapterRefs || []).map(function (ref) {
        return idMap[ref] || null;
      }).filter(Boolean);
      await window.WDB.put('characters', Object.assign({},
        await window.WDB.get('characters', charMap[r.id]), { relations: rels, chapterRefs: refs }));
    }

    // 设定百科（先建，再回填 links 重映射）
    for (const r of (data.codex || [])) {
      const oldId = r.id;
      const clean = Object.assign({}, r, { id: undefined, bookId: bookId, links: [] });
      const row = await window.WDB.put('codex', clean);
      codexMap[oldId] = row.id;
    }
    for (const r of (data.codex || [])) {
      const links = (r.links || []).map(function (l) {
        return Object.assign({}, l, { targetId: codexMap[l.targetId] || charMap[l.targetId] || null });
      }).filter(function (l) { return l.targetId; });
      await window.WDB.put('codex', Object.assign({},
        await window.WDB.get('codex', codexMap[r.id]), { links: links }));
    }

    // 年表
    for (const r of (data.timeline || [])) {
      await window.WDB.put('timeline', Object.assign({}, r, {
        id: undefined, bookId: bookId,
        people: r.people || []
      }));
    }

    // 伏笔：埋设/回收章节重映射
    for (const r of (data.foreshadows || [])) {
      await window.WDB.put('foreshadows', Object.assign({}, r, {
        id: undefined, bookId: bookId,
        plantedChapter: idMap[r.plantedChapter] || null,
        payoffChapter: idMap[r.payoffChapter] || null
      }));
    }

    // 图片：旧图 id → 新图 id；ownerId 重映射到新章；正文稍后替换旧图 id
    const imgMap = {};
    for (const r of (data.images || [])) {
      const oldId = r.id;
      const row = await window.WDB.put('images', Object.assign({}, r, {
        id: undefined, bookId: bookId,
        ownerId: idMap[r.ownerId] || null
      }));
      imgMap[oldId] = row.id;
    }

    // 碎片、打卡（图片已单独处理）
    for (const key of ['fragments', 'checkins']) {
      for (const r of (data[key] || [])) {
        await window.WDB.put(storeName(key), Object.assign({}, r, { id: undefined, bookId: bookId }));
      }
    }

    // 章节正文里的图片标记：旧图 id 替换为新图 id
    for (const c of data.chapters) {
      if (!c.content) continue;
      const fresh = await window.WDB.get('chapters', idMap[c.id]);
      if (!fresh) continue;
      fresh.content = c.content.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function (m, alt, src) {
        const nid = imgMap[src] || src;
        return '![' + alt + '](' + nid + ')';
      });
      await window.WDB.put('chapters', fresh);
    }

    // 批注：章节 id 重映射；挂不到现存章的跳过，不悬空
    for (const n of (data.annotations || [])) {
      const chapterId = idMap[n.chapterId] || null;
      if (!chapterId) continue;
      await window.WDB.put('annotations', Object.assign({}, n, {
        id: undefined, chapterId: chapterId
      }));
    }
  }

  function storeName(key) {
    const map = { characters: 'characters', codex: 'codex', timeline: 'timeline',
      foreshadows: 'foreshadows', fragments: 'fragments', images: 'images', checkins: 'checkins' };
    return map[key] || key;
  }

  window.WImport = { importJson };
})();
