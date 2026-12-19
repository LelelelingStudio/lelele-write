/* lelele-write / theme.js  主题、字体、行距等外观设置 */
(function () {
  'use strict';

  const DEFAULTS = {
    theme: 'light',
    editorFont: 17,
    editorLh: 1.9,
    accent: '#4f6ef7'
  };

  let current = Object.assign({}, DEFAULTS);

  async function load() {
    const settings = {};
    for (const k of Object.keys(DEFAULTS)) {
      settings[k] = await window.WDB.getSetting('theme:' + k, DEFAULTS[k]);
    }
    apply(settings);
    return settings;
  }

  function apply(s) {
    current = Object.assign({}, current, s);
    document.documentElement.setAttribute('data-theme', s.theme);
    document.documentElement.style.setProperty('--editor-font', s.editorFont + 'px');
    document.documentElement.style.setProperty('--editor-lh', s.editorLh);
    document.documentElement.style.setProperty('--accent', s.accent);
  }

  async function set(key, value) {
    await window.WDB.setSetting('theme:' + key, value);
    const cur = await load();
    apply(cur);
  }

  // 导出当前外观（含默认值兜底），备份与设置面板回填用
  function snapshot() { return Object.assign({}, current); }

  async function restore(s) {
    if (!s) return;
    for (const k of Object.keys(DEFAULTS)) {
      if (s[k] != null) await window.WDB.setSetting('theme:' + k, s[k]);
    }
    await load();
  }

  window.WTheme = { load, set, snapshot, restore, DEFAULTS };
})();
