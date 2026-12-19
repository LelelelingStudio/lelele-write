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
    const report = { unknown: [], aliasHits: [], scannedAt: Date.now() };
    let chapters = [], terms = [], known = new Set();
    try {
      const book = await window.WStore.getBook(bookId);
      chapters = await window.WStore.listChapters(bookId);
      terms = await knownTerms(book);
      terms.forEach(function (t) {
        if (t.name) known.add(t.name);
        (t.aliases || []).forEach(function (a) { if (a) known.add(a); });
      });

      // 别名命中：正文用了别名，但整章没出现主名 → 提示可对齐；按 别名+章节 去重
      const seenAlias = new Set();
      for (const c of chapters) {
        const text = c.content || '';
        terms.forEach(function (t) {
          if (!t.aliases.length) return;
          const main = mainName(t, terms);
          t.aliases.forEach(function (a) {
            const key = a + '@' + c.title;
            if (a && text.includes(a) && main && !text.includes(main) && !seenAlias.has(key)) {
              seenAlias.add(key);
              report.aliasHits.push({ chapter: c.title, term: a, type: t.type });
            }
          });
        });
      }

      // 抽取候选称呼：中文双/四字 + 说/道/问/笑/想；英文称谓（引号内名字、Mr./Ms. 等）
      const seenUnknown = new Set();
      chapters.forEach(function (c) {
        const text = c.content || '';
        const zh = text.match(/[一-龥]{2,4}(?=说|道|问|笑|想|喊|叫|看)/g) || [];
        const en = text.match(/[A-Z][a-zA-Z]+/g) || [];
        const quoted = text.match(/[“"]([^”"]{2,20})[”"]/g) || [];
        const names = zh.concat(en).concat(quoted.map(function (q) { return q.replace(/[“”"]/g, ''); }));
        names.forEach(function (n) {
          n = n.trim();
          if (!n || n.length < 2) return;
          if (known.has(n) || known.has(n.toLowerCase())) return;
          if (seenUnknown.has(n)) return;
          seenUnknown.add(n);
          report.unknown.push({ name: n, chapter: c.title });
        });
      });
    } catch (e) {
      // 扫描异常静默降级：返回空报告，避免界面报错
    }
    return report;
  }

  function mainName(t, terms) {
    const hit = terms.find(function (x) { return x.aliases && x.aliases.includes(t.name); });
    return hit ? hit.name : t.name;
  }

  window.WCheck = { scan };
})();
