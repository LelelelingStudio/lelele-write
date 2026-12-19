/* lelele-write / bookshelf.js  书架：卡片封面、状态、类型、搜索、排序 */
(function () {
  'use strict';

  const GENRES = ['memoir', 'narrative', 'scifi', 'expository', 'comic', 'illustration', 'picture', 'essay', 'other'];
  const STATUS = ['writing', 'drafting', 'editing', 'done', 'archived'];

  function statusLabel(k) { return window.WI18N.t('status-' + k) || k; }
  function genreLabel(k) { return window.WI18N.t('genre-' + k) || k; }
  function stateIsEmpty(opts) { return opts.emptyKey === 'noBook'; }

  async function render(mount, books, opts) {
    opts = opts || {};
    (mount._urls || []).forEach(function (u) { if (u) URL.revokeObjectURL(u); });
    mount._urls = [];
    mount.innerHTML = '';
    const q = (opts.query || '').trim().toLowerCase();
    // 并发预取章节标题，便于按章节名搜索
    let chapterTitles = {};
    if (q) {
      await Promise.all(books.map(async function (b) {
        try {
          const chs = await window.WStore.listChapters(b.id);
          chapterTitles[b.id] = chs.map(function (c) { return c.title || ''; }).join(' ').toLowerCase();
        } catch (e) { chapterTitles[b.id] = ''; }
      }));
    }
    const filtered = books.filter(function (b) {
      if (q) {
        const hay = [b.title || '', b.author || '', (b.meta && b.meta.aliases) || '', chapterTitles[b.id] || '']
          .join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (opts.genre && b.genre !== opts.genre) return false;
      if (opts.status && b.status !== opts.status) return false;
      return true;
    });

    if (!filtered.length) {
      const empty = WUI.el('div', { class: 'empty' });
      empty.textContent = window.WI18N.t(opts.emptyKey || 'noMatch');
      if (stateIsEmpty(opts)) {
        const steps = WUI.el('div', { class: 'small muted', style: 'margin-top:10px;line-height:1.8' });
        steps.textContent = window.WI18N.t('onboardingSteps');
        empty.appendChild(steps);
      }
      mount.appendChild(empty);
      return;
    }

    const T = window.WI18N.t;
    const RATIO = { '3:4': '3 / 4', '2:3': '2 / 3', '4:3': '4 / 3', '1:1': '1 / 1' };
    const grid = WUI.el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px' });
    filtered.forEach(function (b) {
      const card = WUI.el('div', { class: 'card book-card', 'data-id': b.id, style: 'cursor:pointer' });
      const ratio = RATIO[b.ratio] || '3 / 4';
      const coverWrap = WUI.el('div', { class: 'book-cover', 'data-shape': b.shape || 'rect', style: 'aspect-ratio:' + ratio });
      let coverImg = null;
      if (b.coverImage && b.coverImage.blob) {
        const url = URL.createObjectURL(b.coverImage.blob);
        mount._urls.push(url);
        coverImg = WUI.el('img', { src: url, alt: b.title || '', style: 'width:100%;height:100%;object-fit:cover;display:block' });
        coverWrap.appendChild(coverImg);
      } else {
        coverWrap.style.background = 'linear-gradient(135deg,' + (b.coverColor || 'var(--accent)') + ',#6366f1)';
        coverWrap.textContent = (b.title || '?').slice(0, 1);
      }
      const title = WUI.el('div', { style: 'font-weight:600;word-break:break-all', text: b.title || T('untitled') });
      const meta = WUI.el('div', { class: 'small muted', text: genreLabel(b.genre) + ' · ' + statusLabel(b.status) });
      const words = WUI.el('div', { class: 'small muted', text: ((b.meta && b.meta.words) || 0) + ' ' + T('chars') });
      const actions = WUI.el('div', { class: 'row', style: 'margin-top:8px;gap:6px;flex-wrap:wrap' });
      const preview = WUI.el('button', { class: 'primary small', text: T('preview') });
      const rename = WUI.el('button', { class: 'ghost small', text: T('edit') });
      const del = WUI.el('button', { class: 'danger small', text: T('delete') });
      const cycle = WUI.el('button', { class: 'ghost small', text: statusLabel(b.status), title: T('cycleStatus') });
      actions.appendChild(preview); actions.appendChild(cycle); actions.appendChild(rename); actions.appendChild(del);
      preview.onclick = function (e) { e.stopPropagation(); opts.onPreview && opts.onPreview(b.id); };
      rename.onclick = function (e) { e.stopPropagation(); opts.onEdit && opts.onEdit(b.id); };
      del.onclick = function (e) { e.stopPropagation(); opts.onDelete && opts.onDelete(b.id); };
      cycle.onclick = function (e) { e.stopPropagation(); opts.onCycleStatus && opts.onCycleStatus(b.id); };
      card.appendChild(coverWrap); card.appendChild(title); card.appendChild(meta); card.appendChild(words); card.appendChild(actions);
      card.onclick = function () { opts.onOpen && opts.onOpen(b.id); };
      grid.appendChild(card);
    });
    mount.appendChild(grid);
  }

  window.WShelf = { render, GENRES, STATUS, statusLabel, genreLabel };
})();
