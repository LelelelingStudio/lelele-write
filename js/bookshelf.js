/* lelele-write / bookshelf.js  书架：卡片封面、状态、类型、搜索、排序 */
(function () {
  'use strict';

  const GENRES = [
    ['memoir', '自传/经历'], ['narrative', '记叙文'], ['scifi', '虚构/科幻'],
    ['expository', '说明文'], ['other', '其他']
  ];
  const STATUS = [
    ['writing', '写作中'], ['drafting', '草稿'], ['editing', '修改中'],
    ['done', '完结'], ['archived', '归档']
  ];

  function statusLabel(k) { const h = Object.fromEntries(STATUS); return h[k] || k; }
  function genreLabel(k) { const h = Object.fromEntries(GENRES); return h[k] || k; }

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
      mount.appendChild(WUI.el('div', { class: 'empty', text: opts.empty || '没有匹配的书稿' }));
      return;
    }

    const grid = WUI.el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px' });
    filtered.forEach(function (b) {
      const card = WUI.el('div', { class: 'card book-card', 'data-id': b.id, style: 'cursor:pointer' });
      const cover = WUI.el('div', {
        style: 'height:84px;border-radius:10px;background:' + (b.coverColor || 'var(--accent)') + ';display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:22px;margin-bottom:8px'
      });
      cover.textContent = (b.title || '?').slice(0, 1);
      const title = WUI.el('div', { style: 'font-weight:600;word-break:break-all', text: b.title || '未命名' });
      const meta = WUI.el('div', { class: 'small muted', text: genreLabel(b.genre) + ' · ' + statusLabel(b.status) });
      const words = WUI.el('div', { class: 'small muted', text: (b.meta && b.meta.words) || 0 + ' 字' });
      card.appendChild(cover); card.appendChild(title); card.appendChild(meta); card.appendChild(words);
      card.onclick = function () { opts.onOpen && opts.onOpen(b.id); };
      grid.appendChild(card);
    });
    mount.appendChild(grid);
  }

  window.WShelf = { render, GENRES, STATUS, statusLabel, genreLabel };
})();
