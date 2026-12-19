/* =========================================================
 * lelele-write / panels.js  右栏可编辑面板
 * 人物卡 / 设定百科 / 年表锚点 / 伏笔台账 / 碎片箱 / 图片库 / 批注
 * ========================================================= */
(function () {
  'use strict';
  const S = window.WStore;
  const UI = window.WUI;
  const T = function (k) { return window.WI18N.t(k); };

  let state = { book: null, chapter: null };
  const FRAG_SOURCE = { inspiration: 'srcInspiration', dialogue: 'srcDialogue', dream: 'srcDream', observation: 'srcObservation', other: 'srcOther' };

  function init(book, chapter) { state = { book: book, chapter: chapter }; }

  /* ---------- 人物卡 ---------- */
  async function renderCharacters(mount) {
    mount.innerHTML = '';
    const chars = await S.listCharacters(state.book.id);
    const chapters = await S.listChapters(state.book.id);
    chars.forEach(function (c) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: c.name || T('untitled') }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: T('edit'), onclick: function () { editCharacter(c); } }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: function () { delCharacter(c); } })
      ]));
      if (c.identity) card.appendChild(UI.el('div', { class: 'small muted', text: c.identity }));
      if (c.personality) card.appendChild(UI.el('div', { class: 'small muted', text: c.personality }));
      if (c.aliases && c.aliases.length) {
        card.appendChild(UI.el('div', { class: 'small muted', text: T('fAliases') + '：' + c.aliases.join('、') }));
      }
      const rels = c.relations || [];
      if (rels.length) {
        const names = rels.map(function (r) {
          const t = chars.find(function (x) { return x.id === r.targetId; });
          return (t ? t.name : '?') + (r.label ? '（' + r.label + '）' : '');
        }).join('、');
        card.appendChild(UI.el('div', { class: 'small muted', text: T('relLabel') + '：' + names }));
      }
      const refs = c.chapterRefs || [];
      if (refs.length) {
        const refNames = refs.map(function (id) {
          const ch = chapters.find(function (x) { return x.id === id; });
          return ch ? (ch.title || T('untitled')) : '?';
        }).join('、');
        card.appendChild(UI.el('div', { class: 'small muted', text: T('refChapter') + '：' + refNames }));
      }
      const tls = c.timeline || [];
      if (tls.length) {
        const tlText = tls.map(function (t) { return (t.time ? t.time + ' · ' : '') + (t.text || ''); }).join('；');
        card.appendChild(UI.el('div', { class: 'small muted', text: T('fTimeline') + '：' + tlText }));
      }
      mount.appendChild(card);
    });
    if (!chars.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyChar') }));
  }

  async function characterForm(seed) {
    const f = seed || {};
    const wrap = UI.el('div');
    wrap.appendChild(UI.field(T('fName'), UI.input('text', f.name, T('fName'))));
    wrap.appendChild(UI.field(T('fAliases'), UI.input('text', (f.aliases || []).join('，'), T('fAliasExample'))));
    wrap.appendChild(UI.field(T('fIdentity'), UI.input('text', f.identity, T('fIdentityPh'))));
    wrap.appendChild(UI.field(T('fAppearance'), UI.input('text', f.appearance, T('fAppearance'))));
    wrap.appendChild(UI.field(T('fPersonality'), UI.input('text', f.personality, T('fPersonality'))));
    wrap.appendChild(UI.field(T('fCatchphrase'), UI.input('text', f.catchphrase, T('fCatchphrase'))));
    wrap.appendChild(UI.field(T('fBio'), UI.textarea(f.bio, T('fBioPh'))));

    // 关系子列表：选已有人物 + 关系描述
    const all = await S.listCharacters(state.book.id);
    const others = all.filter(function (x) { return x.id !== f.id; });
    const relBox = UI.el('div', { class: 'ui-field' });
    relBox.appendChild(UI.el('label', { text: T('relLabel') }));
    const relList = UI.el('div', { class: 'rel-list' });
    (f.relations || []).forEach(function (rel) {
      relList.appendChild(relRow(others, rel));
    });
    const addRel = UI.el('button', { class: 'ghost small', text: '+ ' + T('relAdd') });
    addRel.onclick = function () { relList.appendChild(relRow(others, null)); };
    relBox.appendChild(relList); relBox.appendChild(addRel);
    wrap.appendChild(relBox);

    // 关联章节子列表：选章节，存章节 id 数组
    const chapters = await S.listChapters(state.book.id);
    const refBox = UI.el('div', { class: 'ui-field' });
    refBox.appendChild(UI.el('label', { text: T('refChapter') }));
    const refList = UI.el('div', { class: 'ref-list' });
    (f.chapterRefs || []).forEach(function (refId) { refList.appendChild(refRow(chapters, refId)); });
    const addRef = UI.el('button', { class: 'ghost small', text: '+ ' + T('refChapter') });
    addRef.onclick = function () { refList.appendChild(refRow(chapters, null)); };
    refBox.appendChild(refList); refBox.appendChild(addRef);
    wrap.appendChild(refBox);

    // 人物经历子列表：时间/阶段 + 事件（与全书年表区分，挂在人物名下）
    const tlBox = UI.el('div', { class: 'ui-field' });
    tlBox.appendChild(UI.el('label', { text: T('fTimeline') }));
    const tlList = UI.el('div', { class: 'tl-list' });
    (f.timeline || []).forEach(function (tl) { tlList.appendChild(tlRow(tl)); });
    const addTl = UI.el('button', { class: 'ghost small', text: '+ ' + T('relAddTimeline') });
    addTl.onclick = function () { tlList.appendChild(tlRow(null)); };
    tlBox.appendChild(tlList); tlBox.appendChild(addTl);
    wrap.appendChild(tlBox);
    return wrap;
  }

  function relRow(others, rel) {
    const row = UI.el('div', { class: 'row', style: 'margin-bottom:6px;gap:6px;flex-wrap:wrap' });
    const sel = UI.el('select');
    sel.appendChild(UI.el('option', { value: '', text: T('unspecified') }));
    others.forEach(function (o) {
      const opt = UI.el('option', { value: o.id, text: o.name || T('untitled') });
      if (rel && rel.targetId === o.id) opt.selected = true;
      sel.appendChild(opt);
    });
    const desc = UI.input('text', rel ? rel.label || '' : '', T('relDescPh'));
    desc.style.flex = '1 1 90px';
    const del = UI.el('button', { class: 'danger small', text: T('delete') });
    del.onclick = function () { row.remove(); };
    row.appendChild(sel); row.appendChild(desc); row.appendChild(del);
    return row;
  }

  function readRelations(wrap) {
    const rels = [];
    wrap.querySelectorAll('.rel-list .row').forEach(function (row) {
      const sel = row.querySelector('select');
      const desc = row.querySelector('input');
      if (sel && sel.value) rels.push({ targetId: sel.value, label: desc ? desc.value.trim() : '' });
    });
    return rels;
  }

  function refRow(chapters, refId) {
    const row = UI.el('div', { class: 'row', style: 'margin-bottom:6px;gap:6px;flex-wrap:wrap' });
    const sel = UI.el('select');
    sel.appendChild(UI.el('option', { value: '', text: T('unspecified') }));
    chapters.forEach(function (ch) {
      const opt = UI.el('option', { value: ch.id, text: ch.title || T('untitled') });
      if (refId === ch.id) opt.selected = true;
      sel.appendChild(opt);
    });
    const del = UI.el('button', { class: 'danger small', text: T('delete') });
    del.onclick = function () { row.remove(); };
    row.appendChild(sel); row.appendChild(del);
    return row;
  }

  function readRefs(wrap) {
    const refs = [];
    wrap.querySelectorAll('.ref-list .row').forEach(function (row) {
      const sel = row.querySelector('select');
      if (sel && sel.value) refs.push(sel.value);
    });
    return refs;
  }

  function tlRow(tl) {
    const row = UI.el('div', { class: 'row', style: 'margin-bottom:6px;gap:6px;flex-wrap:wrap' });
    const time = UI.input('text', tl ? tl.time || '' : '', T('tlTime'));
    time.style.flex = '0 0 90px';
    const text = UI.input('text', tl ? tl.text || '' : '', T('tlEvent'));
    text.style.flex = '1 1 90px';
    const del = UI.el('button', { class: 'danger small', text: T('delete') });
    del.onclick = function () { row.remove(); };
    row.appendChild(time); row.appendChild(text); row.appendChild(del);
    return row;
  }

  function readTimeline(wrap) {
    const list = [];
    wrap.querySelectorAll('.tl-list .row').forEach(function (row) {
      const i = row.querySelectorAll('input');
      const time = i[0].value.trim();
      const text = i[1].value.trim();
      if (text) list.push({ time: time, text: text });
    });
    return list;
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
      bio: inputs[6].value.trim(),
      relations: readRelations(wrap),
      chapterRefs: readRefs(wrap),
      timeline: readTimeline(wrap)
    };
  }

  async function editCharacter(c) {
    const wrap = await characterForm(c);
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dialog = openDialog(T('dialogChar'), [wrap, UI.el('div', { class: 'row' }, [ok, cancel])]);
    ok.onclick = async function () {
      try {
        const data = readCharacterForm(wrap);
        if (c && c.id) await S.updateCharacter(c.id, data);
        else await S.createCharacter(state.book.id, data);
        dialog.close(); refresh();
      } catch (e) {
        UI.toast((T('saveFailed') || '保存失败：') + (e.message || e));
      }
    };
    cancel.onclick = function () { dialog.close(); };
  }

  async function delCharacter(c) {
    if (!await confirmDialog(T('delChar').replace('{n}', c.name || '?'), { danger: true })) return;
    await S.deleteCharacter(c.id); refresh();
  }

  /* ---------- 设定百科 ---------- */
  async function renderCodex(mount) {
    mount.innerHTML = '';
    const rows = await S.listCodex(state.book.id);
    const allChars = await S.listCharacters(state.book.id);
    const nameMap = {};
    allChars.forEach(function (c) { nameMap[c.id] = c.name || T('untitled'); });
    rows.forEach(function (r) { nameMap[r.id] = r.name || T('untitled'); });
    const typeLabel = { place: T('cxPlace'), faction: T('cxFaction'), item: T('cxItem'), worldrule: T('cxRule') };
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: r.name }),
        UI.el('span', { class: 'small muted', text: typeLabel[r.type] || r.type }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: T('edit'), onclick: function () { editCodex(r).catch(function (e) { UI.toast((T('saveFailed') || '保存失败：') + (e.message || e)); }); } }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: async function () {
          if (await confirmDialog(T('delCodex').replace('{n}', r.name), { danger: true })) { await S.deleteCodex(r.id); refresh(); }
        } })
      ]));
      const links = r.links || [];
      if (links.length) {
        const names = links.map(function (l) {
          return (nameMap[l.targetId] || '?') + (l.label ? '（' + l.label + '）' : '');
        }).join('、');
        card.appendChild(UI.el('div', { class: 'small muted', text: T('relLink') + '：' + names }));
      }
      if (r.url) {
        card.appendChild(UI.el('a', { class: 'small muted', href: r.url, target: '_blank', rel: 'noopener noreferrer', text: T('externalLink') + '：' + r.url }));
      }
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyCodex') }));
  }

  async function editCodex(seed) {
    const f = seed || {};
    const allChars = await S.listCharacters(state.book.id);
    const allCodex = (await S.listCodex(state.book.id)).filter(function (x) { return x.id !== f.id; });
    const targets = [].concat(
      allChars.map(function (c) { return { id: c.id, label: T('relLabel') + '·' + (c.name || T('untitled')) }; }),
      allCodex.map(function (r) { return { id: r.id, label: T('cxName') + '·' + (r.name || T('untitled')) }; })
    );
    const wrap = UI.el('div');
    const typeSel = UI.el('select');
    [['place', T('cxPlace')], ['faction', T('cxFaction')], ['item', T('cxItem')], ['worldrule', T('cxRule')]].forEach(function (o) {
      const opt = UI.el('option', { value: o[0], text: o[1] });
      if (f.type === o[0]) opt.selected = true;
      typeSel.appendChild(opt);
    });
    wrap.appendChild(UI.field(T('fType'), typeSel));
    wrap.appendChild(UI.field(T('cxName'), UI.input('text', f.name, T('cxName'))));
    wrap.appendChild(UI.field(T('fAliases'), UI.input('text', (f.aliases || []).join('，'), '')));
    wrap.appendChild(UI.field(T('fContent'), UI.textarea(f.content, T('fContentPh'))));
    const urlInput = UI.input('text', f.url || '', T('cxUrlPh'));
    wrap.appendChild(UI.field(T('cxUrl'), urlInput));
    // 关联条目子列表：选人物或设定 + 关系描述
    const linkBox = UI.el('div', { class: 'ui-field' });
    linkBox.appendChild(UI.el('label', { text: T('relLink') }));
    const linkList = UI.el('div', { class: 'link-list' });
    (f.links || []).forEach(function (lk) { linkList.appendChild(linkRow(targets, lk)); });
    const addLink = UI.el('button', { class: 'ghost small', text: '+ ' + T('relLink') });
    addLink.onclick = function () { linkList.appendChild(linkRow(targets, null)); };
    linkBox.appendChild(linkList); linkBox.appendChild(addLink);
    wrap.appendChild(linkBox);
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const dialog = openDialog(T('dialogCodex'), [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: T('cancel'), onclick: function () { dialog.close(); } })])]);
    ok.onclick = async function () {
      const urlRaw = wrap.querySelectorAll('input')[2].value.trim();
      const data = {
        type: typeSel.value, name: wrap.querySelectorAll('input')[0].value.trim(),
        aliases: wrap.querySelectorAll('input')[1].value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
        content: wrap.querySelectorAll('textarea')[0].value.trim(),
        url: normalizeUrl(urlRaw),
        links: readLinks(wrap)
      };
      if (f.id) await S.updateCodex(f.id, data); else await S.createCodex(state.book.id, data);
      dialog.close(); refresh();
    };
  }

  function linkRow(targets, link) {
    const row = UI.el('div', { class: 'row', style: 'margin-bottom:6px;gap:6px;flex-wrap:wrap' });
    const sel = UI.el('select');
    sel.appendChild(UI.el('option', { value: '', text: T('unspecified') }));
    targets.forEach(function (t) {
      const opt = UI.el('option', { value: t.id, text: t.label });
      if (link && link.targetId === t.id) opt.selected = true;
      sel.appendChild(opt);
    });
    const desc = UI.input('text', link ? link.label || '' : '', T('relDescPh'));
    desc.style.flex = '1 1 90px';
    const del = UI.el('button', { class: 'danger small', text: T('delete') });
    del.onclick = function () { row.remove(); };
    row.appendChild(sel); row.appendChild(desc); row.appendChild(del);
    return row;
  }

  function readLinks(wrap) {
    const links = [];
    wrap.querySelectorAll('.link-list .row').forEach(function (row) {
      const sel = row.querySelector('select');
      const desc = row.querySelector('input');
      if (sel && sel.value) links.push({ targetId: sel.value, label: desc ? desc.value.trim() : '' });
    });
    return links;
  }

  function normalizeUrl(u) {
    u = (u || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    return 'https://' + u;
  }

  /* ---------- 年表 / 锚点 ---------- */
  async function renderTimeline(mount) {
    mount.innerHTML = '';
    const rows = await S.listTimeline(state.book.id);
    rows.forEach(function (r) {
      const a = r.anchor || {};
      const card = UI.el('div', { class: 'card' });
      const age = r.age ? ' · ' + r.age : '';
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: (r.year || '?') + age + ' · ' + r.title }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: T('edit'), onclick: function () { editTimeline(r); } }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: async function () {
          if (await confirmDialog(T('delTimeline'), { danger: true })) { await S.deleteTimeline(r.id); refresh(); }
        } })
      ]));
      if (r.people && r.people.length) card.appendChild(UI.el('div', { class: 'small muted', text: T('tlPeople') + '：' + r.people.join('、') }));
      if (r.location) card.appendChild(UI.el('div', { class: 'small muted', text: T('labelLocation') + '：' + r.location }));
      if (a.weather) card.appendChild(UI.el('div', { class: 'small muted', text: T('anchorWeather') + '：' + a.weather }));
      if (a.scene) card.appendChild(UI.el('div', { class: 'small muted', text: T('anchorScene') + '：' + a.scene }));
      if (a.quote) card.appendChild(UI.el('div', { class: 'small muted', text: T('anchorQuote') + '：' + a.quote }));
      if (a.object) card.appendChild(UI.el('div', { class: 'small muted', text: T('anchorObject') + '：' + a.object }));
      if (a.feeling) card.appendChild(UI.el('div', { class: 'small muted', text: T('labelFeeling') + '：' + a.feeling }));
      if (r.sourceRef) card.appendChild(UI.el('div', { class: 'small muted', text: T('tlSource') + '：' + r.sourceRef }));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyTimeline') }));
  }

  function editTimeline(seed) {
    const f = seed || {};
    const a = f.anchor || {};
    const wrap = UI.el('div');
    wrap.appendChild(UI.field(T('tlYear'), UI.input('number', f.year, T('tlYearPh'))));
    wrap.appendChild(UI.field(T('tlAge'), UI.input('text', f.age, T('tlAgePh'))));
    wrap.appendChild(UI.el('div', { class: 'small muted', style: 'margin-bottom:10px', text: T('tlYearNote') }));
    wrap.appendChild(UI.field(T('tlTitle'), UI.input('text', f.title, T('tlTitle'))));
    wrap.appendChild(UI.field(T('labelLocation'), UI.input('text', f.location, '')));
    wrap.appendChild(UI.field(T('tlPeople'), UI.input('text', (f.people || []).join('，'), '')));
    wrap.appendChild(UI.field(T('tlWeather'), UI.input('text', a.weather, T('anchorWeather'))));
    wrap.appendChild(UI.field(T('tlScene'), UI.input('text', a.scene, T('anchorScene'))));
    wrap.appendChild(UI.field(T('tlQuote'), UI.input('text', a.quote, T('anchorQuote'))));
    wrap.appendChild(UI.field(T('tlObject'), UI.input('text', a.object, T('anchorObject'))));
    wrap.appendChild(UI.field(T('labelFeeling'), UI.textarea(a.feeling, T('anchorFeeling'))));
    wrap.appendChild(UI.field(T('tlSource'), UI.input('text', f.sourceRef, T('tlSource'))));
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const dialog = openDialog(T('dialogTimeline'), [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: T('cancel'), onclick: function () { dialog.close(); } })])]);
    ok.onclick = async function () {
      const q = wrap.querySelectorAll('input,textarea');
      const data = {
        year: Number(q[0].value) || 0, age: q[1].value.trim(), title: q[2].value.trim(), location: q[3].value.trim(),
        people: q[4].value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean),
        anchor: { weather: q[5].value.trim(), scene: q[6].value.trim(), quote: q[7].value.trim(), object: q[8].value.trim(), feeling: q[9].value.trim() },
        sourceRef: q[10].value.trim()
      };
      if (f.id) await S.updateTimeline(f.id, data); else await S.createTimeline(state.book.id, data);
      dialog.close(); refresh();
    };
  }

  /* ---------- 伏笔台账 ---------- */
  async function renderForeshadows(mount) {
    mount.innerHTML = '';
    const rows = await S.listForeshadows(state.book.id);
    const chapters = state.book ? await S.listChapters(state.book.id) : [];
    const chTitle = function (id) { const c = chapters.find(function (x) { return x.id === id; }); return c ? c.title : ''; };
    const statusLabel = { open: T('fsOpen'), paidOff: T('fsPaid') };
    rows.forEach(function (r) {
      const card = UI.el('div', { class: 'card' });
      card.appendChild(UI.el('div', { class: 'row' }, [
        UI.el('strong', { text: r.title }),
        UI.el('span', { class: 'small muted', text: statusLabel[r.status] || r.status }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'ghost small', text: T('edit'), onclick: function () { editForeshadow(r); } }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: async function () {
          if (await confirmDialog(T('delForeshadow'), { danger: true })) { await S.deleteForeshadow(r.id); refresh(); }
        } })
      ]));
      if (r.plantedChapter) card.appendChild(UI.el('div', { class: 'small muted', text: T('fsPlanted') + '：' + chTitle(r.plantedChapter) }));
      if (r.payoffChapter) card.appendChild(UI.el('div', { class: 'small muted', text: T('fsPayoff') + '：' + chTitle(r.payoffChapter) }));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyForeshadow') }));
  }

  async function editForeshadow(seed) {
    const f = seed || {};
    const chapters = state.book ? await S.listChapters(state.book.id) : [];
    const wrap = UI.el('div');
    wrap.appendChild(UI.field(T('fsTitle'), UI.input('text', f.title, '')));
    const planted = chapterSelect(chapters, f.plantedChapter);
    const payoff = chapterSelect(chapters, f.payoffChapter);
    wrap.appendChild(UI.field(T('fsPlanted'), planted));
    wrap.appendChild(UI.field(T('fsPayoff'), payoff));
    const status = UI.el('select');
    [['open', T('fsOpen')], ['paidOff', T('fsPaid')]].forEach(function (o) {
      const opt = UI.el('option', { value: o[0], text: o[1] });
      if (f.status === o[0]) opt.selected = true;
      status.appendChild(opt);
    });
    wrap.appendChild(UI.field(T('fStatus'), status));
    wrap.appendChild(UI.field(T('fNote'), UI.textarea(f.note, '')));
    const ok = UI.el('button', { class: 'primary', text: T('save') });
    const dialog = openDialog(T('dialogForeshadow'), [wrap, UI.el('div', { class: 'row' }, [ok, UI.el('button', { class: 'ghost', text: T('cancel'), onclick: function () { dialog.close(); } })])]);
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
    sel.appendChild(UI.el('option', { value: '', text: T('unspecified') }));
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
      if (r.sourceType && FRAG_SOURCE[r.sourceType]) card.appendChild(UI.el('div', { class: 'small muted', text: T('fragSource') + '：' + T(FRAG_SOURCE[r.sourceType]) }));
      if (r.tags && r.tags.length) card.appendChild(UI.el('div', { class: 'small muted', text: '# ' + r.tags.join('  #') }));
      card.appendChild(UI.el('div', { class: 'row', style: 'margin-top:6px' }, [
        UI.el('button', { class: 'ghost small', text: T('pushToChapter'), onclick: function () { pushFragment(r); } }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: async function () {
          if (await confirmDialog(T('delFragment'), { danger: true })) { await S.deleteFragment(r.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyFragment') }));
  }

  async function pushFragment(fragment) {
    if (!state.chapter) { UI.toast(window.WI18N.t('pickChapter')); return; }
    const c = await S.getChapter(state.chapter.id);
    const next = (c.content ? c.content + '\n\n' : '') + fragment.text;
    await S.updateChapter(c.id, { content: next });
    // 同步当前编辑器，避免正文显示与库不一致
    const editor = document.querySelector('#editor');
    if (editor) editor.value = next;
    window.WApp.notify(T('fragmentPushed'));
  }

  /* ---------- 图片库 ---------- */
  async function renderImages(mount) {
    mount.innerHTML = '';
    // 重渲染前释放上一轮创建的 objectURL，避免内存泄漏
    (mount._urls || []).forEach(function (u) { if (u) URL.revokeObjectURL(u); });
    mount._urls = [];
    const rows = await S.listImages(state.book.id);
    rows.forEach(function (img) {
      const card = UI.el('div', { class: 'card' });
      const url = window.WImages.objectUrl(img);
      if (url) {
        mount._urls.push(url);
        const im = UI.el('img', { src: url, style: 'max-width:100%;border-radius:8px' });
        card.appendChild(im);
      }
      card.appendChild(UI.el('div', { class: 'small muted', text: img.name }));
      card.appendChild(UI.el('div', { class: 'row', style: 'margin-top:6px' }, [
        UI.el('button', { class: 'ghost small', text: T('insertToChapter'), onclick: function () { insertImage(img); } }),
        UI.el('span', { class: 'spacer' }),
        UI.el('button', { class: 'danger small', text: T('delete'), onclick: async function () {
          if (await confirmDialog(T('delImage'), { danger: true })) { await S.deleteImage(img.id); refresh(); }
        } })
      ]));
      mount.appendChild(card);
    });
    if (!rows.length) mount.appendChild(UI.el('div', { class: 'small muted', text: T('emptyImage') }));
  }

  async function insertImage(img) {
    if (!state.chapter) { UI.toast(window.WI18N.t('pickChapter')); return; }
    const editor = document.querySelector('#editor');
    if (!editor) return;
    const md = '![' + T('imageAlt') + '](' + img.id + ')';
    const start = (editor.selectionStart == null) ? editor.value.length : editor.selectionStart;
    const end = (editor.selectionEnd == null) ? editor.value.length : editor.selectionEnd;
    const before = editor.value.slice(0, start);
    const after = editor.value.slice(end);
    // 图片标记独占一行：前后按需补换行
    const padBefore = before && !/\n$/.test(before) ? '\n' : '';
    const padAfter = after && !/^\n/.test(after) ? '\n' : '';
    editor.value = before + padBefore + md + padAfter + after;
    const caret = (before + padBefore + md).length;
    editor.selectionStart = editor.selectionEnd = caret;
    editor.dispatchEvent(new Event('input'));
    editor.focus();
    window.WApp.notify(T('imageInserted'));
  }

  function addImagePicker(mount) {
    mount.innerHTML = ''; // 仅保留一个上传区，避免反复刷新后文件输入框累积
    const zone = UI.el('div', { class: 'drop-zone', role: 'button', tabindex: '0' });
    const hint = UI.el('div', { class: 'dz-hint', text: T('dropHint') });
    const picker = UI.el('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none' });
    zone.appendChild(hint);
    zone.appendChild(picker);

    async function handleFiles(files) {
      if (!files || !files.length) return;
      try {
        for (const f of Array.from(files)) {
          await window.WImages.addImage(state.book.id, f, 'chapter', state.chapter ? state.chapter.id : null);
        }
        refresh();
      } catch (e) { UI.toast(e.message); }
      picker.value = '';
    }
    zone.onclick = function () { picker.click(); };
    zone.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker.click(); } };
    picker.onchange = function () { handleFiles(picker.files); };
    zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('drag-over'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault(); zone.classList.remove('drag-over');
      handleFiles(e.dataTransfer.files);
    });
    mount.appendChild(zone);
  }

  /* ---------- 日更打卡 ---------- */
  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  async function renderCheckins(mount) {
    if (!mount) return;
    const T = window.WI18N.t;
    mount.innerHTML = '';
    const list = await S.listCheckins(state.book.id);
    list.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    const totalDays = list.length;
    const totalWords = list.reduce(function (s, c) { return s + (Number(c.words) || 0); }, 0);
    const today = todayStr();
    const todayHit = list.find(function (c) { return c.date === today; });
    mount.appendChild(UI.el('div', { class: 'small muted', style: 'margin-bottom:8px', text: T('checkinTotal').replace('{n}', totalDays).replace('{w}', totalWords) }));
    if (todayHit) {
      mount.appendChild(UI.el('div', { class: 'small', style: 'margin-bottom:6px', text: '✓ ' + todayHit.date + ' · ' + todayHit.words + ' ' + T('chars') }));
    }
    if (!list.length) {
      mount.appendChild(UI.el('div', { class: 'empty small muted', text: T('checkinEmpty') }));
      return;
    }
    const box = UI.el('div', {});
    list.forEach(function (c) {
      const row = UI.el('div', { class: 'row', style: 'padding:6px 0;gap:8px;align-items:baseline' });
      row.appendChild(UI.el('span', { class: 'small muted', style: 'flex:0 0 96px', text: c.date }));
      row.appendChild(UI.el('span', { class: 'small', text: c.words + ' ' + T('chars') }));
      if (c.note) row.appendChild(UI.el('span', { class: 'small muted', style: 'flex:1', text: c.note }));
      box.appendChild(row);
    });
    mount.appendChild(box);
  }

  async function openCheckinDialog() {
    const T = window.WI18N.t;
    const st = await window.WStats.bookStats(state.book.id);
    const wordsInput = UI.input('number', String(st.words), '0');
    wordsInput.min = '0';
    const noteInput = UI.textarea('', T('checkinNote'));
    const wrap = UI.el('div', {});
    wrap.appendChild(UI.field(T('checkinWords'), wordsInput));
    wrap.appendChild(UI.field(T('checkinNote'), noteInput));
    const ok = UI.el('button', { class: 'primary', text: T('confirm') });
    const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
    const dlg = openDialog(T('checkinBtn'), [wrap, UI.el('div', { class: 'row', style: 'justify-content:flex-end' }, [cancel, ok])]);
    ok.onclick = async function () {
      const words = Math.max(0, Number(wordsInput.value) || 0);
      try {
        await S.addCheckin(state.book.id, todayStr(), words, noteInput.value.trim());
        dlg.close();
        refresh();
        UI.toast(T('checkinDone'));
      } catch (e) { UI.toast(e.message); }
    };
    cancel.onclick = function () { dlg.close(); };
  }

  /* ---------- 弹窗 ---------- */
  function openDialog(title, children, onClose) {
    const mask = UI.el('div', { class: 'modal-mask' });
    const box = UI.el('div', { class: 'modal-box' });
    const head = UI.el('div', { class: 'modal-head' });
    head.appendChild(UI.el('h3', { text: title }));
    const closeBtn = UI.el('button', { class: 'ghost icon-btn', text: '×', title: T('close') });
    head.appendChild(closeBtn);
    box.appendChild(head);
    children.forEach(function (c) { box.appendChild(c); });
    mask.appendChild(box);
    function close() { mask.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    closeBtn.onclick = close;
    mask.addEventListener('mousedown', function (e) { if (e.target === mask) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(mask);
    return { close: close };
  }

  /* 应用内确认框：返回 Promise<boolean>，替代原生 confirm（避免 WebView 拦截） */
  function confirmDialog(msg, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      let done = false;
      const finish = function (ok) { if (done) return; done = true; resolve(ok); };
      const ok = UI.el('button', { class: opts.danger ? 'danger' : 'primary', text: opts.okText || T('confirm') });
      const cancel = UI.el('button', { class: 'ghost', text: T('cancel') });
      const d = openDialog(opts.title || T('confirm'), [
        UI.el('div', { class: 'text-dialog', text: msg }),
        UI.el('div', { class: 'row', style: 'justify-content:flex-end' }, [cancel, ok])
      ], function () { finish(false); });
      ok.onclick = function () { d.close(); finish(true); };
      cancel.onclick = function () { d.close(); finish(false); };
    });
  }

  function refresh() {
    if (state.book && window.WApp) window.WApp.refreshSide();
  }

  window.WPanels = {
    init, renderCharacters, renderCodex, renderTimeline, renderForeshadows,
    renderFragments, renderImages, addImagePicker, renderCheckins, openCheckinDialog,
    editCharacter, editCodex, editTimeline, editForeshadow, openDialog, confirmDialog, state
  };
})();
