/* =========================================================
 * lelele-write / autosave.js
 * 三层定时保存（最新→最持久）：
 *   cookie(每 1s)  →  localStorage(每 1min)  →  IndexedDB(每 10min)
 * 恢复顺序（启动时由软到硬回放）：cookie → LS → IDB
 * 仅缓存当前章节草稿 + 标题；结构化书稿仍落 IDB。
 * 注意：cookie 单值 ~4KB，超长草稿只存截断头段用于防丢，
 *       完整正文以 1min LS / 10min IDB 为准。
 * ========================================================= */
(function () {
  'use strict';

  const LS_KEY = 'lelele-write:draft';
  const COOKIE_KEY = 'llw_draft';
  const IDB_FLUSH_MS = 10 * 60 * 1000; // 10 分钟落 IDB
  const LS_FLUSH_MS = 60 * 1000;       // 1 分钟落 LS
  const COOKIE_FLUSH_MS = 1000;        // 1 秒写 cookie
  const COOKIE_MAX = 3500;             // 留余量

  let state = { chapterId: null, title: '', content: '', dirty: false };
  let timers = { cookie: null, ls: null, idb: null };
  let last = { ls: 0, idb: 0 };

  function set(chapterId, title, content) {
    state = { chapterId: chapterId, title: title, content: content, dirty: true };
    schedule();
  }

  function schedule() {
    if (!timers.cookie) timers.cookie = setInterval(flushCookie, COOKIE_FLUSH_MS);
    if (!timers.ls) timers.ls = setInterval(flushLS, LS_FLUSH_MS);
    if (!timers.idb) timers.idb = setInterval(flushIDB, IDB_FLUSH_MS);
  }

  function cookieVal() {
    const body = state.content.length > COOKIE_MAX
      ? state.content.slice(0, COOKIE_MAX) + '…'
      : state.content;
    return JSON.stringify({ chapterId: state.chapterId, title: state.title, content: body, t: Date.now() });
  }

  function flushCookie() {
    if (!state.dirty) return;
    document.cookie = COOKIE_KEY + '=' + encodeURIComponent(cookieVal()) + ';path=/;max-age=3600;SameSite=Lax';
  }

  function flushLS() {
    if (!state.dirty) return;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        chapterId: state.chapterId, title: state.title, content: state.content, t: Date.now()
      }));
      last.ls = Date.now();
    } catch (e) { /* 配额满则跳过，IDB 兜底 */ }
  }

  async function flushIDB() {
    if (!state.dirty || !state.chapterId) return;
    await window.WStore.updateChapter(state.chapterId, { title: state.title, content: state.content });
    state.dirty = false;
    last.idb = Date.now();
  }

  /* 启动回放：cookie 最新 → LS → IDB（IDB 由 app 层加载） */
  function recover() {
    // 1) cookie
    const ck = document.cookie.split('; ').find(function (c) { return c.startsWith(COOKIE_KEY + '='); });
    if (ck) {
      try {
        const raw = JSON.parse(decodeURIComponent(ck.split('=')[1]));
        if (raw.chapterId) return raw;
      } catch (e) { /* ignore */ }
    }
    // 2) localStorage
    try {
      const ls = localStorage.getItem(LS_KEY);
      if (ls) { const raw = JSON.parse(ls); if (raw.chapterId) return raw; }
    } catch (e) { /* ignore */ }
    return null;
  }

  function clear() {
    document.cookie = COOKIE_KEY + '=;path=/;max-age=0;SameSite=Lax';
    localStorage.removeItem(LS_KEY);
  }

  /* 页面隐藏/退出时尽快落一层 */
  function flushAll() {
    flushCookie(); flushLS(); flushIDB();
  }

  window.WAutosave = { set, recover, clear, flushAll, state: function () { return state; } };
})();
