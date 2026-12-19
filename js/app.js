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
    refreshAiStatus();
    syncTemplateLabels();
    registerSW();
  }

  function toggleExportDrawer() {
    const d = $('#export-drawer');
    if (!d) return;
    d.hidden = !d.hidden;
  }

  function toggleSide(e) {
    const side = e.currentTarget.closest('.side');
    if (!side) return;
    side.classList.toggle('collapsed');
  }

  async function refreshBooks() {
    state.books = await S.listBooks();
    // 并发回填每本书字数缓存（IndexedDB 支持并发事务）
    await Promise.all(state.books.map(async function (b) {
      const st = await ST.bookStats(b.id);
      b.meta = Object.assign({}, b.meta, { words: st.words });
    }));
    if (!state.book && state.books.length) await selectBook(state.books[0].id);
    renderBookTree();
  }

  async function selectBook(id) {
    state.book = await S.getBook(id);
    state.chapters = await S.listChapters(id);
    state.chapter = state.chapters[0] || null;
    const ids = state.chapters.map(function (c) { return c.id; });
    window.WHistory.prune(ids);
    window.WAutosave.prune(ids);
    renderBookTree();
    renderChapter();
    renderSidePanels();
    renderStats();
  }

  /* ---------- 左栏：书架 + 章树 ---------- */
  function renderBookTree() {
    const tree = $('#book-tree');

    window.WShelf.render(tree, state.books, {
      query: state.shelfQuery, genre: state.shelfGenre, status: state.shelfStatus,
      emptyKey: state.books.length ? 'noMatch' : 'noBook',
      onOpen: function (id) { selectBook(id); },
      onPreview: openPreview,
      onEdit: editBook,
      onDelete: deleteBook,
      onCycleStatus: cycleBookStatus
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

    const T = window.WI18N.t;
    // 按卷号分组（默认第 1 卷），组内保持原有 order
    const groups = {};
    state.chapters.forEach(function (c) {
      const v = Number(c.volume) || 1;
      (groups[v] = groups[v] || []).push(c);
    });
    Object.keys(groups).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (v) {
      const gHead = document.createElement('div');
      gHead.className = 'volume-head';
      gHead.textContent = T('chapterVolume').replace('{n}', v);
      wrap.appendChild(gHead);
      groups[v].forEach(function (c) {
        const item = document.createElement('div');
        item.className = 'chapter-item' + (state.chapter && state.chapter.id === c.id ? ' active' : '');
        item.draggable = true;
        item.dataset.id = c.id;
        const stLabel = T('st-' + (c.status || 'planned'));
        const label = document.createElement('span');
        label.textContent = ' ' + c.title;
        const st = document.createElement('span');
        st.className = 'small muted';
        const cw = window.WStats.countWords(c.content);
        st.textContent = ' · ' + stLabel + ' · ' + cw + ' ' + T('chars');
        const volSel = document.createElement('select');
        volSel.className = 'vol-select ghost small';
        volSel.title = T('volumeLabel');
        for (let n = 1; n <= 5; n++) {
          const opt = document.createElement('option');
          opt.value = String(n); opt.textContent = T('volume') + ' ' + n;
          if (Number(c.volume) === n) opt.selected = true;
          volSel.appendChild(opt);
        }
        volSel.onclick = function (e) { e.stopPropagation(); };
        volSel.onchange = function (e) { e.stopPropagation(); setChapterVolume(c.id, Number(volSel.value)); };
        const del = document.createElement('button');
        del.className = 'ghost small'; del.style.marginLeft = 'auto';
        del.textContent = T('delete');
        del.title = T('delChapter').replace('{n}', c.title || '?');
        del.onclick = function (e) { e.stopPropagation(); deleteChapter(c.id); };
        item.innerHTML = '<span class="drag-handle">⠿</span>';
        item.appendChild(label); item.appendChild(st); item.appendChild(volSel); item.appendChild(del);
        item.onclick = function () { selectChapter(c.id); };
        item.oncontextmenu = function (e) { e.preventDefault(); cycleChapterStatus(c.id); };
        item.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', c.id); });
        item.addEventListener('dragover', function (e) { e.preventDefault(); item.classList.add('drag-over'); });
        item.addEventListener('dragleave', function (e) { item.classList.remove('drag-over'); });
        item.addEventListener('drop', function (e) {
          e.preventDefault();
          item.classList.remove('drag-over');
          reorderChapters(e.dataTransfer.getData('text/plain'), c.id);
        });
        wrap.appendChild(item);
      });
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

  async function setChapterVolume(id, vol) {
    const c = state.chapters.find(function (x) { return x.id === id; });
    if (!c) return;
    try {
      await S.updateChapter(id, { volume: vol });
      c.volume = vol;
      renderBookTree();
    } catch (e) {
      toast(window.WI18N.t('saveFailed') + (e.message || e));
    }
  }

  /* ---------- 书稿整理：删除 / 状态循环 ---------- */
  async function deleteBook(id) {
    const T = window.WI18N.t;
    const b = state.books.find(function (x) { return x.id === id; });
    if (!b) return;
    if (!await window.WPanels.confirmDialog(T('delBook').replace('{n}', b.title || '?'), { danger: true })) return;
    try {
      // 删除前抓快照，供会话内撤销整体回写
      const snap = {
        book: b,
        chapters: await S.listChapters(id),
        characters: await S.listCharacters(id),
        codex: await S.listCodex(id),
        timeline: await S.listTimeline(id),
        foreshadows: await S.listForeshadows(id),
        fragments: await S.listFragments(id),
        checkins: await S.listCheckins(id),
        annotations: []
      };
      for (const ch of snap.chapters) {
        snap.annotations = snap.annotations.concat(await S.listAnnotations(ch.id));
      }
      await S.deleteBook(id);
      if (state.book && state.book.id === id) { state.book = null; state.chapter = null; state.chapters = []; }
      await refreshBooks();
      renderSidePanels();
      toast(T('deletedUndo'), {
        label: T('undoAction'),
        onClick: async function () {
          await S.restoreBook(snap.book, snap);
          await refreshBooks();
          renderSidePanels();
          toast(T('restored'));
        }
      });
    } catch (e) {
      toast(T('saveFailed') + (e.message || e));
    }
  }

  async function cycleBookStatus(id) {
    const order = ['writing', 'drafting', 'editing', 'done', 'archived'];
    const b = state.books.find(function (x) { return x.id === id; });
    if (!b) return;
    const next = order[(order.indexOf(b.status) + 1) % order.length];
    await S.updateBook(id, { status: next });
    b.status = next;
    renderBookTree();
  }

  async function deleteChapter(id) {
    const T = window.WI18N.t;
    const c = state.chapters.find(function (x) { return x.id === id; });
    if (!c) return;
    if (!await window.WPanels.confirmDialog(T('delChapter').replace('{n}', c.title || '?'), { danger: true })) return;
    try {
      const notes = await S.listAnnotations(id);
      await S.deleteChapter(id);
      window.WHistory.clear(id);
      if (state.chapter && state.chapter.id === id) state.chapter = null;
      state.chapters = state.chapters.filter(function (x) { return x.id !== id; });
      window.WAutosave.prune(state.chapters.map(function (c) { return c.id; }));
      await refreshBooks();
      renderBookTree();
      renderChapter();
      renderSidePanels();
      toast(T('deletedUndo'), {
        label: T('undoAction'),
        onClick: async function () {
          await S.restoreChapter(c, notes);
          await refreshBooks();
          renderBookTree();
          renderSidePanels();
          toast(T('restored'));
        }
      });
    } catch (e) {
      toast(T('saveFailed') + (e.message || e));
    }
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
    // 启动/切章回放草稿：按时间戳优先，晚于 IDB 才回填；截断 cookie 不参与胜出
    const draft = window.WAutosave.recover(state.chapter.id);
    if (draft && draft.chapterId === state.chapter.id && !draft.truncated) {
      const idbTime = Number(state.chapter.updatedAt) || 0;
      const draftTime = Number(draft.t) || 0;
      if (draftTime > idbTime) {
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
    const T = window.WI18N.t;
    const empty = $('#pane-empty');
    const body = $('#pane-body');
    if (!state.chapter) {
      if (empty) {
        empty.hidden = false;
        empty.innerHTML = '<div class="empty-step"><strong>' + T('pickChapterEmpty') + '</strong></div>' +
          '<div class="small muted" style="margin-top:8px;line-height:1.7">' + T('pickChapterHint') + '</div>';
      }
      if (body) body.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (body) body.hidden = false;
    const title = $('#chapter-title'), editor = $('#editor');
    if (title) title.value = state.chapter.title;
    if (editor) editor.value = state.chapter.content;
    state.dirty = false;
  }

  function bindUI() {
    // 安全绑定：单个控件缺失不致中断整批监听
    const on = function (sel, evt, fn) {
      const el = $(sel);
      if (el) el.addEventListener(evt, fn);
    };
    const click = function (sel, fn) {
      const el = $(sel);
      if (el) el.onclick = fn;
    };

    // 三层定时保存：输入即写 autosave 缓冲；cookie 1s / LS 1min / IDB 10min
    on('#editor', 'input', function () {
      // 撤销栈：修改前记录旧值（仅在内容真正变化时）
      if (state.chapter && state.chapter.id) {
        window.WHistory.push(state.chapter.id, { title: state.chapter.title, content: state.chapter.content });
      }
      state.dirty = true;
      pushDraft();
      updateSaveState();
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    on('#chapter-title', 'input', function () {
      state.dirty = true;
      pushDraft();
      updateSaveState();
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(flushSave, 800);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) window.WAutosave.flushAll();
    });
    window.addEventListener('beforeunload', function (e) {
      const pending = window.WAutosave.flushAll();
      if (pending && typeof pending.then === 'function') pending.catch(function () {});
      // 有未保存改动时触发浏览器挽留提示
      if (state.dirty || window.WAutosave.hasUnsaved()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // 新建书
    click('#btn-new-book', newBook);
    // 章节操作
    click('#btn-add-chapter', function () { addChapter(); });
    click('#btn-toggle-left', toggleSide);
    click('#btn-toggle-right', toggleSide);
    click('#btn-snapshot', saveSnapshot);
    click('#btn-snapshots', openSnapshots);
    // 导出
    click('#btn-export-epub', exportEpub);
    click('#btn-export-txt', function () { safeExport(window.WExport.exportTxt); });
    click('#btn-export-md', function () { safeExport(window.WExport.exportMarkdown); });
    click('#btn-export-json', function () { safeExport(window.WExport.exportJson); });
    click('#btn-export-drawer', toggleExportDrawer);
    click('#btn-export-close', function () { $('#export-drawer').hidden = true; });
    // 导入
    on('#file-import', 'change', importFile);
    click('#btn-import', function () { $('#file-import').click(); });
    // 一致性比对（右栏 #btn-scan2；左栏 #btn-scan 若存在同样绑定）
    click('#btn-scan2', runScan);
    click('#btn-scan', runScan);
    // 文体模板
    on('#template-select', 'change', applyTemplate);
    // EPUB 预览
    click('#btn-preview', openPreview);
    // 沉浸模式
    click('#btn-focus', function () { $('#editor-pane').classList.toggle('fullscreen'); });
    // 主题
    click('#btn-theme', toggleTheme);
    // 外观设置
    click('#btn-settings', openSettings);
    // 安装到桌面（PWA）
    click('#btn-install', installApp);
  }

  function pushDraft() {
    if (!state.chapter) return;
    window.WAutosave.set(state.chapter.id, $('#chapter-title').value, $('#editor').value);
  }

  async function flushSave() {
    if (!state.chapter || !state.dirty) return;
    try {
      await S.updateChapter(state.chapter.id, {
        title: $('#chapter-title').value,
        content: $('#editor').value
      });
      state.chapter = await S.getChapter(state.chapter.id);
      state.dirty = false;
    } catch (e) {
      state.dirty = true; // 落库失败保留脏标记，不谎称已保存
      toast(window.WI18N.t('saveFailed') + (e.message || e));
    }
    updateSaveState();
    renderStats();
  }

  function buildBookForm(seed) {
    const T = window.WI18N.t;
    const UI = window.WUI;
    const wrap = UI.el('div');
    const title = UI.input('text', seed ? seed.title : '', T('newChapterTitle'));
    const author = UI.input('text', seed ? seed.author : '', T('fAuthor'));
    const goal = UI.input('number', seed && seed.goalWords ? String(seed.goalWords) : '', T('fGoalWords'));
    const genreSel = UI.el('select');
    window.WShelf.GENRES.forEach(function (g) {
      const o = UI.el('option', { value: g, text: T('genre-' + g) });
      if ((seed && seed.genre || 'memoir') === g) o.selected = true;
      genreSel.appendChild(o);
    });
    const shapeSel = UI.el('select');
    ['rect', 'triangle', 'half', 'board'].forEach(function (s) {
      const o = UI.el('option', { value: s, text: T('shape-' + s) });
      if ((seed && seed.shape || 'rect') === s) o.selected = true;
      shapeSel.appendChild(o);
    });
    const ratioSel = UI.el('select');
    ['3:4', '2:3', '4:3', '1:1'].forEach(function (r) {
      const o = UI.el('option', { value: r, text: T('ratio-' + r) });
      if ((seed && seed.ratio || '3:4') === r) o.selected = true;
      ratioSel.appendChild(o);
    });
    const coverFile = UI.input('file'); coverFile.accept = 'image/*';
    const coverNote = UI.el('div', { class: 'small muted', text: T('coverImageHint') });
    let clearCover = false;
    let clearBtn = null;
    if (seed && seed.coverImage && seed.coverImage.blob) {
      clearBtn = UI.el('button', { class: 'ghost small', text: T('coverClear') });
      clearBtn.onclick = function () {
        clearCover = true; coverFile.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
      };
    }
    wrap.appendChild(UI.field(T('newBookTitle'), title));
    wrap.appendChild(UI.field(T('fAuthor'), author));
    wrap.appendChild(UI.field(T('fGoalWords'), goal));
    wrap.appendChild(UI.field(T('newBookGenre'), genreSel));
    wrap.appendChild(UI.field(T('bookShape'), shapeSel));
    wrap.appendChild(UI.field(T('bookRatio'), ratioSel));
    wrap.appendChild(UI.field(T('coverImage'), coverFile));
    wrap.appendChild(coverNote);
    if (clearBtn) wrap.appendChild(clearBtn);
    return {
      wrap,
      read: function () {
        return {
          title: title.value.trim(), author: author.value.trim(),
          goalWords: Number(goal.value) || 0,
          genre: genreSel.value, shape: shapeSel.value, ratio: ratioSel.value,
          coverFile: (coverFile.files && coverFile.files[0]) || null,
          clearCover: clearCover
        };
      }
    };
  }

  async function newBook() {
    const T = window.WI18N.t;
    const UI = window.WUI;
    const form = buildBookForm(null);
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = window.WPanels.openDialog(T('newBook'), [form.wrap, UI.el('div', { class: 'row' }, [ok, cancel])]);
    ok.onclick = async function () {
      const d = form.read();
      if (!d.title) { toast(T('titleRequired')); return; }
      const colors = ['#4f6ef7', '#30a46c', '#f5a524', '#e5484d', '#8e4ec6', '#12a5a0'];
      let coverImage = null;
      if (d.coverFile) {
        try {
          const c = await window.WImages.compressFile(d.coverFile);
          coverImage = { mime: c.mime, blob: c.blob, name: c.name };
        } catch (e) { coverImage = null; }
      }
      const b = await S.createBook({
        title: d.title, author: d.author, goalWords: d.goalWords,
        genre: d.genre, shape: d.shape, ratio: d.ratio,
        coverImage: coverImage, coverColor: colors[Math.floor(Math.random() * colors.length)]
      });
      dialog.close();
      await S.createChapter(b.id);
      await refreshBooks();
      selectBook(b.id);
    };
    cancel.onclick = function () { dialog.close(); };
  }

  async function editBook(id) {
    const b = state.books.find(function (x) { return x.id === id; });
    if (!b) return;
    const T = window.WI18N.t;
    const UI = window.WUI;
    const form = buildBookForm(b);
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = window.WPanels.openDialog(T('editBook'), [form.wrap, UI.el('div', { class: 'row' }, [ok, cancel])]);
    ok.onclick = async function () {
      const d = form.read();
      if (!d.title) { toast(T('titleRequired')); return; }
      let coverImage = b.coverImage || null;
      if (d.clearCover) coverImage = null;
      else if (d.coverFile) {
        try {
          const c = await window.WImages.compressFile(d.coverFile);
          coverImage = { mime: c.mime, blob: c.blob, name: c.name };
        } catch (e) { /* 保留原封面 */ }
      }
      await S.updateBook(id, {
        title: d.title, author: d.author, goalWords: d.goalWords,
        genre: d.genre, shape: d.shape, ratio: d.ratio, coverImage: coverImage
      });
      dialog.close();
      await refreshBooks();
    };
    cancel.onclick = function () { dialog.close(); };
  }

  async function saveSnapshot() {
    if (!state.chapter) return;
    await flushSave();
    const T = window.WI18N.t;
    const labelInput = window.WUI.input('text', '', T('snapshotLabel'));
    const ok = window.WUI.el('button', { class: 'primary', text: T('confirm') });
    const cancel = window.WUI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = window.WPanels.openDialog(T('snapshot'), [
      window.WUI.field(T('snapshotLabel'), labelInput),
      window.WUI.el('div', { class: 'row' }, [ok, cancel])
    ]);
    cancel.onclick = function () { dialog.close(); };
    ok.onclick = async function () {
      try {
        await S.addSnapshot(state.chapter.id, labelInput.value.trim(), false);
        dialog.close();
        toast(T('snapshotSaved'));
      } catch (e) {
        toast(T('saveFailed') + (e.message || e));
      }
    };
  }

  async function openSnapshots() {
    if (!state.chapter) { toast(window.WI18N.t('pickChapter')); return; }
    const snaps = await S.listSnapshots(state.chapter.id);
    const T = window.WI18N.t;
    const wrap = document.createElement('div');
    if (!snaps.length) {
      wrap.appendChild(window.WUI.el('div', { class: 'small muted', text: T('noSnapshots') }));
    }
    snaps.slice().reverse().forEach(function (s) {
      const card = window.WUI.el('div', { class: 'card', style: 'margin-bottom:10px' });
      const head = window.WUI.el('div', { class: 'row' });
      const meta = window.WUI.el('div', { class: 'small muted',
        text: (s.label || '') + ' · ' + new Date(s.createdAt).toLocaleString() + ' · ' + (s.content || '').length + ' ' + T('chars') });
      const actions = window.WUI.el('div', { class: 'row', style: 'gap:6px' });
      const view = window.WUI.el('button', { class: 'ghost small', text: T('view') });
      const restore = window.WUI.el('button', { class: 'ghost small', text: T('restore') });
      const del = window.WUI.el('button', { class: 'danger small', text: T('delete') });
      view.onclick = function () { showTextDialog(T('snapshot'), s.content || ''); };
      restore.onclick = async function () {
        if (!await window.WPanels.confirmDialog(T('confirmRestore'))) return;
        await S.restoreSnapshot(state.chapter.id, s.id);
        state.chapter = await S.getChapter(state.chapter.id);
        // 回填编辑器并清脏，避免后续 flushSave 用旧值覆盖刚恢复的快照
        $('#chapter-title').value = state.chapter.title;
        $('#editor').value = state.chapter.content;
        state.dirty = false;
        renderChapter(); renderStats();
        toast(T('restored')); dialog.close();
      };
      del.onclick = async function () {
        if (!await window.WPanels.confirmDialog(T('confirmDeleteSnapshot'), { danger: true })) return;
        await S.deleteSnapshot(state.chapter.id, s.id);
        dialog.close(); openSnapshots();
      };
      actions.appendChild(restore); actions.appendChild(view); actions.appendChild(del);
      head.appendChild(meta); head.appendChild(actions);
      card.appendChild(head);
      wrap.appendChild(card);
    });
    const dialog = window.WPanels.openDialog(T('snapshots'), [wrap]);
  }

  async function safeExport(fn) {
    if (!state.book) { toast(window.WI18N.t('errEmptyBook')); return; }
    try { await fn(state.book.id); }
    catch (e) { toast(window.WI18N.t('exportFailed') + (e.message || e)); }
  }

  async function exportEpub() {
    if (!state.book) { toast(window.WI18N.t('errEmptyBook')); return; }
    try {
      const res = await window.WExport.exportEpub(state.book.id);
      let msg = window.WI18N.t('epubExported').replace('{c}', res.chapterCount).replace('{i}', res.imageCount);
      if (res.skippedImages > 0) msg += ' · ' + window.WI18N.t('skippedImages') + ' ' + res.skippedImages;
      toast(msg);
    } catch (e) { toast(window.WI18N.t('exportFailed') + e.message); }
  }

  function importFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    window.WImport.importJson(file, 'replace')
      .then(async function (r) {
        toast(window.WI18N.t('importOk').replace('{c}', r.chapters));
        await refreshBooks();
        await pruneAllHistory();
      })
      .catch(function (err) { toast(window.WI18N.t('importFailed') + err.message); });
    e.target.value = '';
  }

  async function pruneAllHistory() {
    const ids = [];
    for (const b of state.books) {
      const cs = await S.listChapters(b.id);
      cs.forEach(function (c) { ids.push(c.id); });
    }
    window.WHistory.prune(ids);
    window.WAutosave.prune(ids);
  }

  async function applyTemplate() {
    const kind = $('#template-select').value;
    if (!kind || !state.chapter) return;
    const skeleton = window.WTemplates.applyTemplate(kind);
    const T = window.WI18N.t;
    const editor = $('#editor');
    const hasText = (editor.value || '').trim().length > 0;
    // 模板插入到当前章末尾，不覆盖已有内容；先预览确认
    const ok = await window.WPanels.confirmDialog(T('tplConfirm').replace('{n}', kind ? T('tpl-' + kind) : '') +
      (hasText ? '\n' + T('tplAppend') : ''));
    if (!ok) { $('#template-select').value = ''; return; }
    editor.value = (editor.value ? editor.value + '\n\n' : '') + skeleton;
    editor.dispatchEvent(new Event('input'));
    toast(T('tplInserted'));
    $('#template-select').value = '';
  }

  function openPreview(id) {
    const bookId = id || (state.book && state.book.id);
    if (!bookId) return;
    window.open('reader.html?book=' + encodeURIComponent(bookId), '_blank');
  }

async function runScan() {
    if (!state.book) return;
    const report = await window.WCheck.scan(state.book.id);
    const box = $('#scan-result');
    const esc = window.WExport.esc;
    const unknown = report.unknown.slice(0, 20).map(function (u) {
      return '<li>「' + esc(u.name) + '」· ' + esc(u.chapter) + '</li>';
    }).join('');
    const alias = report.aliasHits.slice(0, 20).map(function (a) {
      return '<li>「' + esc(a.term) + '」· ' + esc(a.chapter) + '</li>';
    }).join('');
    const T = window.WI18N.t;
    box.innerHTML = '<div class="small muted">' + T('scanNote') + '</div>' +
      '<p>' + T('scanResult').replace('{u}', report.unknown.length).replace('{a}', report.aliasHits.length) + '</p>' +
      (unknown ? '<ul class="small">' + unknown + '</ul>' : '<div class="small muted">' + T('scanClean') + '</div>') +
      (alias ? '<div class="small muted" style="margin-top:6px">' + T('scanAlias') + '</div><ul class="small">' + alias + '</ul>' : '');
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    window.WTheme.set('theme', cur === 'light' ? 'dark' : 'light');
  }

  function openSettings() {
    const T = window.WI18N.t;
    const UI = window.WUI;
    const cur = window.WTheme.snapshot();

    // 主题分段
    const lightBtn = UI.el('button', { class: 'ghost small', text: T('lightTheme') });
    const darkBtn = UI.el('button', { class: 'ghost small', text: T('darkTheme') });
    function markTheme() {
      lightBtn.classList.toggle('primary', cur.theme !== 'dark');
      darkBtn.classList.toggle('primary', cur.theme === 'dark');
    }
    lightBtn.onclick = function () { window.WTheme.set('theme', 'light'); markTheme(); };
    darkBtn.onclick = function () { window.WTheme.set('theme', 'dark'); markTheme(); };
    markTheme();

    // 字号
    const fontRange = UI.el('input', { type: 'range', min: 14, max: 22, step: 1, value: String(cur.editorFont) });
    const fontVal = UI.el('span', { class: 'small muted', text: cur.editorFont + 'px' });
    fontRange.addEventListener('input', function () {
      const v = Number(fontRange.value); fontVal.textContent = v + 'px';
      window.WTheme.set('editorFont', v);
    });

    // 行距
    const lhRange = UI.el('input', { type: 'range', min: 1.5, max: 2.2, step: 0.1, value: String(cur.editorLh) });
    const lhVal = UI.el('span', { class: 'small muted', text: Number(cur.editorLh).toFixed(1) });
    lhRange.addEventListener('input', function () {
      const v = Number(lhRange.value); lhVal.textContent = v.toFixed(1);
      window.WTheme.set('editorLh', v);
    });

    // 强调色板
    const ACCENTS = ['#4f6ef7', '#2f9e6e', '#d96b57', '#8a63e8', '#3a7d99'];
    const swatches = UI.el('div', { class: 'row', style: 'gap:10px' });
    ACCENTS.forEach(function (c) {
      const sw = UI.el('button', { class: 'swatch', style: 'background:' + c, 'aria-label': c });
      if (cur.accent === c) sw.classList.add('active');
      sw.onclick = function () {
        window.WTheme.set('accent', c);
        swatches.querySelectorAll('.swatch').forEach(function (x) { x.classList.remove('active'); });
        sw.classList.add('active');
      };
      swatches.appendChild(sw);
    });

    window.WPanels.openDialog(T('settingsTitle'), [
      UI.field(T('themeLabel'), UI.el('div', { class: 'row' }, [lightBtn, darkBtn])),
      UI.field(T('editorFont'), UI.el('div', { class: 'row' }, [fontRange, fontVal])),
      UI.field(T('editorLh'), UI.el('div', { class: 'row' }, [lhRange, lhVal])),
      UI.field(T('accentColor'), swatches)
    ]);
  }

  /* ---------- 右栏：辅助面板（可编辑） ---------- */
  function renderSidePanels() {
    const right = $('#side-right');
    const toggleRight = '<button id="btn-toggle-right" class="ghost side-toggle side-toggle-bar" data-i18n-title="collapseRight" aria-label="collapse">☰</button>';
    if (!state.book) { right.innerHTML = toggleRight + '<div class="empty"><div>' + window.WI18N.t('firstBook') + '</div><div class="small muted" style="margin-top:8px;line-height:1.7">' + window.WI18N.t('firstBookHint') + '</div></div>'; return; }
    window.WPanels.init(state.book, state.chapter);
    const T = window.WI18N.t;
    right.innerHTML = toggleRight + `
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="characters"></h3><button type="button" class="hint" data-i18n-title="hintCharacters">?</button><span class="spacer"></span>
          <button class="ghost small" id="btn-add-char" data-i18n="add"></button></div>
        <div id="char-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="codex"></h3><button type="button" class="hint" data-i18n-title="hintCodex">?</button><span class="spacer"></span>
          <button class="ghost small" id="btn-add-codex" data-i18n="add"></button></div>
        <div id="codex-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="timeline"></h3><button type="button" class="hint" data-i18n-title="hintTimeline">?</button><span class="spacer"></span>
          <button class="ghost small" id="btn-add-time" data-i18n="add"></button></div>
        <div id="timeline-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="foreshadow"></h3><button type="button" class="hint" data-i18n-title="hintForeshadow">?</button><span class="spacer"></span>
          <button class="ghost small" id="btn-add-foreshadow" data-i18n="add"></button></div>
        <div id="foreshadow-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="fragments"></h3><button type="button" class="hint" data-i18n-title="hintFragments">?</button><span class="spacer"></span>
          <button class="ghost small" id="btn-add-fragment" data-i18n="add"></button></div>
        <div id="fragment-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="checkin"></h3><span class="spacer"></span>
          <button class="ghost small" id="btn-checkin" data-i18n="checkinBtn"></button></div>
        <div id="checkin-list"></div>
      </div>
      <div class="card">
        <div class="row"><h3 style="margin:0" data-i18n="images"></h3><button type="button" class="hint" data-i18n-title="hintImages">?</button></div>
        <div id="image-list"></div>
        <div id="image-picker"></div>
      </div>
      <div class="card">
        <h3 data-i18n="graph"></h3><button type="button" class="hint" data-i18n-title="hintGraph">?</button>
        <div id="graph-list"></div>
      </div>
      <div class="card">
        <h3><span data-i18n="classic"></span> <span class="small muted">demo</span></h3>
        <div id="classic-panel" class="small"></div>
      </div>
      <div class="card">
        <h3 data-i18n="annotation"></h3><button type="button" class="hint" data-i18n-title="hintAnnotation">?</button>
        <div id="annotation-list"></div>
      </div>
      <div class="card">
        <h3 data-i18n="scan"></h3>
        <button id="btn-scan2" class="ghost small" data-i18n="scanBtn"></button>
        <div id="scan-result"></div>
      </div>`;

    const bind = function (sel, fn) { const el = $(sel); if (el) el.onclick = fn; };
    bind('#btn-add-char', function () { window.WPanels.editCharacter(null); });
    bind('#btn-add-codex', function () { window.WPanels.editCodex(null); });
    bind('#btn-add-time', function () { window.WPanels.editTimeline(null); });
    bind('#btn-add-foreshadow', function () { window.WPanels.editForeshadow(null); });
    bind('#btn-add-fragment', addFragment);
    bind('#btn-checkin', function () { window.WPanels.openCheckinDialog(); });
    bind('#btn-toggle-right', toggleSide);
    bind('#btn-scan2', runScan);
    bind('#btn-ai-expand', aiExpand);
    bind('#btn-ai-dialogue', aiDialogue);
    bind('#btn-ai-interview', aiInterview);
    bind('#btn-annotate', annotateSelection);
    // 书架搜索 / 筛选
    const search = $('#shelf-search');
    if (search) search.oninput = function () { state.shelfQuery = search.value; renderBookTree(); };
    const genreSel = $('#shelf-genre');
    const statusSel = $('#shelf-status');
    fillShelfFilters(genreSel, statusSel);
    if (genreSel) genreSel.onchange = function () { state.shelfGenre = genreSel.value; renderBookTree(); };
    if (statusSel) statusSel.onchange = function () { state.shelfStatus = statusSel.value; renderBookTree(); };
    // 撤销 / 重做
    bind('#btn-undo', undoChapter);
    bind('#btn-redo', redoChapter);
    $('#lang-select').value = window.WI18N.get();
    $('#lang-select').onchange = function () {
      window.WI18N.set(this.value);
      syncTemplateLabels(); fillShelfFilters($('#shelf-genre'), $('#shelf-status'));
      renderBookTree(); refreshSide(); renderStats();
    };

    refreshSide();
    // 右栏动态拼接的 i18n 标题/文案在 innerHTML 后再回填一次
    if (window.WI18N && window.WI18N.refresh) window.WI18N.refresh();
  }

  function refreshAiStatus() {
    window.WAI.recheck();
    const online = window.WAI.isConnected();
    const status = $('#ai-status');
    if (status) status.textContent = online ? window.WI18N.t('aiOnline') : window.WI18N.t('aiOffline');
    const btns = $('#ai-buttons');
    if (btns) btns.querySelectorAll('button').forEach(function (b) { b.disabled = !online; b.classList.toggle('disabled', !online); });
  }

  async function refreshSide() {
    if (!state.book) return;
    refreshAiStatus();
    const chars = await S.listCharacters(state.book.id);
    window.WAI.setContext(state.book, state.chapter, chars);
    // 各右栏卡片容器相互独立，并发渲染，避免串行等待拖慢首屏
    await Promise.all([
      window.WPanels.renderCharacters($('#char-list')),
      window.WPanels.renderCodex($('#codex-list')),
      window.WPanels.renderTimeline($('#timeline-list')),
      window.WPanels.renderForeshadows($('#foreshadow-list')),
      window.WPanels.renderFragments($('#fragment-list')),
      window.WPanels.renderCheckins($('#checkin-list')),
      window.WPanels.renderImages($('#image-list')),
      state.chapter ? window.WAnnotations.render($('#annotation-list'), state.chapter.id) : Promise.resolve()
    ]);
    window.WPanels.addImagePicker($('#image-picker'));
    renderGraph(chars);
    renderClassic();
  }

  async function renderGraph(chars) {
    if (!chars) chars = await S.listCharacters(state.book.id);
    window.WGraph.render($('#graph-list'), chars, function (c) {
      // 图谱节点点击：滚动到人物卡并进入编辑
      const mount = $('#char-list');
      if (mount) mount.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (window.WPanels && window.WPanels.editCharacter) window.WPanels.editCharacter(c);
    });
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
    const T = window.WI18N.t;
    const UI = window.WUI;
    const wrap = UI.el('div');
    const text = UI.textarea('', T('fragmentText'));
    const tags = UI.input('text', '', T('fTagsPh'));
    const sourceSel = UI.el('select');
    [['inspiration', 'srcInspiration'], ['dialogue', 'srcDialogue'], ['dream', 'srcDream'], ['observation', 'srcObservation'], ['other', 'srcOther']].forEach(function (o) {
      const opt = UI.el('option', { value: o[0], text: T(o[1]) });
      sourceSel.appendChild(opt);
    });
    wrap.appendChild(UI.field(T('fragmentText'), text));
    wrap.appendChild(UI.field(T('fTags'), tags));
    wrap.appendChild(UI.field(T('fragSource'), sourceSel));
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = window.WPanels.openDialog(T('fragment'), [wrap, UI.el('div', { class: 'row' }, [ok, cancel])]);
    ok.onclick = async function () {
      if (!text.value.trim()) { toast(T('fragmentEmpty')); return; }
      await S.createFragment(state.book.id, {
        text: text.value.trim(),
        tags: tags.value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
        sourceType: sourceSel.value
      });
      dialog.close();
      refreshSide();
    };
    cancel.onclick = function () { dialog.close(); };
  }

  async function aiExpand() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const seed = chars[0] || { name: window.WI18N.t('protagonist') };
    const out = await window.WAI.ask({ kind: 'expand-character', seed: seed });
    showTextDialog(window.WI18N.t('expand'), out);
  }

  async function aiDialogue() {
    if (!state.book) return;
    const chars = await S.listCharacters(state.book.id);
    const out = await window.WAI.ask({ kind: 'dialogue', character: chars[0], scene: state.chapter ? state.chapter.title : '' });
    showTextDialog(window.WI18N.t('dialogue'), out);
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
    if (!state.chapter) { toast(window.WI18N.t('pickChapter')); return; }
    await window.WAnnotations.addFromSelection(state.chapter.id);
    refreshSide();
  }

  async function aiInterview() {
    const T = window.WI18N.t;
    const UI = window.WUI;
    const bandSel = UI.select('childhood');
    ['childhood', 'school', 'work', 'family'].forEach(function (k) {
      const o = document.createElement('option'); o.value = k; o.textContent = T('band-' + k);
      bandSel.appendChild(o);
    });
    const ok = UI.el('button', { class: 'primary', text: T('confirm') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = window.WPanels.openDialog(T('interviewBtn'), [
      UI.field(T('ageBand'), bandSel),
      UI.el('div', { class: 'row' }, [ok, cancel])
    ]);
    cancel.onclick = function () { dialog.close(); };
    ok.onclick = async function () {
      const out = await window.WAI.ask({ kind: 'interview', ageBand: bandSel.value });
      dialog.close();
      showTextDialog(T('interviewBtn'), out);
    };
  }

  /* ---------- 统计 ---------- */
  async function renderStats() {
    if (!state.book) return;
    const st = await ST.bookStats(state.book.id);
    const T = window.WI18N.t;
    $('#stat-words').textContent = st.words + ' ' + T('chars');
    $('#stat-chapters').textContent = st.chapters + ' ' + T('chapters');
    $('#stat-min').textContent = T('minutes').replace('{n}', st.minutes);
    const goal = Number(state.book.goalWords) || 0;
    const goalEl = $('#stat-goal'), track = $('#goal-track'), fill = $('#goal-fill');
    if (goal > 0 && goalEl && track && fill) {
      const pct = Math.min(100, Math.round((st.words / goal) * 100));
      goalEl.hidden = false; track.hidden = false;
      goalEl.textContent = T('goalProgress').replace('{w}', st.words).replace('{g}', goal);
      fill.style.width = pct + '%';
    } else if (goalEl) {
      goalEl.hidden = true; if (track) track.hidden = true;
    }
    updateSaveState();
  }

  function updateSaveState() {
    const el = $('#save-state');
    if (!el) return;
    const T = window.WI18N.t;
    if (state.dirty) { el.textContent = T('saving'); return; }
    const at = window.WAutosave.savedAt();
    el.textContent = at
      ? T('savedAt').replace('{t}', new Date(at).toLocaleTimeString())
      : T('savedLocal');
  }

  /* ---------- PWA ---------- */
  let installPrompt = null;
  const PWA_PROMPT_KEY = 'lelele-write.pwa-prompted-at';
  const PWA_INSTALLED_KEY = 'lelele-write.pwa-installed';

  function pwaIsInstalled() {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (navigator.standalone === true) return true; // iOS Safari
    try { return localStorage.getItem(PWA_INSTALLED_KEY) === '1'; } catch (e) { return false; }
  }

  function markPwaPrompted() {
    try { localStorage.setItem(PWA_PROMPT_KEY, String(Date.now())); } catch (e) { /* 忽略 */ }
  }

  function scheduleInstallReminder() {
    // 打开 5 分钟后再提醒；已安装 / 浏览器不支持 / 7 天冷却内则不弹
    setTimeout(function () {
      if (pwaIsInstalled() || !installPrompt) return;
      let last = 0;
      try { last = Number(localStorage.getItem(PWA_PROMPT_KEY)) || 0; } catch (e) { /* 忽略 */ }
      const WEEK = 7 * 24 * 3600 * 1000;
      if (Date.now() - last < WEEK) return;
      showInstallReminder();
    }, 300 * 1000);
  }

  function showInstallReminder() {
    const T = window.WI18N.t;
    const box = window.WUI.el('div', { class: 'text-dialog' });
    box.textContent = T('pwaMsg');
    const install = window.WUI.el('button', { class: 'primary', text: T('pwaInstall') });
    const dismiss = window.WUI.el('button', { class: 'ghost', text: T('pwaDismiss') });
    const d = window.WPanels.openDialog(T('pwaTitle'), [
      box,
      window.WUI.el('div', { class: 'row', style: 'justify-content:flex-end' }, [dismiss, install])
    ], markPwaPrompted);
    install.onclick = function () {
      if (installPrompt) {
        installPrompt.prompt();
        installPrompt.userChoice.then(function () { installPrompt = null; }).catch(function () { /* 忽略 */ });
      }
      d.close();
      markPwaPrompted();
    };
    dismiss.onclick = function () { d.close(); };
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      // 相对路径注册：GitHub Pages 子路径（lelelelingstudio.github.io/lelele-write/）与自定义域名都生效
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 静默降级 */ });
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installPrompt = e;
      const btn = $('#btn-install');
      if (btn) btn.hidden = false;
    });
    window.addEventListener('appinstalled', function () {
      installPrompt = null;
      try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch (e) { /* 忽略 */ }
      const btn = $('#btn-install');
      if (btn) btn.hidden = true;
    });
    scheduleInstallReminder();
  }

  function installApp() {
    if (!installPrompt) return;
    installPrompt.prompt();
    installPrompt.userChoice.then(function () {
      installPrompt = null;
      const btn = $('#btn-install');
      if (btn) btn.hidden = true;
    }).catch(function () { /* 忽略 */ });
  }

  function showTextDialog(title, text) {
    const T = window.WI18N.t;
    const box = window.WUI.el('div', { class: 'text-dialog' });
    box.textContent = Array.isArray(text) ? text.join('\n') : (text || '');
    const close = window.WUI.el('button', { class: 'ghost', text: T('close') });
    const d = window.WPanels.openDialog(title, [box, window.WUI.el('div', { class: 'row' }, [close])]);
    close.onclick = function () { d.close(); };
  }

  function toast(msg, action) {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.9);color:#fff;padding:11px 22px;border-radius:30px;font-weight:600;z-index:10005;backdrop-filter:blur(10px);box-shadow:0 10px 30px rgba(0,0,0,0.25);max-width:88%;text-align:center;display:flex;align-items:center;gap:10px';
    const span = document.createElement('span');
    span.textContent = msg;
    t.appendChild(span);
    let timer;
    if (action && action.label) {
      const btn = document.createElement('button');
      btn.className = 'toast-action';
      btn.textContent = action.label;
      btn.style.cssText = 'background:rgba(255,255,255,.18);color:#fff;border:none;border-radius:16px;padding:4px 12px;font-weight:600;cursor:pointer;white-space:nowrap';
      btn.onclick = function () {
        clearTimeout(timer);
        try { if (action.onClick) action.onClick(); } catch (e) { toast(e.message || e); }
        t.remove();
      };
      t.appendChild(btn);
    }
    document.body.appendChild(t);
    timer = setTimeout(function () { t.remove(); }, action ? 5000 : 2200);
  }

  window.WApp = { refreshSide: refreshSide, notify: toast };

  document.addEventListener('DOMContentLoaded', init);
})();
