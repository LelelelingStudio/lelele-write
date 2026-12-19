/* lelele-write / annotations.js  正文批注（选段→批注，引文快照回退定位） */
(function () {
  'use strict';

  function captureSelection(editor) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    if (end - start < 1) return null;
    const quote = editor.value.slice(start, end);
    return { start: start, end: end, quote: quote };
  }

  async function addFromSelection(chapterId) {
    const editor = document.querySelector('#editor');
    const sel = captureSelection(editor);
    if (!sel) { alert(window.WI18N.t('annotateFirst')); return null; }
    const text = prompt(window.WI18N.t('annotateText'));
    if (text == null) return null;
    return window.WStore.createAnnotation(chapterId, {
      start: sel.start, end: sel.end, quote: sel.quote, text: text
    });
  }

  function locate(editor, n) {
    const text = editor.value || '';
    let pos = -1;
    if (n.quote) {
      const q = n.quote;
      if (text.includes(q)) pos = text.indexOf(q);
      else {
        // 引文被改动后：用前 6 个字符做模糊回查
        const head = q.slice(0, 6);
        if (head && text.includes(head)) pos = text.indexOf(head);
      }
    }
    if (pos < 0 && typeof n.start === 'number' && n.start <= text.length) pos = n.start;
    if (pos < 0) return false;
    editor.focus();
    editor.setSelectionRange(pos, Math.min(pos + (n.quote ? n.quote.length : 0), text.length));
    return true;
  }

  async function render(mount, chapterId) {
    mount.innerHTML = '';
    const notes = await window.WStore.listAnnotations(chapterId);
    if (!notes.length) {
      mount.appendChild(WUI.el('div', { class: 'small muted', text: window.WI18N.t('emptyNote') }));
      return;
    }
    const editor = document.querySelector('#editor');
    notes.forEach(function (n) {
      const card = WUI.el('div', { class: 'card' });
      card.appendChild(WUI.el('div', { class: 'small', text: '「' + (n.quote || window.WI18N.t('selection')) + '」' }));
      card.appendChild(WUI.el('div', { text: n.text }));
      const jump = WUI.el('button', { class: 'ghost small', text: window.WI18N.t('jumpTo') });
      jump.onclick = function () {
        if (!editor || !locate(editor, n)) alert(window.WI18N.t('noteGone'));
      };
      const edit = WUI.el('button', { class: 'ghost small', text: window.WI18N.t('edit') });
      edit.onclick = function () {
        const next = prompt(window.WI18N.t('annotateText'), n.text);
        if (next == null) return;
        window.WStore.updateAnnotation(n.id, { text: next.trim() }).then(function () { render(mount, chapterId); });
      };
      const del = WUI.el('button', { class: 'danger small', text: window.WI18N.t('delete'), onclick: async function () {
        await window.WStore.deleteAnnotation(n.id);
        render(mount, chapterId);
      } });
      card.appendChild(WUI.el('div', { class: 'row', style: 'margin-top:6px' }, [jump, edit, del]));
      mount.appendChild(card);
    });
  }

  window.WAnnotations = { addFromSelection, render, captureSelection };
})();
