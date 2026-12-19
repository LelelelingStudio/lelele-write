/* lelele-write / theme.js  主题、字体、行距等外观设置 */
(function () {
  'use strict';

  const DEFAULTS = {
    theme: 'light',
    editorFont: 17,
    editorLh: 1.9,
    accent: '#4f6ef7'
  };

  async function load() {
    const settings = {};
    for (const k of Object.keys(DEFAULTS)) {
      settings[k] = await window.WDB.getSetting('theme:' + k, DEFAULTS[k]);
    }
    apply(settings);
    return settings;
  }

  function apply(s) {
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

  window.WTheme = { load, set, DEFAULTS };
})();
