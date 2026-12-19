/* lelele-write / history.js  编辑器撤销/重做（栈，纯前端，localStorage 持久化） */
(function () {
  'use strict';

  const LIMIT = 100;
  const LS_KEY = 'lelele-write:history';
  const MERGE_MS = 1200; // 连续输入在该时间窗内合并为一条历史
  const stacks = {}; // chapterId -> { undo:[], redo:[] }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function save() {
    try {
      // 只序列化最近快照，避免体积膨胀
      const out = {};
      Object.keys(stacks).forEach(function (id) {
        out[id] = {
          undo: stacks[id].undo.slice(-LIMIT),
          redo: stacks[id].redo.slice(-LIMIT)
        };
      });
      localStorage.setItem(LS_KEY, JSON.stringify(out));
    } catch (e) { /* 存储超限等静默降级 */ }
  }

  function stack(id) {
    if (!stacks[id]) {
      const persisted = load()[id] || { undo: [], redo: [] };
      stacks[id] = { undo: persisted.undo || [], redo: persisted.redo || [] };
    }
    return stacks[id];
  }

  // 记录一次快照（在修改前调用）；时间窗内连续输入合并到上一条
  function push(id, snapshot) {
    const s = stack(id);
    const now = Date.now();
    const last = s.undo[s.undo.length - 1];
    if (last && now - last.at < MERGE_MS) {
      // 合并：保留更早的状态，不再重复压栈
      return;
    }
    snapshot.at = now;
    s.undo.push(snapshot);
    if (s.undo.length > LIMIT) s.undo.shift();
    s.redo = [];
    save();
  }

  function canUndo(id) { return stack(id).undo.length > 0; }
  function canRedo(id) { return stack(id).redo.length > 0; }

  function undo(id, current) {
    const s = stack(id);
    if (!s.undo.length) return null;
    current.at = Date.now();
    s.redo.push(current);
    const prev = s.undo.pop();
    save();
    return prev;
  }

  function redo(id, current) {
    const s = stack(id);
    if (!s.redo.length) return null;
    current.at = Date.now();
    s.undo.push(current);
    const next = s.redo.pop();
    save();
    return next;
  }

  function clear(id) { delete stacks[id]; save(); }

  // 移除不在现存章节集合里的失效栈（删章 / 导入后清理）
  function prune(validIds) {
    const ok = new Set(validIds);
    Object.keys(stacks).forEach(function (id) {
      if (!ok.has(id)) delete stacks[id];
    });
    save();
  }

  window.WHistory = { push, undo, redo, canUndo, canRedo, clear, prune };
})();
