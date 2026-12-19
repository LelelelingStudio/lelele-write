/* =========================================================
 * lelele-write / ai-bridge.js
 * 小了（lelele-ai）接入位。
 *  - 未接通时：本地规则兜底（人物卡扩写、对话示例、采访追问）
 *  - 接通后：按 preset=write 隔离，注入当前章/人物卡上下文
 * 说明：跨站 SDK 域名白名单需 ai 侧加入 write.leleleling.site
 *      与预览域 lelele-write.surge.sh。
 * ========================================================= */
(function () {
  'use strict';

  let connected = false;

  function init() {
    // 小了 SDK 由 index.html 以 data-preset=write 加载；检测全局挂载
    if (window.Xiaole && (typeof window.Xiaole.ask === 'function' || typeof window.Xiaole.askWith === 'function')) {
      connected = true;
    }
    return connected;
  }

  /* 按 ai 回执：宿主设 window.__XIAOLE_CONTEXT__（≤900 字符）注入当前上下文 */
  function setContext(book, chapter, characters) {
    const parts = [];
    if (book) parts.push('书稿：' + (book.title || ''));
    if (chapter) parts.push('当前章：' + (chapter.title || ''));
    if (chapter && chapter.content) parts.push('正文摘要：' + chapter.content.slice(0, 400));
    if (characters && characters.length) {
      parts.push('人物：' + characters.map(function (c) { return c.name; }).join('、'));
    }
    let ctx = parts.join('\n');
    if (ctx.length > 900) ctx = ctx.slice(0, 900);
    window.__XIAOLE_CONTEXT__ = ctx;
  }

  /* 本地兜底：人物卡扩写 */
  function localExpandCharacter(seed) {
    const p = seed.personality || '性格沉稳';
    const lines = [
      `【${seed.name || '未命名'}】身份：${seed.identity || '待定'}。`,
      `外貌：${seed.appearance || '（待补充外形特征）'}。`,
      `性格：${p}。口头禅：${seed.catchphrase || '（待补充）'}。`,
      `生平线索：围绕 ${seed.name || '该人物'} 的成长环境、关键转折与人物关系展开。`
    ];
    return lines.join('\n');
  }

  /* 本地兜底：对话示例 */
  function localDialogue(character, scene) {
    const c = character || { name: '对方', catchphrase: '……' };
    return [
      `「${c.name}」：${scene || '你把当时的场景说一下，这里给几句草稿。'}`,
      `「${c.name}」：${c.catchphrase || '（接一句符合人物性格的回应）'}`
    ].join('\n');
  }

  /* 本地兜底：采访追问（自传年表空白年龄段） */
  function localInterview(ageBand) {
    const base = {
      childhood: ['小时候家里常在一起做什么？', '印象最深的一件事？', '住在哪里、和谁长大？'],
      school: ['求学阶段最难忘的老师/同学？', '当时的爱好与成绩？'],
      work: ['第一份工作是什么样？', '职业生涯里最关键的选择？'],
      family: ['怎么认识另一半/组建家庭？', '子女或家庭对你的影响？']
    };
    return base[ageBand] || base.childhood;
  }

  async function ask(payload) {
    if (connected) {
      try {
        return await window.Xiaole.ask(Object.assign({ preset: 'write' }, payload));
      } catch (e) {
        connected = false; // 降级到本地
      }
    }
    // 本地兜底路由
    if (payload.kind === 'expand-character') return localExpandCharacter(payload.seed);
    if (payload.kind === 'dialogue') return localDialogue(payload.character, payload.scene);
    if (payload.kind === 'interview') return localInterview(payload.ageBand);
    return '（AI 辅助待接入）可先在本地记录草稿。';
  }

  window.WAI = { init, ask, setContext, isConnected: function () { return connected; } };
})();
