/* lelele-write / i18n.js  中英文案字典 + 切换 */
(function () {
  'use strict';

  const DICT = {
    zh: {
      'brand': '✍️ 了了了写',
      'localNote': '本地优先 · 零后端 · 数据只存本机',
      'newBook': '+ 新书稿', 'addChapter': '+ 章节',
      'tree': '目录', 'snapshot': '📸 存快照', 'annotate': '✏️ 批注选段',
      'template': '文体模板…', 'import': '导入备份',
      'tree': '目录',
      'preview': '预览', 'openRead': '在了了了读打开',
      'epub': 'EPUB', 'txt': 'TXT', 'markdown': 'Markdown', 'json': 'JSON 备份',
      'chars': '字', 'chapters': '章', 'minutes': '约 {n} 分钟',
      'characters': '人物卡', 'codex': '设定百科', 'timeline': '年表 / 锚点',
      'foreshadow': '伏笔台账', 'fragments': '灵感碎片', 'images': '图片库',
      'graph': '关系图谱', 'classic': '文言素材', 'ai': 'AI 辅助',
      'scan': '一致性比对', 'scanBtn': '扫描全稿', 'annotation': '批注',
      'add': '+ 新增', 'tpl-narrative': '记叙文', 'tpl-expository': '说明文',
      'tpl-scifi': '虚构/科幻', 'tpl-memoir': '自传/经历',
      'expand': '人物卡扩写', 'dialogue': '对话示例', 'interview': '采访提纲',
      'aiOffline': '本地兜底（待接入小了）', 'aiOnline': '小了已接入'
    },
    en: {
      'brand': '✍️ lelele-write',
      'localNote': 'Local-first · no backend · stored only on this device',
      'newBook': '+ New book', 'addChapter': '+ Chapter',
      'tree': 'Contents', 'snapshot': '📸 Snapshot', 'annotate': '✏️ Annotate',
      'template': 'Template…', 'import': 'Import backup',
      'tree': 'Contents',
      'preview': 'Preview', 'openRead': 'Open in lelele-read',
      'epub': 'EPUB', 'txt': 'TXT', 'markdown': 'Markdown', 'json': 'JSON backup',
      'chars': 'words', 'chapters': 'chap.', 'minutes': '~ {n} min',
      'characters': 'Characters', 'codex': 'Codex', 'timeline': 'Timeline / anchors',
      'foreshadow': 'Foreshadows', 'fragments': 'Fragments', 'images': 'Images',
      'graph': 'Relation graph', 'classic': 'Classical Chinese', 'ai': 'AI assist',
      'scan': 'Consistency check', 'scanBtn': 'Scan draft', 'annotation': 'Notes',
      'add': '+ Add', 'tpl-narrative': 'Narrative', 'tpl-expository': 'Expository',
      'tpl-scifi': 'Fiction / Sci-fi', 'tpl-memoir': 'Memoir',
      'expand': 'Expand character', 'dialogue': 'Sample dialogue', 'interview': 'Interview guide',
      'aiOffline': 'Local fallback (Xiaole not connected)', 'aiOnline': 'Xiaole connected'
    }
  };

  let lang = 'zh';

  function init() {
    lang = localStorage.getItem('llw-lang') || 'zh';
    apply();
  }

  function t(key) {
    return (DICT[lang] && DICT[lang][key]) || DICT.zh[key] || key;
  }

  function set(next) {
    lang = next;
    localStorage.setItem('llw-lang', next);
    apply();
  }

  function apply() {
    document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
  }

  window.WI18N = { init, t, set, get: function () { return lang; } };
})();
