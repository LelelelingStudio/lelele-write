/* =========================================================
 * lelele-write / autosave.js
 * 三层定时保存（最新→最持久）：
 *   cookie(每 1s)  →  localStorage(每 1min)  →  IndexedDB(每 10min)
 * 恢复顺序（启动时由软到硬回放）：cookie → LS → IDB
 * 草稿按 chapterId 分键缓冲，切章不串稿；结构化书稿仍落 IDB。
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
  let lastSavedAt = null;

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
    const truncated = state.content.length > COOKIE_MAX;
    const body = truncated
      ? state.content.slice(0, COOKIE_MAX) + '…'
      : state.content;
    return JSON.stringify({ chapterId: state.chapterId, title: state.title, content: body, t: Date.now(), truncated: truncated });
  }

  function flushCookie() {
    if (!state.dirty || !state.chapterId) return;
    document.cookie = COOKIE_KEY + '=' + encodeURIComponent(cookieVal()) + ';path=/;max-age=3600;SameSite=Lax';
  }

  function flushLS() {
    if (!state.dirty || !state.chapterId) return;
    try {
      const drafts = readLS();
      drafts[state.chapterId] = {
        chapterId: state.chapterId, title: state.title, content: state.content, t: Date.now()
      };
      localStorage.setItem(LS_KEY, JSON.stringify(drafts));
      last.ls = Date.now();
    } catch (e) { /* 配额满则跳过，IDB 兜底 */ }
  }

  async function flushIDB() {
    if (!state.dirty || !state.chapterId) return;
    try {
      await window.WStore.updateChapter(state.chapterId, { title: state.title, content: state.content });
      state.dirty = false;
      last.idb = Date.now();
      lastSavedAt = Date.now();
    } catch (e) {
      // 落库失败：保留 dirty，不谎称已保存，由上层提示
      last.idb = 0;
    }
  }

  function readLS() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      // 兼容旧的单章扁平结构
      if (parsed && parsed.chapterId) return { [parsed.chapterId]: parsed };
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }

  /* 启动回放：LS → cookie；cookie 是截断头段，不参与胜出（IDB 由 app 层加载） */
  function recover(chapterId) {
    // 1) localStorage（按章取，完整正文）
    const drafts = readLS();
    const ls = chapterId ? drafts[chapterId] : Object.values(drafts)[0];
    if (ls && ls.chapterId) return ls;
    // 2) cookie（截断，仅作最后兜底，且标记 truncated 供上层判断）
    const ck = document.cookie.split('; ').find(function (c) { return c.startsWith(COOKIE_KEY + '='); });
    if (ck) {
      try {
        const raw = JSON.parse(decodeURIComponent(ck.split('=')[1]));
        if (raw.chapterId && (!chapterId || raw.chapterId === chapterId)) return raw;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function clear() {
    document.cookie = COOKIE_KEY + '=;path=/;max-age=0;SameSite=Lax';
    localStorage.removeItem(LS_KEY);
  }

  // 清理已删章节残留的草稿（按现存章节 id 集合保留）
  function prune(validIds) {
    const ok = new Set(validIds);
    try {
      const drafts = readLS();
      Object.keys(drafts).forEach(function (id) { if (!ok.has(id)) delete drafts[id]; });
      localStorage.setItem(LS_KEY, JSON.stringify(drafts));
    } catch (e) { /* 静默降级 */ }
    if (state.chapterId && !ok.has(state.chapterId)) { state = { chapterId: null, title: '', content: '', dirty: false }; }
  }

  /* 页面隐藏/退出时尽快落一层；返回 Promise 便于关页前 await 关键 IDB 写入 */
  async function flushAll() {
    flushCookie();
    flushLS();
    await flushIDB();
  }

  function hasUnsaved() { return state.dirty; }
  function savedAt() { return lastSavedAt; }

  window.WAutosave = {
    set, recover, clear, prune, flushAll, hasUnsaved, savedAt,
    state: function () { return state; }
  };
})();
