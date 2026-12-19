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
    dirty: false
  };

  const $ = function (sel) { return document.querySelector(sel); };

  /* ---------- 初始化 ---------- */
  async function init() {
    await window.WTheme.load();
    window.WAI.init();
    await refreshBooks();
    bindUI();
    registerSW();
  }

  async function refreshBooks() {
    state.books = await S.listBooks();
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

  /* ---------- 左栏：书 / 章树 ---------- */
  function renderBookTree() {
    const tree = $('#book-tree');
    tree.innerHTML = '';
    state.books.forEach(function (b) {
      const block = document.createElement('div');
      block.className = 'book-block';
      const title = document.createElement('div');
      title.className = 'book-title';
      title.innerHTML = '<span class="spacer"></span>';
      const name = document.createElement('span');
      name.textContent = b.title;
      name.style.cursor = 'pointer';
      name.onclick = function () { selectBook(b.id); };
      title.prepend(name);
      block.appendChild(title);

      const chapters = state.book && state.book.id === b.id ? state.chapters : [];
      chapters.forEach(function (c) {
        const item = document.createElement('div');
        item.className = 'chapter-item' + (state.chapter && state.chapter.id === c.id ? ' active' : '');
        item.textContent = c.title;
        item.onclick = function () { selectChapter(c.id); };
        block.appendChild(item);
      });

      const addCh = document.createElement('button');
      addCh.className = 'ghost small';
      addCh.textContent = '+ 章节';
      addCh.onclick = function () { addChapter(b.id); };
      block.appendChild(addCh);
      tree.appendChild(block);
    });

    if (!state.books.length) {
      tree.innerHTML = '<div class="empty">还没有书稿，先建一本吧。</div>';
    }
  }

  async function selectChapter(id) {
    await flushSave();
    state.chapter = await S.getChapter(id);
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
    if (!state.chapter) {
      pane.innerHTML = '<div class="empty">选一章开始写，或新建章节。</div>';
      return;
    }
    $('#chapter-title').value = state.chapter.title;
    $('#editor').value = state.chapter.content;
    state.dirty = false;
  }

  function bindUI() {
    // 自动保存：输入停顿 800ms 防抖；切后台/隐藏时 flush
    $('#editor').addEventListener('input', function () {
      state.dirty = true;
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    $('#chapter-title').addEventListener('input', function () {
      state.dirty = true;
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushSave();
    });
    window.addEventListener('beforeunload', function (e) {
      if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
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
    // 沉浸模式
    $('#btn-focus').onclick = function () { $('#editor-pane').classList.toggle('fullscreen'); };
    // 主题
    $('#btn-theme').onclick = toggleTheme;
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
    const title = prompt('书稿名称：', '我的书稿');
    if (!title) return;
    const b = await S.createBook({ title: title });
    await S.createChapter(b.id);
    await refreshBooks();
    selectBook(b.id);
  }

  async function saveSnapshot() {
    if (!state.chapter) return;
    await flushSave();
    const label = prompt('快照备注：', '');
    await S.addSnapshot(state.chapter.id, label, false);
    toast('快照已保存');
  }

  async function exportEpub() {
    if (!state.book) return;
    try {
      const res = await window.WExport.exportEpub(state.book.id);
      toast(`EPUB 已导出：${res.chapterCount} 章 / ${res.imageCount} 图`);
    } catch (e) { toast('导出失败：' + e.message); }
  }

  function importFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    window.WImport.importJson(file, 'replace')
      .then(function (r) { toast('导入成功：' + r.chapters + ' 章'); refreshBooks(); })
      .catch(function (err) { toast('导入失败：' + err.message); });
    e.target.value = '';
  }

  function applyTemplate() {
    const kind = $('#template-select').value;
    if (!kind || !state.chapter) return;
    const skeleton = window.WTemplates.applyTemplate(kind);
    const editor = $('#editor');
    editor.value = skeleton + editor.value;
    editor.dispatchEvent(new Event('input'));
    notify('已插入文体骨架');
    $('#template-select').value = '';
  }

  function openPreview() {
    if (!state.book) return;
    window.open('epub-preview.html?book=' + encodeURIComponent(state.book.id), '_blank');
  }

  async function runScan() {
    if (!state.book) return;
    const report = await window.WCheck.scan(state.book.id);
    const box = $('#scan-result');
    box.innerHTML = '<h3>词表比对结果</h3>' +
      '<div class="small muted">仅做未登记词/别名提醒，不做矛盾推理。</div>' +
      '<p>未登记候选：' + (report.unknown.length || 0) + ' 条；别名对齐：' + (report.aliasHits.length || 0) + ' 条</p>';
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    window.WTheme.set('theme', cur === 'light' ? 'dark' : 'light');
  }

  /* ---------- 右栏：辅助面板（可编辑） ---------- */
  function renderSidePanels() {
    const right = $('#side-right');
    if (!state.book) { right.innerHTML = '<div class="empty">先建一本书稿</div>'; return; }
    window.WPanels.init(state.book, state.chapter);
    right.innerHTML = `
      <div class="card">
        <div class="row"><h3 style="margin:0">人物卡</h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-char">+ 人物</button></div>
        <div id="char-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0">设定百科</h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-codex">+ 设定</button></div>
        <div id="codex-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0">年表 / 锚点</h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-time">+ 事件</button></div>
        <div id="timeline-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0">伏笔台账</h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-foreshadow">+ 伏笔</button></div>
        <div id="foreshadow-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0">灵感碎片</h3><span class="spacer"></span>
          <button class="ghost small" id="btn-add-fragment">+ 碎片</button></div>
        <div id="fragment-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0">图片库</h3></div>
        <div id="image-list"></div>
        <div id="image-picker"></div>
      </div>
      <div class="card">
        <h3>关系图谱</h3>
        <div id="graph-list"></div>
      </div>
      <div class="card">
        <h3>文言素材 <span class="small muted">展示项</span></h3>
        <div id="classic-panel" class="small"></div>
      </div>
      <div class="card">
        <h3>AI 辅助</h3>
        <div class="small muted" id="ai-status">${window.WAI.isConnected() ? '小了已接入' : '本地兜底（待接入小了）'}</div>
        <div class="row">
          <button class="ghost small" id="btn-ai-expand">人物卡扩写</button>
          <button class="ghost small" id="btn-ai-dialogue">对话示例</button>
          <button class="ghost small" id="btn-ai-interview">采访提纲</button>
        </div>
      </div>
      <div class="card">
        <h3>一致性比对</h3>
        <button id="btn-scan2" class="ghost small">扫描全稿</button>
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

    refreshSide();
  }

  async function refreshSide() {
    if (!state.book) return;
    await window.WPanels.renderCharacters($('#char-list'));
    await window.WPanels.renderCodex($('#codex-list'));
    await window.WPanels.renderTimeline($('#timeline-list'));
    await window.WPanels.renderForeshadows($('#foreshadow-list'));
    await window.WPanels.renderFragments($('#fragment-list'));
    await window.WPanels.renderImages($('#image-list'));
    window.WPanels.addImagePicker($('#image-picker'));
    renderGraph();
    renderClassic();
  }

  async function renderGraph() {
    const chars = await S.listCharacters(state.book.id);
    window.WGraph.render($('#graph-list'), chars);
  }

  function renderClassic() {
    const panel = $('#classic-panel');
    const c = window.WTemplates.CLASSIC;
    const groups = [
      ['虚词', c.particles], ['句式', c.phrases], ['敬称', c.honorifics]
    ];
    panel.innerHTML = groups.map(function (g) {
      return '<div><b>' + g[0] + '</b>：' + g[1].join('、') + '</div>';
    }).join('');
  }

  async function addFragment() {
    const text = prompt('灵感碎片：');
    if (!text) return;
    await S.createFragment(state.book.id, { text: text });
    refreshSide();
  }

  async function aiExpand() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const seed = chars[0] || { name: '主角' };
    const out = await window.WAI.ask({ kind: 'expand-character', seed: seed });
    alert(out);
  }

  async function aiDialogue() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const out = await window.WAI.ask({ kind: 'dialogue', character: chars[0], scene: state.chapter ? state.chapter.title : '' });
    alert(out);
  }

  async function aiInterview() {
    const band = prompt('年龄段（childhood / school / work / family）：', 'childhood');
    const out = await window.WAI.ask({ kind: 'interview', ageBand: band });
    alert((Array.isArray(out) ? out.join('\n') : out));
  }

  /* ---------- 统计 ---------- */
  async function renderStats() {
    if (!state.book) return;
    const st = await ST.bookStats(state.book.id);
    $('#stat-words').textContent = st.words + ' 字';
    $('#stat-chapters').textContent = st.chapters + ' 章';
    $('#stat-min').textContent = '约 ' + st.minutes + ' 分钟';
  }

  /* ---------- PWA ---------- */
  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* 静默降级 */ });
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
