/* =========================================================
 * lelele-write / check.js
 * 设定词表比对（降级口径，不做矛盾推理）：
 *  - 正文中出现的人名/地名/日期，对照人物卡与设定库
 *  - 提醒“未登记的名字/地名”“别名或拼写不一致”
 *  - 不做时间线归一化、不做前后矛盾推理
 * 全稿扫描按需触发（导出 / 手动按钮），不做实时全量。
 * ========================================================= */
(function () {
  'use strict';

  function knownTerms(book) {
    return Promise.all([
      window.WStore.listCharacters(book.id),
      window.WStore.listCodex(book.id)
    ]).then(function (res) {
      const [chars, codex] = res;
      const terms = [];
      chars.forEach(function (c) {
        terms.push({ name: c.name, type: 'character', aliases: c.aliases || [], ref: c.id });
        (c.aliases || []).forEach(function (a) {
          terms.push({ name: a, type: 'charAlias', aliases: [c.name], ref: c.id });
        });
      });
      codex.forEach(function (x) {
        terms.push({ name: x.name, type: 'codex', aliases: x.aliases || [], ref: x.id });
      });
      return terms.filter(function (t) { return t.name; });
    });
  }

  async function scan(bookId) {
    const book = await window.WStore.getBook(bookId);
    const chapters = await window.WStore.listChapters(bookId);
    const terms = await knownTerms(book);
    const report = { unknown: [], aliasHits: [], undefinedNames: [], scannedAt: Date.now() };

    for (const c of chapters) {
      const text = c.content || '';
      terms.forEach(function (t) {
        // 别名命中：正文用了别名但没出现主名 → 提示可对齐
        if (t.aliases.length && text.includes(t.name) && !text.includes(mainName(t, terms))) {
          if (text.includes(t.name)) {
            report.aliasHits.push({ chapter: c.title, term: t.name, type: t.type });
          }
        }
      });
    }

    // 未登记词：抽取正文里的中文双/三字短语，与词表比对（粗粒度，仅提醒）
    const known = new Set(terms.map(function (t) { return t.name; }));
    chapters.forEach(function (c) {
      const names = (c.content.match(/[一-龥]{2,4}(?=说|道|问|笑|想)/g) || []);
      names.forEach(function (n) {
        if (!known.has(n) && !report.unknown.find(function (u) { return u.name === n; })) {
          report.unknown.push({ name: n, chapter: c.title });
        }
      });
    });
    return report;
  }

  function mainName(t, terms) {
    const hit = terms.find(function (x) { return x.aliases && x.aliases.includes(t.name); });
    return hit ? hit.name : t.name;
  }

  window.WCheck = { scan };
})();
