/* =========================================================
 * lelele-write / app.js  工作台主控制器
 *  - 书/章树、草稿自动存(防抖)、快照、统计、主题
 *  - 人物/设定/时间线/伏笔/碎片/图片/批注 面板
 *  - 导出与导入；一致性词表比对；AI 桥接
 * ========================================================= */
(function () {
  'use strict';

  const S = window.WStore;
  const ST = window.WStats;

  const state = {
    books: [],
    book: null,
    chapters: [],
    chapter: null,
    saveTimer: null,
    dirty: false,
    shelfQuery: '', shelfGenre: '', shelfStatus: ''
  };

  const $ = function (sel) { return document.querySelector(sel); };

  /* ---------- 初始化 ---------- */
  async function init() {
    window.WI18N.init();
    await window.WTheme.load();
    window.WAI.init();
    await refreshBooks();
    bindUI();
    syncTemplateLabels();
    registerSW();
  }

  async function refreshBooks() {
    state.books = await S.listBooks();
    // 回填每本书字数缓存
    for (const b of state.books) {
      const st = await ST.bookStats(b.id);
      b.meta = Object.assign({}, b.meta, { words: st.words });
    }
    if (!state.book && state.books.length) await selectBook(state.books[0].id);
    renderBookTree();
  }

  async function selectBook(id) {
    state.book = await S.getBook(id);
    state.chapters = await S.listChapters(id);
    state.chapter = state.chapters[0] || null;
    renderBookTree();
    renderChapter();
    renderSidePanels();
    renderStats();
  }

  /* ---------- 左栏：书架 + 章树 ---------- */
  function renderBookTree() {
    const tree = $('#book-tree');
    // 书架搜索 / 筛选条
    const bar = $('#shelf-bar');
    if (bar) bar.innerHTML = '';

    window.WShelf.render(tree, state.books, {
      query: state.shelfQuery, genre: state.shelfGenre, status: state.shelfStatus,
      emptyKey: state.books.length ? 'noMatch' : 'noBook',
      onOpen: function (id) { selectBook(id); }
    });

    // 当前书的章节树（挂在书架卡片下方）
    if (state.book) renderChapterTree(tree);
  }

  function renderChapterTree(mount) {
    const wrap = document.createElement('div');
    wrap.className = 'book-block';
    const head = document.createElement('div');
    head.className = 'book-title';
    head.innerHTML = '<span></span><span class="spacer"></span>';
    const name = document.createElement('span');
    name.textContent = '📑 ' + (state.book.title || '');
    head.prepend(name);
    wrap.appendChild(head);

    state.chapters.forEach(function (c, idx) {
      const item = document.createElement('div');
      item.className = 'chapter-item' + (state.chapter && state.chapter.id === c.id ? ' active' : '');
      item.draggable = true;
      item.dataset.id = c.id;
      const stLabel = window.WI18N.t('st-' + (c.status || 'planned'));
      item.innerHTML = '<span class="drag-handle">⠿</span> ' + c.title +
        ' <span class="small muted">· ' + stLabel + '</span>';
      item.onclick = function () { selectChapter(c.id); };
      item.oncontextmenu = function (e) { e.preventDefault(); cycleChapterStatus(c.id); };
      // 拖拽排序
      item.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', c.id); });
      item.addEventListener('dragover', function (e) { e.preventDefault(); item.classList.add('drag-over'); });
      item.addEventListener('dragleave', function () { item.classList.remove('drag-over'); });
      item.addEventListener('drop', function (e) {
        e.preventDefault();
        item.classList.remove('drag-over');
        reorderChapters(e.dataTransfer.getData('text/plain'), c.id);
      });
      wrap.appendChild(item);
    });

    const addCh = document.createElement('button');
    addCh.className = 'ghost small';
    addCh.textContent = window.WI18N.t('addChapter');
    addCh.onclick = function () { addChapter(state.book.id); };
    wrap.appendChild(addCh);
    mount.appendChild(wrap);
  }

  async function cycleChapterStatus(id) {
    const order = ['planned', 'drafting', 'done'];
    const c = state.chapters.find(function (x) { return x.id === id; });
    if (!c) return;
    const next = order[(order.indexOf(c.status) + 1) % order.length];
    await S.updateChapter(id, { status: next });
    c.status = next;
    renderBookTree();
  }

  async function reorderChapters(fromId, toId) {
    if (!fromId || fromId === toId) return;
    const order = state.chapters.slice();
    const from = order.findIndex(function (c) { return c.id === fromId; });
    const to = order.findIndex(function (c) { return c.id === toId; });
    if (from < 0 || to < 0) return;
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    for (let i = 0; i < order.length; i++) {
      await S.updateChapter(order[i].id, { order: i });
    }
    state.chapters = order;
    renderBookTree();
  }

  async function selectChapter(id) {
    await flushSave();
    state.chapter = await S.getChapter(id);
    // 启动/切章时回放 cookie→LS 草稿，若比 IDB 新则回填
    const draft = window.WAutosave.recover();
    if (draft && draft.chapterId === state.chapter.id) {
      const idbWords = (state.chapter.content || '').length;
      if ((draft.content || '').length > idbWords) {
        state.chapter.title = draft.title;
        state.chapter.content = draft.content;
      }
    }
    renderChapter();
    renderSidePanels();
  }

  async function addChapter(bookId) {
    const c = await S.createChapter(bookId || state.book.id);
    await selectBook(c.bookId);
    selectChapter(c.id);
  }

  /* ---------- 编辑区 ---------- */
  function renderChapter() {
    const pane = $('#editor-pane');
    const T = window.WI18N.t;
    if (!state.chapter) {
      pane.innerHTML = '<div class="empty">' + T('pickChapterEmpty') + '</div>';
      return;
    }
    $('#chapter-title').value = state.chapter.title;
    $('#editor').value = state.chapter.content;
    state.dirty = false;
  }

  function bindUI() {
    // 三层定时保存：输入即写 autosave 缓冲；cookie 1s / LS 1min / IDB 10min
    $('#editor').addEventListener('input', function () {
      // 撤销栈：修改前记录旧值（仅在内容真正变化时）
      if (state.chapter && state.chapter.id) {
        window.WHistory.push(state.chapter.id, { title: state.chapter.title, content: state.chapter.content });
      }
      state.dirty = true;
      pushDraft();
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    $('#chapter-title').addEventListener('input', function () {
      state.dirty = true;
      pushDraft();
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) window.WAutosave.flushAll();
    });
    window.addEventListener('beforeunload', function () {
      window.WAutosave.flushAll();
    });

    // 新建书
    $('#btn-new-book').onclick = newBook;
    // 章节操作
    $('#btn-add-chapter').onclick = function () { addChapter(); };
    $('#btn-snapshot').onclick = saveSnapshot;
    // 导出
    $('#btn-export-epub').onclick = exportEpub;
    $('#btn-export-txt').onclick = function () { window.WExport.exportTxt(state.book.id); };
    $('#btn-export-md').onclick = function () { window.WExport.exportMarkdown(state.book.id); };
    $('#btn-export-json').onclick = function () { window.WExport.exportJson(state.book.id); };
    // 导入
    $('#file-import').onchange = importFile;
    // 一致性比对
    $('#btn-scan').onclick = runScan;
    // 文体模板
    $('#template-select').onchange = applyTemplate;
    // EPUB 预览
    $('#btn-preview').onclick = openPreview;
    // 在了了了读打开（MVP：跳转到 read 导入页，用户上传刚导出的 EPUB）
    $('#btn-open-read').onclick = openInRead;
    // 沉浸模式
    $('#btn-focus').onclick = function () { $('#editor-pane').classList.toggle('fullscreen'); };
    // 主题
    $('#btn-theme').onclick = toggleTheme;
  }

  function pushDraft() {
    if (!state.chapter) return;
    window.WAutosave.set(state.chapter.id, $('#chapter-title').value, $('#editor').value);
  }

  async function flushSave() {
    if (!state.chapter || !state.dirty) return;
    await S.updateChapter(state.chapter.id, {
      title: $('#chapter-title').value,
      content: $('#editor').value
    });
    state.chapter = await S.getChapter(state.chapter.id);
    state.dirty = false;
    renderStats();
  }

  async function newBook() {
    const T = window.WI18N.t;
    const title = prompt(T('newBookTitle'), 'My book');
    if (!title) return;
    const genre = prompt(T('newBookGenre'), 'memoir');
    const colors = ['#4f6ef7', '#30a46c', '#f5a524', '#e5484d', '#8e4ec6', '#12a5a0'];
    const b = await S.createBook({
      title: title,
      genre: ['memoir', 'narrative', 'scifi', 'expository', 'other'].includes(genre) ? genre : 'other',
      coverColor: colors[Math.floor(Math.random() * colors.length)]
    });
    await S.createChapter(b.id);
    await refreshBooks();
    selectBook(b.id);
  }

  async function saveSnapshot() {
    if (!state.chapter) return;
    await flushSave();
    const label = prompt(window.WI18N.t('snapshotLabel'), '');
    await S.addSnapshot(state.chapter.id, label, false);
    toast(window.WI18N.t('snapshotSaved'));
  }

  async function exportEpub() {
    if (!state.book) return;
    try {
      const res = await window.WExport.exportEpub(state.book.id);
      toast(window.WI18N.t('epubExported').replace('{c}', res.chapterCount).replace('{i}', res.imageCount));
    } catch (e) { toast(window.WI18N.t('exportFailed') + e.message); }
  }

  function importFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    window.WImport.importJson(file, 'replace')
      .then(function (r) { toast(window.WI18N.t('importOk').replace('{c}', r.chapters)); refreshBooks(); })
      .catch(function (err) { toast(window.WI18N.t('importFailed') + err.message); });
    e.target.value = '';
  }

  function applyTemplate() {
    const kind = $('#template-select').value;
    if (!kind || !state.chapter) return;
    const skeleton = window.WTemplates.applyTemplate(kind);
    const editor = $('#editor');
    editor.value = skeleton + editor.value;
    editor.dispatchEvent(new Event('input'));
    notify(window.WI18N.t('tplInserted'));
    $('#template-select').value = '';
  }

  function openPreview() {
    if (!state.book) return;
    window.open('epub-preview.html?book=' + encodeURIComponent(state.book.id), '_blank');
  }

  function openInRead() {
    // read 侧现成入口：reader.html 导入区可上传 DRM-free EPUB；
    // 跨站无法直传本地文件，MVP 先跳转到导入页，用户把刚导出的 EPUB 拖入。
    window.open('https://read.leleleling.site/reader.html', '_blank');
    notify(window.WI18N.t('openReadHint'));
  }

  async function runScan() {
    if (!state.book) return;
    const report = await window.WCheck.scan(state.book.id);
    const box = $('#scan-result');
    const unknown = report.unknown.slice(0, 20).map(function (u) {
      return '<li>「' + u.name + '」· ' + u.chapter + '</li>';
    }).join('');
    const T = window.WI18N.t;
    box.innerHTML = '<div class="small muted">' + T('scanNote') + '</div>' +
      '<p>' + T('scanResult').replace('{u}', report.unknown.length).replace('{a}', report.aliasHits.length) + '</p>' +
      (unknown ? '<ul class="small">' + unknown + '</ul>' : '<div class="small muted">' + T('scanClean') + '</div>');
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    window.WTheme.set('theme', cur === 'light' ? 'dark' : 'light');
  }

  /* ---------- 右栏：辅助面板（可编辑） ---------- */
  function renderSidePanels() {
    const right = $('#side-right');
    if (!state.book) { right.innerHTML = '<div class="empty">' + window.WI18N.t('firstBook') + '</div>'; return; }
    window.WPanels.init(state.book, state.chapter);
    const T = window.WI18N.t;
    right.innerHTML = `
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="characters"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-char" data-i18n="add"></button></div>
        <div id="char-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="codex"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-codex" data-i18n="add"></button></div>
        <div id="codex-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="timeline"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-time" data-i18n="add"></button></div>
        <div id="timeline-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="foreshadow"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-foreshadow" data-i18n="add"></button></div>
        <div id="foreshadow-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="fragments"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-fragment" data-i18n="add"></button></div>
        <div id="fragment-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="images"></h3></div>
        <div id="image-list"></div>
        <div id="image-picker"></div>
      </div>
      <div class="card">
        <h3 data-i18n="graph"></h3>
        <div id="graph-list"></div>
      </div>
      <div class="card">
        <h3><span data-i18n="classic"></span> <span class="small muted">demo</span></h3>
        <div id="classic-panel" class="small"></div>
      </div>
      <div class="card">
        <h3 data-i18n="ai"></h3>
        <div class="small muted" id="ai-status">${window.WAI.isConnected() ? T('aiOnline') : T('aiOffline')}</div>
        <div class="row">
          <button class="ghost small" id="btn-ai-expand" data-i18n="expand"></button>
          <button class="ghost small" id="btn-ai-dialogue" data-i18n="dialogue"></button>
          <button class="ghost small" id="btn-ai-interview" data-i18n="interview"></button>
        </div>
      </div>
      <div class="card">
        <h3 data-i18n="annotation"></h3>
        <div id="annotation-list"></div>
      </div>
      <div class="card">
        <h3 data-i18n="scan"></h3>
        <button id="btn-scan2" class="ghost small" data-i18n="scanBtn"></button>
        <div id="scan-result"></div>
      </div>`;

    $('#btn-add-char').onclick = function () { window.WPanels.editCharacter(null); };
    $('#btn-add-codex').onclick = function () { window.WPanels.editCodex(null); };
    $('#btn-add-time').onclick = function () { window.WPanels.editTimeline(null); };
    $('#btn-add-foreshadow').onclick = function () { window.WPanels.editForeshadow(null); };
    $('#btn-add-fragment').onclick = addFragment;
    $('#btn-scan2').onclick = runScan;
    $('#btn-ai-expand').onclick = aiExpand;
    $('#btn-ai-dialogue').onclick = aiDialogue;
    $('#btn-ai-interview').onclick = aiInterview;
    $('#btn-annotate').onclick = annotateSelection;
    // 书架搜索 / 筛选
    const search = $('#shelf-search');
    if (search) search.oninput = function () { state.shelfQuery = search.value; renderBookTree(); };
    const genreSel = $('#shelf-genre');
    const statusSel = $('#shelf-status');
    fillShelfFilters(genreSel, statusSel);
    if (genreSel) genreSel.onchange = function () { state.shelfGenre = genreSel.value; renderBookTree(); };
    if (statusSel) statusSel.onchange = function () { state.shelfStatus = statusSel.value; renderBookTree(); };
    // 撤销 / 重做
    $('#btn-undo').onclick = undoChapter;
    $('#btn-redo').onclick = redoChapter;
    $('#lang-select').value = window.WI18N.get();
    $('#lang-select').onchange = function () {
      window.WI18N.set(this.value);
      syncTemplateLabels(); fillShelfFilters($('#shelf-genre'), $('#shelf-status'));
      refreshSide(); renderStats();
    };

    refreshSide();
  }

  async function refreshSide() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    window.WAI.setContext(state.book, state.chapter, chars);
    await window.WPanels.renderCharacters($('#char-list'));
    await window.WPanels.renderCodex($('#codex-list'));
    await window.WPanels.renderTimeline($('#timeline-list'));
    await window.WPanels.renderForeshadows($('#foreshadow-list'));
    await window.WPanels.renderFragments($('#fragment-list'));
    await window.WPanels.renderImages($('#image-list'));
    window.WPanels.addImagePicker($('#image-picker'));
    if (state.chapter) await window.WAnnotations.render($('#annotation-list'), state.chapter.id);
    renderGraph();
    renderClassic();
  }

  async function renderGraph() {
    const chars = await S.listCharacters(state.book.id);
    window.WGraph.render($('#graph-list'), chars);
  }

  function fillShelfFilters(genreSel, statusSel) {
    const T = window.WI18N.t;
    genreSel.innerHTML = '<option value="">' + T('filterGenre') + '</option>';
    window.WShelf.GENRES.forEach(function (g) {
      const o = document.createElement('option');
      o.value = g; o.textContent = T('genre-' + g);
      genreSel.appendChild(o);
    });
    statusSel.innerHTML = '<option value="">' + T('filterStatus') + '</option>';
    window.WShelf.STATUS.forEach(function (s) {
      const o = document.createElement('option');
      o.value = s; o.textContent = T('status-' + s);
      statusSel.appendChild(o);
    });
  }

  function syncTemplateLabels() {
    const sel = $('#template-select');
    const map = { '': 'template', narrative: 'tpl-narrative', expository: 'tpl-expository', scifi: 'tpl-scifi', memoir: 'tpl-memoir' };
    Array.from(sel.options).forEach(function (o) {
      o.textContent = window.WI18N.t(map[o.value] || 'template');
    });
  }

  function renderClassic() {
    const panel = $('#classic-panel');
    const c = window.WTemplates.CLASSIC;
    const T = window.WI18N.t;
    const groups = [
      [T('classicParticles'), c.particles], [T('classicPhrases'), c.phrases], [T('classicHonorifics'), c.honorifics]
    ];
    panel.innerHTML = groups.map(function (g) {
      return '<div><b>' + g[0] + '</b>：' + g[1].join('、') + '</div>';
    }).join('');
  }

  async function addFragment() {
    const text = prompt(window.WI18N.t('fragmentText'));
    if (!text) return;
    await S.createFragment(state.book.id, { text: text });
    refreshSide();
  }

  async function aiExpand() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const seed = chars[0] || { name: window.WI18N.t('protagonist') };
    const out = await window.WAI.ask({ kind: 'expand-character', seed: seed });
    alert(out);
  }

  async function aiDialogue() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const out = await window.WAI.ask({ kind: 'dialogue', character: chars[0], scene: state.chapter ? state.chapter.title : '' });
    alert(out);
  }

  function undoChapter() {
    if (!state.chapter) return;
    const prev = window.WHistory.undo(state.chapter.id, { title: state.chapter.title, content: $('#editor').value });
    if (prev) {
      $('#chapter-title').value = prev.title;
      $('#editor').value = prev.content;
      state.dirty = true; pushDraft();
    }
  }

  function redoChapter() {
    if (!state.chapter) return;
    const next = window.WHistory.redo(state.chapter.id, { title: state.chapter.title, content: $('#editor').value });
    if (next) {
      $('#chapter-title').value = next.title;
      $('#editor').value = next.content;
      state.dirty = true; pushDraft();
    }
  }

  async function annotateSelection() {
    if (!state.chapter) { alert(window.WI18N.t('pickChapter')); return; }
    await window.WAnnotations.addFromSelection(state.chapter.id);
    refreshSide();
  }

  async function aiInterview() {
    const band = prompt(window.WI18N.t('ageBand'), 'childhood');
    const out = await window.WAI.ask({ kind: 'interview', ageBand: band });
    alert((Array.isArray(out) ? out.join('\n') : out));
  }

  /* ---------- 统计 ---------- */
  async function renderStats() {
    if (!state.book) return;
    const st = await ST.bookStats(state.book.id);
    const T = window.WI18N.t;
    $('#stat-words').textContent = st.words + ' ' + T('chars');
    $('#stat-chapters').textContent = st.chapters + ' ' + T('chapters');
    $('#stat-min').textContent = T('minutes').replace('{n}', st.minutes);
  }

  /* ---------- PWA ---------- */
  function registerSW() {
    if ('serviceWorker' in navigator) {
      // 相对路径注册：GitHub Pages 子路径（lelelelingstudio.github.io/lelele-write/）与自定义域名都生效
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 静默降级 */ });
    }
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--text);color:var(--bg-panel);padding:10px 16px;border-radius:10px;z-index:99';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  window.WApp = { refreshSide: refreshSide, notify: toast };

  document.addEventListener('DOMContentLoaded', init);
})();
