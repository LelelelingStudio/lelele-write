/* lelele-write / bookshelf.js  书架：卡片封面、状态、类型、搜索、排序 */
(function () {
  'use strict';

  const GENRES = ['memoir', 'narrative', 'scifi', 'expository', 'other'];
  const STATUS = ['writing', 'drafting', 'editing', 'done', 'archived'];

  function statusLabel(k) { return window.WI18N.t('status-' + k) || k; }
  function genreLabel(k) { return window.WI18N.t('genre-' + k) || k; }

  function render(mount, books, opts) {
    opts = opts || {};
    mount.innerHTML = '';
    const q = (opts.query || '').trim().toLowerCase();
    const filtered = books.filter(function (b) {
      if (q && !(b.title || '').toLowerCase().includes(q)) return false;
      if (opts.genre && b.genre !== opts.genre) return false;
      if (opts.status && b.status !== opts.status) return false;
      return true;
    });

    if (!filtered.length) {
      mount.appendChild(WUI.el('div', { class: 'empty', text: window.WI18N.t(opts.emptyKey || 'noMatch') }));
      return;
    }

    const grid = WUI.el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px' });
    filtered.forEach(function (b) {
      const card = WUI.el('div', { class: 'card book-card', 'data-id': b.id, style: 'cursor:pointer' });
      const cover = WUI.el('div', {
        style: 'height:84px;border-radius:10px;background:' + (b.coverColor || 'var(--accent)') + ';display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:22px;margin-bottom:8px'
      });
      cover.textContent = (b.title || '?').slice(0, 1);
      const title = WUI.el('div', { style: 'font-weight:600;word-break:break-all', text: b.title || window.WI18N.t('untitled') });
      const meta = WUI.el('div', { class: 'small muted', text: genreLabel(b.genre) + ' · ' + statusLabel(b.status) });
      const words = WUI.el('div', { class: 'small muted', text: ((b.meta && b.meta.words) || 0) + ' ' + window.WI18N.t('chars') });
      card.appendChild(cover); card.appendChild(title); card.appendChild(meta); card.appendChild(words);
      card.onclick = function () { opts.onOpen && opts.onOpen(b.id); };
      grid.appendChild(card);
    });
    mount.appendChild(grid);
  }

  window.WShelf = { render, GENRES, STATUS, statusLabel, genreLabel };
})();
