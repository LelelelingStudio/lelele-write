/* lelele-write / history.js  编辑器撤销/重做（栈，纯前端） */
(function () {
  'use strict';

  const LIMIT = 100;
  const stacks = {}; // chapterId -> { undo:[], redo:[] }

  function stack(id) {
    if (!stacks[id]) stacks[id] = { undo: [], redo: [] };
    return stacks[id];
  }

  // 记录一次快照（在修改前调用）
  function push(id, snapshot) {
    const s = stack(id);
    s.undo.push(snapshot);
    if (s.undo.length > LIMIT) s.undo.shift();
    s.redo = [];
  }

  function canUndo(id) { return stack(id).undo.length > 0; }
  function canRedo(id) { return stack(id).redo.length > 0; }

  function undo(id, current) {
    const s = stack(id);
    if (!s.undo.length) return null;
    s.redo.push(current);
    return s.undo.pop();
  }

  function redo(id, current) {
    const s = stack(id);
    if (!s.redo.length) return null;
    s.undo.push(current);
    return s.redo.pop();
  }

  function clear(id) { delete stacks[id]; }

  window.WHistory = { push, undo, redo, canUndo, canRedo, clear };
})();
