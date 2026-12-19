/* lelele-write / templates.js  文体骨架模板 + 文言展示面板 */
(function () {
  'use strict';

  const TEMPLATES = {
    narrative: {
      name: '记叙文',
      outline: ['开头：交代时间、地点、人物', '经过：事情的起因、发展、转折', '高潮：最关键的场面', '结尾：结果与感受']
    },
    expository: {
      name: '说明文',
      outline: ['对象：说明什么事物/事理', '特征：外形、构造、功能、原理', '顺序：空间 / 时间 / 逻辑', '补充：用途、注意事项']
    },
    scifi: {
      name: '虚构 / 科幻',
      outline: ['设定：世界规则、背景与冲突', '人物：主角目标与阻力', '展开：事件升级与抉择', '结局：走向与余味']
    },
    memoir: {
      name: '自传 / 经历',
      outline: ['年表：按年龄段梳理事件', '场景：选关键经历展开', '细节：锚点（天气/对话/物件/感受）', '感悟：这件事带来的影响']
    }
  };

  const CLASSIC = {
    particles: ['之', '其', '而', '以', '于', '乃', '则', '虽', '然', '盖', '夫', '焉'],
    phrases: ['盖……也', '……者，……也', '况乎……', '是以……', '然则……', '尝……于……'],
    honorifics: ['足下', '阁下', '令尊', '令堂', '贤弟', '尊驾']
  };

  function applyTemplate(kind) {
    const t = TEMPLATES[kind];
    if (!t) return '';
    const T = window.WI18N.t;
    const nameKey = 'tpl-' + kind;
    const outlineKey = 'outline-' + kind;
    const outline = T(outlineKey) || t.outline;
    return '【' + T(nameKey) + '】\n' + outline.map(function (o, i) { return (i + 1) + '. ' + o; }).join('\n') + '\n\n';
  }

  window.WTemplates = { TEMPLATES, CLASSIC, applyTemplate };
})();
