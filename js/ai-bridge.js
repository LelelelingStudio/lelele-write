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
  const AI_TIMEOUT_MS = 12000;

  function detect() {
    return !!(window.Xiaole && (typeof window.Xiaole.ask === 'function' || typeof window.Xiaole.askWith === 'function'));
  }

  function init() {
    connected = detect();
    return connected;
  }

  // SDK 晚到 / 掉线后重新探测
  function recheck() {
    connected = detect();
    return connected;
  }

  /* 按 ai 回执：宿主设 window.__XIAOLE_CONTEXT__（≤900 字符）注入当前上下文 */
  function setContext(book, chapter, characters) {
    const T = window.WI18N.t;
    const parts = [];
    if (book) parts.push(T('ctxBook') + '：' + (book.title || ''));
    if (chapter) parts.push(T('ctxChapter') + '：' + (chapter.title || ''));
    if (chapter && chapter.content) parts.push(T('ctxSummary') + '：' + chapter.content.slice(0, 400));
    if (characters && characters.length) {
      parts.push(T('ctxChars') + '：' + characters.map(function (c) { return c.name; }).join('、'));
    }
    let ctx = parts.join('\n');
    if (ctx.length > 900) ctx = ctx.slice(0, 900);
    window.__XIAOLE_CONTEXT__ = ctx;
  }

  /* 本地兜底：人物卡扩写 */
  function localExpandCharacter(seed) {
    const T = window.WI18N.t;
    const name = seed.name || T('untitled');
    const p = seed.personality || T('pSteady');
    const lines = [
      `【${name}】身份：${seed.identity || T('identityTbd')}。`,
      `外貌：${seed.appearance || T('appTbd')}。`,
      `性格：${p}。口头禅：${seed.catchphrase || T('catchTbd')}。`,
      T('lifeHint').replace('{n}', name)
    ];
    return lines.join('\n');
  }

  /* 本地兜底：对话示例 */
  function localDialogue(character, scene) {
    const T = window.WI18N.t;
    const c = character || { name: T('other'), catchphrase: T('ellipsis') };
    return [
      `「${c.name}」：${scene || T('sceneHint')}`,
      `「${c.name}」：${c.catchphrase || T('replyHint')}`
    ].join('\n');
  }

  /* 本地兜底：采访追问（自传年表空白年龄段） */
  function localInterview(ageBand) {
    const base = window.WI18N.t('interviewBank');
    return base[ageBand] || base.childhood;
  }

  function callRemote(payload) {
    const remote = window.Xiaole.ask(Object.assign({ preset: 'write' }, payload));
    const timeout = new Promise(function (_, rej) {
      setTimeout(function () { rej(new Error('ai timeout')); }, AI_TIMEOUT_MS);
    });
    return Promise.race([Promise.resolve(remote), timeout]);
  }

  async function ask(payload) {
    if (connected) {
      try {
        return await callRemote(payload);
      } catch (e) {
        connected = false; // 超时 / 异常：降级到本地
      }
    }
    // 本地兜底路由
    if (payload.kind === 'expand-character') return localExpandCharacter(payload.seed);
    if (payload.kind === 'dialogue') return localDialogue(payload.character, payload.scene);
    if (payload.kind === 'interview') return localInterview(payload.ageBand);
    return window.WI18N.t('aiPending');
  }

  window.WAI = { init, ask, setContext, recheck, isConnected: function () { return connected; } };
})();
