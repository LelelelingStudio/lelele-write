/* =========================================================
 * lelele-write / panels.js  右栏可编辑面板
 * 人物卡 / 设定百科 / 年表锚点 / 伏笔台账 / 碎片箱 / 图片库 / 批注
 * ========================================================= */
(function () {
  'use strict';
  const S = window.WStore;
  const UI = window.WUI;

  let state = { book: null, chapter: null };

  function init(book, chapter) { state = { book: book, chapter: chapter }; }

  /* ---------- 人物卡 ---------- */
  async function renderCharacters(mount) {
    mount.innerHTML = '';
    const chars = await S.listCharacters(state.book.id);
    chars.forEach(function (c) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: c.name || '未命名' }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: '编辑', onclick: function () { editCharacter(c); } }),
        UI.el('button', { class: 'danger small', text: '删', onclick: function () { delCharacter(c); } })
      ]));
      if (c.identity) card.appendChild(UI.el('div', { class: 'small muted', text: c.identity }));
      mount.appendChild(card);
    });
    if (!chars.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无人物' }));
  }

  function characterForm(seed) {
    const f = seed || {};
    const wrap = UI.el('div');
    wrap.appendChild(UI.field('姓名', UI.input('text', f.name, '姓名')));
    wrap.appendChild(UI.field('别名（逗号分隔）', UI.input('text', (f.aliases || []).join('，'), '别名')));
    wrap.appendChild(UI.field('身份', UI.input('text', f.identity, '身份 / 职业')));
    wrap.appendChild(UI.field('外貌', UI.input('text', f.appearance, '外形特征')));
    wrap.appendChild(UI.field('性格', UI.input('text', f.personality, '性格')));
    wrap.appendChild(UI.field('口头禅', UI.input('text', f.catchphrase, '口头禅')));
    wrap.appendChild(UI.field('生平简介', UI.textarea(f.bio, '人物背景与经历')));
    return wrap;
  }

  function readCharacterForm(wrap) {
    const inputs = wrap.querySelectorAll('input,textarea');
    return {
      name: inputs[0].value.trim(),
      aliases: inputs[1].value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
      identity: inputs[2].value.trim(),
      appearance: inputs[3].value.trim(),
      personality: inputs[4].value.trim(),
      catchphrase: inputs[5].value.trim(),
      bio: inputs[6].value.trim()
    };
  }

  function editCharacter(c) {
    const wrap = characterForm(c);
    const ok = UI.el('button', { class: 'primary', text: '保存' });
    const cancel = UI.el('button', { class: 'ghost', text: '取消' });
    const dialog = openDialog('人物卡', [wrap, UI.el('div', { class: 'row' }, [ok, cancel])]);
    ok.onclick = async function () {
      const data = readCharacterForm(wrap);
      if (c.id) await S.updateCharacter(c.id, data);
      else await S.createCharacter(state.book.id, data);
      dialog.close(); refresh();
    };
    cancel.onclick = function () { dialog.close(); };
  }

  async function delCharacter(c) {
    if (!UI.confirm('删除人物「' + (c.name || '未命名') + '」？')) return;
    await S.deleteCharacter(c.id); refresh();
  }

  /* ---------- 设定百科 ---------- */
  async function renderCodex(mount) {
    mount.innerHTML = '';
    const rows = await S.listCodex(state.book.id);
    const typeLabel = { place: '地点', faction: '势力', item: '物品', worldrule: '规则' };
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: r.name }),
        UI.el('span', { class: 'small muted', text: typeLabel[r.type] || r.type }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: '编辑', onclick: function () { editCodex(r); } }),
        UI.el('button', { class: 'danger small', text: '删', onclick: async function () {
          if (UI.confirm('删除设定「' + r.name + '」？')) { await S.deleteCodex(r.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无设定' }));
  }

  function editCodex(seed) {
    const f = seed || {};
    const wrap = UI.el('div');
    const typeSel = UI.el('select');
    [['place', '地点'], ['faction', '势力'], ['item', '物品'], ['worldrule', '世界规则']].forEach(function (o) {
      const opt = UI.el('option', { value: o[0], text: o[1] });
      if (f.type === o[0]) opt.selected = true;
      typeSel.appendChild(opt);
    });
    wrap.appendChild(UI.field('类型', typeSel));
    wrap.appendChild(UI.field('名称', UI.input('text', f.name, '名称')));
    wrap.appendChild(UI.field('别名（逗号分隔）', UI.input('text', (f.aliases || []).join('，'), '')));
    wrap.appendChild(UI.field('内容', UI.textarea(f.content, '设定说明')));
    const ok = UI.el('button', { class: 'primary', text: '保存' });
    const dialog = openDialog('设定百科', [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: '取消', onclick: function () { dialog.close(); } })])]);
    ok.onclick = async function () {
      const data = {
        type: typeSel.value, name: wrap.querySelectorAll('input')[0].value.trim(),
        aliases: wrap.querySelectorAll('input')[1].value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
        content: wrap.querySelectorAll('textarea')[0].value.trim()
      };
      if (f.id) await S.updateCodex(f.id, data); else await S.createCodex(state.book.id, data);
      dialog.close(); refresh();
    };
  }

  /* ---------- 年表 / 锚点 ---------- */
  async function renderTimeline(mount) {
    mount.innerHTML = '';
    const rows = await S.listTimeline(state.book.id);
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: (r.year || '?') + ' · ' + r.title }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: '编辑', onclick: function () { editTimeline(r); } }),
        UI.el('button', { class: 'danger small', text: '删', onclick: async function () {
          if (UI.confirm('删除该事件？')) { await S.deleteTimeline(r.id); refresh(); }
        } })
      ]));
      if (r.location) card.appendChild(UI.el('div', { class: 'small muted', text: '地点：' + r.location }));
      if (r.anchor && r.anchor.feeling) card.appendChild(UI.el('div', { class: 'small muted', text: '感受：' + r.anchor.feeling }));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无年表事件' }));
  }

  function editTimeline(seed) {
    const f = seed || {};
    const a = f.anchor || {};
    const wrap = UI.el('div');
    wrap.appendChild(UI.field('年份 / 年龄', UI.input('number', f.year, '如 1998 或 12')));
    wrap.appendChild(UI.field('事件标题', UI.input('text', f.title, '事件')));
    wrap.appendChild(UI.field('地点', UI.input('text', f.location, '')));
    wrap.appendChild(UI.field('在场人物（逗号分隔）', UI.input('text', (f.people || []).join('，'), '')));
    wrap.appendChild(UI.field('天气', UI.input('text', a.weather, '锚点：天气')));
    wrap.appendChild(UI.field('场景', UI.input('text', a.scene, '锚点：场景')));
    wrap.appendChild(UI.field('对话摘录', UI.input('text', a.quote, '锚点：对话')));
    wrap.appendChild(UI.field('物件', UI.input('text', a.object, '锚点：物件')));
    wrap.appendChild(UI.field('感受', UI.textarea(a.feeling, '锚点：情绪/感受')));
    const ok = UI.el('button', { class: 'primary', text: '保存' });
    const dialog = openDialog('年表 / 锚点', [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: '取消', onclick: function () { dialog.close(); } })])]);
    ok.onclick = async function () {
      const q = wrap.querySelectorAll('input,textarea');
      const data = {
        year: Number(q[0].value) || 0, title: q[1].value.trim(), location: q[2].value.trim(),
        people: q[3].value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
        anchor: { weather: q[4].value.trim(), scene: q[5].value.trim(), quote: q[6].value.trim(), object: q[7].value.trim(), feeling: q[8].value.trim() }
      };
      if (f.id) await S.updateTimeline(f.id, data); else await S.createTimeline(state.book.id, data);
      dialog.close(); refresh();
    };
  }

  /* ---------- 伏笔台账 ---------- */
  async function renderForeshadows(mount) {
    mount.innerHTML = '';
    const rows = await S.listForeshadows(state.book.id);
    const statusLabel = { open: '未回收', paidOff: '已回收' };
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: r.title }),
        UI.el('span', { class: 'small muted', text: statusLabel[r.status] || r.status }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: '编辑', onclick: function () { editForeshadow(r); } }),
        UI.el('button', { class: 'danger small', text: '删', onclick: async function () {
          if (UI.confirm('删除伏笔？')) { await S.deleteForeshadow(r.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无伏笔' }));
  }

  async function editForeshadow(seed) {
    const f = seed || {};
    const chapters = state.book ? await S.listChapters(state.book.id) : [];
    const wrap = UI.el('div');
    wrap.appendChild(UI.field('伏笔标题', UI.input('text', f.title, '')));
    const planted = chapterSelect(chapters, f.plantedChapter);
    const payoff = chapterSelect(chapters, f.payoffChapter);
    wrap.appendChild(UI.field('埋设章节', planted));
    wrap.appendChild(UI.field('回收章节', payoff));
    const status = UI.el('select');
    [['open', '未回收'], ['paidOff', '已回收']].forEach(function (o) {
      const opt = UI.el('option', { value: o[0], text: o[1] });
      if (f.status === o[0]) opt.selected = true;
      status.appendChild(opt);
    });
    wrap.appendChild(UI.field('状态', status));
    wrap.appendChild(UI.field('备注', UI.textarea(f.note, '')));
    const ok = UI.el('button', { class: 'primary', text: '保存' });
    const dialog = openDialog('伏笔台账', [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: '取消', onclick: function () { dialog.close(); } })])]);
    ok.onclick = async function () {
      const data = {
        title: wrap.querySelectorAll('input')[0].value.trim(),
        plantedChapter: planted.value || null, payoffChapter: payoff.value || null,
        status: status.value, note: wrap.querySelectorAll('textarea')[0].value.trim()
      };
      if (f.id) await S.updateForeshadow(f.id, data); else await S.createForeshadow(state.book.id, data);
      dialog.close(); refresh();
    };
  }

  function chapterSelect(chapters, current) {
    const sel = UI.el('select');
    sel.appendChild(UI.el('option', { value: '', text: '（未指定）' }));
    chapters.forEach(function (c) {
      const opt = UI.el('option', { value: c.id, text: c.title });
      if (current === c.id) opt.selected = true;
      sel.appendChild(opt);
    });
    return sel;
  }

  /* ---------- 碎片箱 ---------- */
  async function renderFragments(mount) {
    mount.innerHTML = '';
    const rows = await S.listFragments(state.book.id);
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'small', text: r.text }));
      card.appendChild(UI.el('div', { class: 'row', style: 'margin-top:6px' }, [
        UI.el('button', { class: 'ghost small', text: '写入当前章', onclick: function () { pushFragment(r); } }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'danger small', text: '删', onclick: async function () {
          if (UI.confirm('删除碎片？')) { await S.deleteFragment(r.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无灵感碎片' }));
  }

  async function pushFragment(fragment) {
    if (!state.chapter) { alert('请先选一章'); return; }
    const c = await S.getChapter(state.chapter.id);
    await S.updateChapter(c.id, { content: (c.content ? c.content + '\n\n' : '') + fragment.text });
    window.WApp.notify('碎片已写入当前章');
  }

  /* ---------- 图片库 ---------- */
  async function renderImages(mount) {
    mount.innerHTML = '';
    const rows = await S.listImages(state.book.id);
    rows.forEach(function (img) {
      const card = UI.el('div', { class: 'card' });
      const url = window.WImages.objectUrl(img);
      if (url) {
        const im = UI.el('img', { src: url, style: 'max-width:100%;border-radius:8px' });
        card.appendChild(im);
      }
      card.appendChild(UI.el('div', { class: 'small muted', text: img.name }));
      card.appendChild(UI.el('div', { class: 'row', style: 'margin-top:6px' }, [
        UI.el('button', { class: 'ghost small', text: '插入当前章', onclick: function () { insertImage(img); } }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'danger small', text: '删', onclick: async function () {
          if (UI.confirm('删除图片？')) { await S.deleteImage(img.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: '暂无图片' }));
  }

  async function insertImage(img) {
    if (!state.chapter) { alert('请先选一章'); return; }
    const editor = document.querySelector('#editor');
    const md = '\n![图片](' + img.id + ')\n';
    editor.value = editor.value + md;
    editor.dispatchEvent(new Event('input'));
    window.WApp.notify('图片标记已插入');
  }

  function addImagePicker(mount) {
    const picker = UI.el('input', { type: 'file', accept: 'image/*', style: 'width:auto' });
    picker.onchange = async function () {
      const file = picker.files[0];
      if (!file) return;
      try {
        await window.WImages.addImage(state.book.id, file, 'chapter', state.chapter ? state.chapter.id : null);
        refresh();
      } catch (e) { alert(e.message); }
      picker.value = '';
    };
    mount.appendChild(picker);
  }

  /* ---------- 弹窗 ---------- */
  function openDialog(title, children) {
    const mask = UI.el('div', { style: 'position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:100;display:flex;align-items:center;justify-content:center;padding:20px' });
    const box = UI.el('div', { class: 'card', style: 'width:min(420px,92vw);max-height:80vh;overflow-y:auto;background:var(--bg-panel)' });
    box.appendChild(UI.el('h3', { text: title }));
    children.forEach(function (c) { box.appendChild(c); });
    mask.appendChild(box);
    document.body.appendChild(mask);
    return { close: function () { mask.remove(); } };
  }

  function refresh() {
    if (state.book && window.WApp) window.WApp.refreshSide();
  }

  window.WPanels = {
    init, renderCharacters, renderCodex, renderTimeline, renderForeshadows,
    renderFragments, renderImages, addImagePicker, editCharacter, editCodex,
    editTimeline, editForeshadow, openDialog, state
  };
})();
