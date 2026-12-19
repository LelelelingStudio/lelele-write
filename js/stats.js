/* lelele-write / stats.js  字数统计 */
(function () {
  'use strict';

  function countWords(text) {
    if (!text) return 0;
    // 中文按字，英文按词，混合计
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const words = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
    return cjk + words;
  }

  function readingMinutes(words) {
    return Math.max(1, Math.round(words / 300));
  }

  async function bookStats(bookId) {
    const chapters = await window.WStore.listChapters(bookId);
    let words = 0;
    for (const c of chapters) words += countWords(c.content);
    return { words, chapters: chapters.length, minutes: readingMinutes(words) };
  }

  window.WStats = { countWords, readingMinutes, bookStats };
})();
