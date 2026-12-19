/* =========================================================
 * lelele-write / store.js
 * 业务数据访问：书、章、人物、设定、时间线、伏笔、碎片、
 * 图片、批注、打卡。外键与完整性规则集中在这里。
 * ========================================================= */
(function () {
  'use strict';
  const DB = window.WDB;

  /* ---------- 书 ---------- */
  async function createBook(data) {
    const book = Object.assign({
      title: (window.WI18N && window.WI18N.t('untitledBook')) || '未命名书稿', author: '', genre: 'memoir',
      goalWords: 0, status: 'writing', coverColor: '#4f6ef7',
      shape: 'rect', ratio: '3:4', coverImage: null,
      meta: {}, chapters: 0
    }, data || {});
    return DB.put('books', book);
  }

  function listBooks() { return DB.list('books'); }
  function getBook(id) { return DB.get('books', id); }

  async function updateBook(id, patch) {
    const b = await DB.get('books', id);
    if (!b) return null;
    Object.assign(b, patch);
    return DB.put('books', b);
  }

  async function deleteBook(id) {
    await DB.cascadeDeleteBook(id);
    return DB.hardDelete('books', id);
  }

  /* ---------- 章 ---------- */
  async function listChapters(bookId) {
    const rows = await DB.list('chapters', 'bookId', bookId);
    return rows.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  }

  async function createChapter(bookId, data) {
    const chapters = await listChapters(bookId);
    const chapter = Object.assign({
      bookId: bookId, volume: 1, title: (window.WI18N && window.WI18N.t('newChapterTitle')) || '新章节', order: chapters.length,
      content: '', status: 'planned', snapshots: []
    }, data || {});
    return DB.put('chapters', chapter);
  }

  function getChapter(id) { return DB.get('chapters', id); }

  async function updateChapter(id, patch) {
    const c = await DB.get('chapters', id);
    if (!c) return null;
    Object.assign(c, patch);
    return DB.put('chapters', c);
  }

  async function deleteChapter(id) {
    await DB.cascadeDeleteChapter(id);
    return DB.hardDelete('chapters', id);
  }

  /* 章节快照：每章保留最近 10 个，手动里程碑(starred)永久 */
  const SNAPSHOT_LIMIT = 10;
  async function addSnapshot(chapterId, label, starred) {
    const c = await DB.get('chapters', chapterId);
    if (!c) return null;
    c.snapshots = c.snapshots || [];
    c.snapshots.push({
      id: DB.uid(), label: label || (window.WI18N && window.WI18N.t('snapshotLabelDefault')) || '快照', starred: !!starred,
      createdAt: Date.now(), title: c.title, content: c.content
    });
    const keep = c.snapshots.filter(function (s) { return s.starred; });
    const recent = c.snapshots.filter(function (s) { return !s.starred; })
      .slice(-SNAPSHOT_LIMIT);
    c.snapshots = keep.concat(recent);
    return DB.put('chapters', c);
  }

  /* 快照：查看历史、恢复、删除单条 */
  async function listSnapshots(chapterId) {
    const c = await DB.get('chapters', chapterId);
    return (c && c.snapshots) || [];
  }

  async function restoreSnapshot(chapterId, snapshotId) {
    const c = await DB.get('chapters', chapterId);
    if (!c) return null;
    const snap = (c.snapshots || []).find(function (s) { return s.id === snapshotId; });
    if (!snap) return null;
    // 恢复前先把当前正文存一个快照，便于回退
    c.snapshots = c.snapshots || [];
    c.snapshots.push({
      id: DB.uid(), label: (window.WI18N && window.WI18N.t('snapshotBeforeRestore')) || '恢复前',
      starred: false, createdAt: Date.now(), title: c.title, content: c.content
    });
    c.content = snap.content;
    c.title = snap.title || c.title;
    return DB.put('chapters', c);
  }

  async function deleteSnapshot(chapterId, snapshotId) {
    const c = await DB.get('chapters', chapterId);
    if (!c) return null;
    c.snapshots = (c.snapshots || []).filter(function (s) { return s.id !== snapshotId; });
    return DB.put('chapters', c);
  }

  /* ---------- 人物 ---------- */
  async function listCharacters(bookId) { return DB.list('characters', 'bookId', bookId); }
  async function createCharacter(bookId, data) {
    const ch = Object.assign({
      bookId: bookId, name: '', aliases: [], identity: '', appearance: '',
      personality: '', catchphrase: '', relations: [], bio: '', timeline: [],
      chapterRefs: []
    }, data || {});
    return DB.put('characters', ch);
  }
  function getCharacter(id) { return DB.get('characters', id); }
  async function updateCharacter(id, patch) {
    const c = await DB.get('characters', id);
    if (!c) return null;
    Object.assign(c, patch);
    return DB.put('characters', c);
  }
  async function deleteCharacter(id) {
    // 级联：清掉其他人物卡片上指向它的关系
    const all = await DB.listAll('characters');
    for (const c of all) {
      const rels = (c.relations || []).filter(function (r) { return r.targetId !== id; });
      if (rels.length !== (c.relations || []).length) {
        await DB.put('characters', Object.assign(c, { relations: rels }));
      }
    }
    return DB.hardDelete('characters', id);
  }

  /* ---------- 设定百科 ---------- */
  async function listCodex(bookId) { return DB.list('codex', 'bookId', bookId); }
  async function createCodex(bookId, data) {
    const row = Object.assign({
      bookId: bookId, type: 'place', name: '', aliases: [], content: '', links: [], url: ''
    }, data || {});
    return DB.put('codex', row);
  }
  function getCodex(id) { return DB.get('codex', id); }
  async function updateCodex(id, patch) {
    const r = await DB.get('codex', id);
    if (!r) return null;
    Object.assign(r, patch);
    return DB.put('codex', r);
  }
  async function deleteCodex(id) {
    const all = await DB.listAll('codex');
    for (const r of all) {
      const links = (r.links || []).filter(function (l) { return l.targetId !== id; });
      if (links.length !== (r.links || []).length) {
        await DB.put('codex', Object.assign(r, { links: links }));
      }
    }
    return DB.hardDelete('codex', id);
  }

  /* ---------- 时间线 / 年表 ---------- */
  async function listTimeline(bookId) {
    const rows = await DB.list('timeline', 'bookId', bookId);
    return rows.sort(function (a, b) { return (a.year || 0) - (b.year || 0); });
  }
  async function createTimeline(bookId, data) {
    const row = Object.assign({
      bookId: bookId, year: 0, age: '', title: '', people: [], location: '', mood: '',
      anchor: { weather: '', scene: '', quote: '', object: '', feeling: '' },
      sourceRef: ''
    }, data || {});
    return DB.put('timeline', row);
  }
  function getTimeline(id) { return DB.get('timeline', id); }
  async function updateTimeline(id, patch) {
    const r = await DB.get('timeline', id);
    if (!r) return null;
    Object.assign(r, patch);
    return DB.put('timeline', r);
  }
  async function deleteTimeline(id) { return DB.hardDelete('timeline', id); }

  /* ---------- 伏笔 ---------- */
  async function listForeshadows(bookId) { return DB.list('foreshadows', 'bookId', bookId); }
  async function createForeshadow(bookId, data) {
    const row = Object.assign({
      bookId: bookId, title: '', plantedChapter: null, payoffChapter: null,
      status: 'open', note: ''
    }, data || {});
    return DB.put('foreshadows', row);
  }
  async function updateForeshadow(id, patch) {
    const r = await DB.get('foreshadows', id);
    if (!r) return null;
    Object.assign(r, patch);
    return DB.put('foreshadows', r);
  }
  async function deleteForeshadow(id) { return DB.hardDelete('foreshadows', id); }

  /* ---------- 碎片 ---------- */
  async function listFragments(bookId) { return DB.list('fragments', 'bookId', bookId); }
  async function createFragment(bookId, data) {
    const row = Object.assign({ bookId: bookId, text: '', tags: [], sourceType: '' }, data || {});
    return DB.put('fragments', row);
  }
  async function updateFragment(id, patch) {
    const r = await DB.get('fragments', id);
    if (!r) return null;
    Object.assign(r, patch);
    return DB.put('fragments', r);
  }
  async function deleteFragment(id) { return DB.hardDelete('fragments', id); }

  /* ---------- 图片 ---------- */
  async function listImages(bookId) { return DB.list('images', 'bookId', bookId); }
  async function createImage(bookId, data) {
    const row = Object.assign({
      bookId: bookId, ownerType: 'chapter', ownerId: null,
      blob: null, mime: 'image/jpeg', name: '', width: 0, height: 0
    }, data || {});
    return DB.put('images', row);
  }
  function getImage(id) { return DB.get('images', id); }
  async function deleteImage(id) { return DB.hardDelete('images', id); }

  /* ---------- 批注 ---------- */
  async function listAnnotations(chapterId) { return DB.list('annotations', 'chapterId', chapterId); }
  async function createAnnotation(chapterId, data) {
    const row = Object.assign({
      chapterId: chapterId, start: 0, end: 0, quote: '', text: '', color: '#ffd54a'
    }, data || {});
    return DB.put('annotations', row);
  }
  async function updateAnnotation(id, patch) {
    const a = await DB.get('annotations', id);
    if (!a) return null;
    Object.assign(a, patch);
    return DB.put('annotations', a);
  }
  async function deleteAnnotation(id) { return DB.hardDelete('annotations', id); }

  /* ---------- 打卡 ---------- */
  async function listCheckins(bookId) { return DB.list('checkins', 'bookId-date', bookId); }
  async function addCheckin(bookId, date, words, note) {
    const existing = await DB.list('checkins', 'bookId-date', bookId);
    const hit = existing.find(function (c) { return c.date === date; });
    if (hit) { hit.words = words; hit.note = note || ''; return DB.put('checkins', hit); }
    return DB.put('checkins', { bookId: bookId, date: date, words: words, note: note || '' });
  }

  /* ---------- 会话内撤销：删除前暂存快照，撤销时整体回写 ---------- */
  async function restoreBook(book, rel) {
    await DB.put('books', book);
    const map = {
      chapters: 'chapters', characters: 'characters', codex: 'codex',
      timeline: 'timeline', foreshadows: 'foreshadows', fragments: 'fragments',
      annotations: 'annotations', checkins: 'checkins'
    };
    for (const key of Object.keys(map)) {
      if (Array.isArray(rel[key])) await DB.bulkPut(map[key], rel[key]);
    }
  }

  async function restoreChapter(chapter, annotations) {
    await DB.put('chapters', chapter);
    if (Array.isArray(annotations)) await DB.bulkPut('annotations', annotations);
  }

  window.WStore = {
    createBook, listBooks, getBook, updateBook, deleteBook,
    listChapters, createChapter, getChapter, updateChapter, deleteChapter, addSnapshot,
    listSnapshots, restoreSnapshot, deleteSnapshot,
    listCharacters, createCharacter, getCharacter, updateCharacter, deleteCharacter,
    listCodex, createCodex, getCodex, updateCodex, deleteCodex,
    listTimeline, createTimeline, getTimeline, updateTimeline, deleteTimeline,
    listForeshadows, createForeshadow, updateForeshadow, deleteForeshadow,
    listFragments, createFragment, updateFragment, deleteFragment,
    listImages, createImage, getImage, deleteImage,
    listAnnotations, createAnnotation, updateAnnotation, deleteAnnotation,
    listCheckins, addCheckin, restoreBook, restoreChapter
  };
})();
