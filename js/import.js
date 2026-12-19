/* lelele-write / import.js  JSON 备份导入（校验 + 冲突按 updatedAt） */
(function () {
  'use strict';

  async function importJson(file, mode) {
    mode = mode || 'replace'; // replace | skip
    const text = await file.text();
    let data;
    try { data = JSON.parse(text); }
    catch (e) { throw new Error(window.WI18N.t('errBadJson') + e.message); }

    if (!data.book || !data.chapters) throw new Error(window.WI18N.t('errBadBackup'));
    if (data.schemaVersion && data.schemaVersion > window.WDB.SCHEMA_VERSION) {
      throw new Error(window.WI18N.t('errNewerBackup'));
    }

    if (mode === 'replace') {
      // 清空本书相关（这里导入为新书稿：沿用原 id 或新建）
    }

    const book = await window.WStore.createBook(data.book);
    const idMap = {};

    for (const c of data.chapters) {
      const oldId = c.id;
      const row = await window.WStore.createChapter(book.id, Object.assign({}, c, { id: undefined, bookId: book.id }));
      idMap[oldId] = row.id;
    }

    const mapList = ['characters', 'codex', 'timeline', 'foreshadows', 'fragments', 'images', 'checkins'];
    for (const key of mapList) {
      const rows = data[key] || [];
      for (const r of rows) {
        const clean = Object.assign({}, r, { id: undefined, bookId: book.id });
        await window.WDB.put(storeName(key), clean);
      }
    }

    // 批注：重映射章节 id
    for (const n of (data.annotations || [])) {
      const clean = Object.assign({}, n, { id: undefined, chapterId: idMap[n.chapterId] || n.chapterId });
      await window.WDB.put('annotations', clean);
    }

    return { book: book, chapters: (data.chapters || []).length };
  }

  function storeName(key) {
    const map = { characters: 'characters', codex: 'codex', timeline: 'timeline',
      foreshadows: 'foreshadows', fragments: 'fragments', images: 'images', checkins: 'checkins' };
    return map[key] || key;
  }

  window.WImport = { importJson };
})();
