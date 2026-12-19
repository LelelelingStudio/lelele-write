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

  async function render(mount, chapterId) {
    mount.innerHTML = '';
    const notes = await window.WStore.listAnnotations(chapterId);
    if (!notes.length) {
      mount.appendChild(WUI.el('div', { class: 'small muted', text: window.WI18N.t('emptyNote') }));
      return;
    }
    notes.forEach(function (n) {
      const card = WUI.el('div', { class: 'card' });
      card.appendChild(WUI.el('div', { class: 'small', text: '「' + (n.quote || window.WI18N.t('selection')) + '」' }));
      card.appendChild(WUI.el('div', { text: n.text }));
      card.appendChild(WUI.el('div', { class: 'row', style: 'margin-top:6px' }, [
        WUI.el('button', { class: 'danger small', text: window.WI18N.t('delete'), onclick: async function () {
          await window.WStore.deleteAnnotation(n.id);
          render(mount, chapterId);
        } })
      ]));
      mount.appendChild(card);
    });
  }

  window.WAnnotations = { addFromSelection, render, captureSelection };
})();
