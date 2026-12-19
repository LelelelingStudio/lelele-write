/* lelele-write / ui-helpers.js  通用 DOM 小工具 */
(function () {
  'use strict';

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') e.className = attrs[k];
        else if (k === 'text') e.textContent = attrs[k];
        else if (k === 'html') e.innerHTML = attrs[k];
        else if (k.startsWith('on') && typeof attrs[k] === 'function') {
          e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function field(label, input) {
    const wrap = el('div', { class: 'ui-field' });
    wrap.appendChild(el('label', { text: label }));
    wrap.appendChild(input);
    return wrap;
  }

  function input(type, value, placeholder) {
    const i = el('input', { type: type || 'text', placeholder: placeholder || '' });
    if (value != null) i.value = value;
    return i;
  }

  function textarea(value, placeholder) {
    const t = el('textarea', { rows: 3, placeholder: placeholder || '' });
    if (value != null) t.value = value;
    return t;
  }

  function select(value) {
    const s = el('select');
    if (value != null) s.value = value;
    return s;
  }

  function confirm(msg) { return window.confirm(msg); }

  // 轻提示：优先走应用内 toast，未就绪时回退原生 alert
  function toast(msg) {
    if (window.WApp && typeof window.WApp.notify === 'function') window.WApp.notify(msg);
    else alert(msg);
  }

  window.WUI = { el, field, input, textarea, select, confirm, toast };
})();
