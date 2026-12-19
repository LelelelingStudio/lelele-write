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
      'aiOffline': '本地兜底（待接入小了）', 'aiOnline': '小了已接入',
      'search': '搜索书稿…', 'filterGenre': '全部类型', 'filterStatus': '全部状态',
      'newBookTitle': '书稿名称：', 'newBookGenre': '类型（memoir/narrative/scifi/expository/other）：',
      'snapshotLabel': '快照备注：', 'fragmentText': '灵感碎片：', 'pickChapter': '请先选一章',
      'annotateFirst': '先在正文里选中一段文字再添加批注', 'annotateText': '批注内容：',
      'ageBand': '年龄段（childhood / school / work / family）：',
      'openReadHint': '已打开了了了读：把刚导出的 EPUB 拖入导入区即可',
      'noMatch': '没有匹配的书稿', 'noBook': '还没有书稿，先建一本吧。', 'untitled': '未命名', 'untitledBook': '未命名书稿', 'newChapterTitle': '新章节',
      'chStatus': '状态', 'st-planned': '计划', 'st-drafting': '草稿', 'st-done': '完成',
      'genre-memoir': '自传/经历', 'genre-narrative': '记叙文', 'genre-scifi': '虚构/科幻',
      'genre-expository': '说明文', 'genre-other': '其他',
      'status-writing': '写作中', 'status-drafting': '草稿', 'status-editing': '修改中',
      'status-done': '完结', 'status-archived': '归档',
      'edit': '编辑', 'delete': '删', 'save': '保存', 'cancel': '取消',
      'emptyChar': '暂无人物', 'emptyCodex': '暂无设定', 'emptyTimeline': '暂无年表事件',
      'emptyForeshadow': '暂无伏笔', 'emptyFragment': '暂无灵感碎片', 'emptyImage': '暂无图片', 'emptyNote': '暂无批注',
      'delChar': '删除人物「{n}」？', 'delCodex': '删除设定「{n}」？', 'delTimeline': '删除该事件？',
      'delForeshadow': '删除伏笔？', 'delFragment': '删除碎片？', 'delImage': '删除图片？',
      'pushToChapter': '写入当前章', 'insertToChapter': '插入当前章',
      'labelLocation': '地点', 'labelFeeling': '感受', 'unspecified': '（未指定）',
      'fragmentPushed': '碎片已写入当前章', 'imageInserted': '图片标记已插入',
      'tplInserted': '已插入文体骨架', 'dialogChar': '人物卡', 'dialogCodex': '设定百科',
      'dialogTimeline': '年表 / 锚点', 'dialogForeshadow': '伏笔台账',
      'language': '语言', 'focus': '沉浸写作', 'theme': '切换主题',
      'chapterTitlePh': '章节标题', 'editorPh': '从这里开始写……',
      'undo': '撤销', 'redo': '重做', 'exportPanel': '导出 / 对接',
      'openReadNote': '「在了了了读打开」待 read 侧协议接通，暂先导出 EPUB。',
      'pickChapterEmpty': '选一章开始写，或新建章节。', 'firstBook': '先建一本书稿',
      'snapshotSaved': '快照已保存', 'epubExported': 'EPUB 已导出：{c} 章 / {i} 图',
      'exportFailed': '导出失败：', 'importOk': '导入成功：{c} 章', 'importFailed': '导入失败：',
      'scanNote': '仅做未登记词/别名提醒，不做矛盾推理。',
      'scanResult': '未登记候选：{u} 条；别名对齐：{a} 条', 'scanClean': '暂未发现未登记人名候选',
      'protagonist': '主角', 'selection': '选段',
      'ctxBook': '书稿', 'ctxChapter': '当前章', 'ctxSummary': '正文摘要', 'ctxChars': '人物',
      'pSteady': '性格沉稳', 'identityTbd': '待定', 'appTbd': '（待补充外形特征）',
      'catchTbd': '（待补充）', 'lifeHint': '生平线索：围绕 {n} 的成长环境、关键转折与人物关系展开。',
      'other': '对方', 'ellipsis': '……', 'sceneHint': '你把当时的场景说一下，这里给几句草稿。',
      'replyHint': '（接一句符合人物性格的回应）',
      'interview': {
        childhood: ['小时候家里常在一起做什么？', '印象最深的一件事？', '住在哪里、和谁长大？'],
        school: ['求学阶段最难忘的老师/同学？', '当时的爱好与成绩？'],
        work: ['第一份工作是什么样？', '职业生涯里最关键的选择？'],
        family: ['怎么认识另一半/组建家庭？', '子女或家庭对你的影响？']
      },
      'aiPending': '（AI 辅助待接入）可先在本地记录草稿。',
      'fName': '姓名', 'fAliases': '别名（逗号分隔）', 'fAliasPh': '别名', 'fIdentity': '身份', 'fIdentityPh': '身份 / 职业',
      'fAppearance': '外貌', 'fPersonality': '性格', 'fCatchphrase': '口头禅', 'fBio': '生平简介', 'fBioPh': '人物背景与经历',
      'fType': '类型', 'fContent': '内容', 'fContentPh': '设定说明', 'fStatus': '状态', 'fNote': '备注',
      'cxPlace': '地点', 'cxFaction': '势力', 'cxItem': '物品', 'cxRule': '规则',
      'tlYear': '年份 / 年龄', 'tlYearPh': '如 1998 或 12', 'tlTitle': '事件标题', 'tlPeople': '在场人物（逗号分隔）',
      'tlWeather': '天气', 'tlScene': '场景', 'tlQuote': '对话摘录', 'tlObject': '物件',
      'anchorWeather': '锚点：天气', 'anchorScene': '锚点：场景', 'anchorQuote': '锚点：对话', 'anchorObject': '锚点：物件', 'anchorFeeling': '锚点：情绪/感受',
      'fsTitle': '伏笔标题', 'fsPlanted': '埋设章节', 'fsPayoff': '回收章节', 'fsOpen': '未回收', 'fsPaid': '已回收',
      'outline-narrative': ['开头：交代时间、地点、人物', '经过：事情的起因、发展、转折', '高潮：最关键的场面', '结尾：结果与感受'],
      'outline-expository': ['对象：说明什么事物/事理', '特征：外形、构造、功能、原理', '顺序：空间 / 时间 / 逻辑', '补充：用途、注意事项'],
      'outline-scifi': ['设定：世界规则、背景与冲突', '人物：主角目标与阻力', '展开：事件升级与抉择', '结局：走向与余味'],
      'outline-memoir': ['年表：按年龄段梳理事件', '场景：选关键经历展开', '细节：锚点（天气/对话/物件/感受）', '感悟：这件事带来的影响'],
      'classicParticles': '虚词', 'classicPhrases': '句式', 'classicHonorifics': '敬称',
      'errNoZip': 'JSZip 未加载', 'errImageParse': '图片解析失败', 'errReadFile': '读取文件失败',
      'errBadJson': '文件不是有效的 JSON：', 'errBadBackup': '备份结构不完整，缺少 book/chapters',
      'errNewerBackup': '备份版本更新，当前程序无法读取（请先升级）',
      'backToWrite': '返回写作台', 'closePreview': '关闭预览', 'previewEmpty': '在写作台选择书稿后打开 EPUB 预览。',
      'privacyTitle': '隐私说明', 'privacyLead': '了了了写是本地优先的纯前端工具：',
      'privacyL1': '书稿、人物卡、设定、图片等内容只保存在本机浏览器（IndexedDB），不上传到任何服务器。',
      'privacyL2': '不注册账号、不采集行为数据、不做远程统计。',
      'privacyL3': 'AI 辅助在未接通前走本地规则；接通后仅按写作场景注入当前章节/人物上下文。',
      'privacyNote': '注意：清理浏览器数据、更换设备会删除本机内容，请定期导出 JSON 备份。',
      'nfTitle': '404 - 页面未找到 · 了了了写', 'nfMsg': '页面未找到。',
      'imageAlt': '图片', 'snapshotLabelDefault': '快照',
      'rename': '改名', 'renameBook': '书稿名称：', 'cycleStatus': '点击切换状态',
      'delBook': '删除书稿「{n}」？其章节、人物、设定等会一并移除。',
      'delChapter': '删除章节「{n}」？',
      'saving': '保存中…', 'savedAt': '已自动保存 · {t}', 'savedLocal': '已存本机',
      'exportExplain': 'EPUB/TXT/Markdown 是成品，可发给朋友在阅读器看；JSON 是存档备份，用来在本机恢复书稿。',
      'backupWarn': '内容只存在这台设备浏览器里，换设备或清缓存会删除，请定期导出 JSON 备份。',
      'onboardingSteps': '① 点左上角「+ 新书稿」→ ② 点「+ 章节」→ ③ 正文写在中间大框里，会自动存本机。',
      'titleDesc': '了了了写 — 本地优先的纯前端写作工具：书稿、人物卡、设定、年表，导出 EPUB。',
      'title': '了了了写 · lelele-write'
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
      'aiOffline': 'Local fallback (Xiaole not connected)', 'aiOnline': 'Xiaole connected',
      'search': 'Search books…', 'filterGenre': 'All genres', 'filterStatus': 'All status',
      'newBookTitle': 'Book title:', 'newBookGenre': 'Genre (memoir/narrative/scifi/expository/other):',
      'snapshotLabel': 'Snapshot note:', 'fragmentText': 'Fragment:', 'pickChapter': 'Select a chapter first',
      'annotateFirst': 'Select a passage in the text first', 'annotateText': 'Note:',
      'ageBand': 'Age band (childhood / school / work / family):',
      'openReadHint': 'lelele-read opened: drop the exported EPUB into the import area',
      'noMatch': 'No matching books', 'noBook': 'No books yet. Create one first.', 'untitled': 'Untitled', 'untitledBook': 'Untitled book', 'newChapterTitle': 'New chapter',
      'chStatus': 'Status', 'st-planned': 'Planned', 'st-drafting': 'Drafting', 'st-done': 'Done',
      'genre-memoir': 'Memoir', 'genre-narrative': 'Narrative', 'genre-scifi': 'Fiction / Sci-fi',
      'genre-expository': 'Expository', 'genre-other': 'Other',
      'status-writing': 'Writing', 'status-drafting': 'Drafting', 'status-editing': 'Editing',
      'status-done': 'Completed', 'status-archived': 'Archived',
      'edit': 'Edit', 'delete': 'Del', 'save': 'Save', 'cancel': 'Cancel',
      'emptyChar': 'No characters', 'emptyCodex': 'No codex entries', 'emptyTimeline': 'No timeline events',
      'emptyForeshadow': 'No foreshadows', 'emptyFragment': 'No fragments', 'emptyImage': 'No images', 'emptyNote': 'No notes',
      'delChar': 'Delete character "{n}"?', 'delCodex': 'Delete codex "{n}"?', 'delTimeline': 'Delete this event?',
      'delForeshadow': 'Delete foreshadow?', 'delFragment': 'Delete fragment?', 'delImage': 'Delete image?',
      'pushToChapter': 'Push to chapter', 'insertToChapter': 'Insert to chapter',
      'labelLocation': 'Place', 'labelFeeling': 'Feeling', 'unspecified': '(none)',
      'fragmentPushed': 'Fragment pushed to chapter', 'imageInserted': 'Image marker inserted',
      'tplInserted': 'Template inserted', 'dialogChar': 'Character', 'dialogCodex': 'Codex',
      'dialogTimeline': 'Timeline / anchors', 'dialogForeshadow': 'Foreshadow',
      'language': 'Language', 'focus': 'Focus writing', 'theme': 'Toggle theme',
      'chapterTitlePh': 'Chapter title', 'editorPh': 'Start writing here…',
      'undo': 'Undo', 'redo': 'Redo', 'exportPanel': 'Export / connect',
      'openReadNote': '"Open in lelele-read" waits for the read-side protocol; export EPUB for now.',
      'pickChapterEmpty': 'Pick a chapter to start writing, or create one.', 'firstBook': 'Create a book first',
      'snapshotSaved': 'Snapshot saved', 'epubExported': 'EPUB exported: {c} chapters / {i} images',
      'exportFailed': 'Export failed: ', 'importOk': 'Imported: {c} chapters', 'importFailed': 'Import failed: ',
      'scanNote': 'Only flags unregistered names/aliases; no contradiction reasoning.',
      'scanResult': 'Unregistered: {u}; alias matched: {a}', 'scanClean': 'No unregistered names found',
      'protagonist': 'Protagonist', 'selection': 'selection',
      'ctxBook': 'Book', 'ctxChapter': 'Chapter', 'ctxSummary': 'Summary', 'ctxChars': 'Characters',
      'pSteady': 'calm and steady', 'identityTbd': 'TBD', 'appTbd': '(appearance to be added)',
      'catchTbd': '(to be added)', 'lifeHint': 'Life story: growth environment, key turns and relations for {n}.',
      'other': 'Other', 'ellipsis': '…', 'sceneHint': 'Describe the scene; here are a few draft lines.',
      'replyHint': '(a fitting reply in character)',
      'interview': {
        childhood: ['What did the family often do together?', 'Most memorable event?', 'Where and with whom did you grow up?'],
        school: ['Most memorable teacher/classmate?', 'Hobbies and grades back then?'],
        work: ['What was your first job?', 'Key career choice?'],
        family: ['How did you meet your partner / start a family?', 'How did children or family shape you?']
      },
      'aiPending': '(AI assist not connected yet) Draft locally first.',
      'fName': 'Name', 'fAliases': 'Aliases (comma-separated)', 'fAliasPh': 'Aliases', 'fIdentity': 'Identity', 'fIdentityPh': 'Identity / role',
      'fAppearance': 'Appearance', 'fPersonality': 'Personality', 'fCatchphrase': 'Catchphrase', 'fBio': 'Bio', 'fBioPh': 'Background and experience',
      'fType': 'Type', 'fContent': 'Content', 'fContentPh': 'Codex note', 'fStatus': 'Status', 'fNote': 'Note',
      'cxPlace': 'Place', 'cxFaction': 'Faction', 'cxItem': 'Item', 'cxRule': 'Rule',
      'tlYear': 'Year / age', 'tlYearPh': 'e.g. 1998 or 12', 'tlTitle': 'Event', 'tlPeople': 'People present (comma-separated)',
      'tlWeather': 'Weather', 'tlScene': 'Scene', 'tlQuote': 'Dialogue', 'tlObject': 'Object',
      'anchorWeather': 'Anchor: weather', 'anchorScene': 'Anchor: scene', 'anchorQuote': 'Anchor: dialogue', 'anchorObject': 'Anchor: object', 'anchorFeeling': 'Anchor: feeling',
      'fsTitle': 'Foreshadow title', 'fsPlanted': 'Planted in', 'fsPayoff': 'Paid off in', 'fsOpen': 'Open', 'fsPaid': 'Paid off',
      'outline-narrative': ['Opening: time, place, people', 'Build-up: cause, development, turn', 'Climax: the key scene', 'Ending: outcome and feelings'],
      'outline-expository': ['Subject: what to explain', 'Features: shape, structure, function, principle', 'Order: space / time / logic', 'Extra: use, notes'],
      'outline-scifi': ['Setting: world rules, background, conflict', 'Characters: goal and resistance', 'Rising: escalation and choices', 'Ending: outcome and aftertaste'],
      'outline-memoir': ['Timeline: events by age', 'Scene: key experience to expand', 'Detail: anchors (weather/dialogue/object/feeling)', 'Reflection: what it brought'],
      'classicParticles': 'Particles', 'classicPhrases': 'Patterns', 'classicHonorifics': 'Honorifics',
      'errNoZip': 'JSZip not loaded', 'errImageParse': 'Failed to parse image', 'errReadFile': 'Failed to read file',
      'errBadJson': 'Invalid JSON: ', 'errBadBackup': 'Incomplete backup: missing book/chapters',
      'errNewerBackup': 'Backup is newer than this app; please upgrade.',
      'backToWrite': 'Back to writing desk', 'closePreview': 'Close preview', 'previewEmpty': 'Pick a book in the writing desk to open the EPUB preview.',
      'privacyTitle': 'Privacy', 'privacyLead': 'lelele-write is a local-first frontend tool:',
      'privacyL1': 'Books, characters, codex and images are stored only in this browser (IndexedDB); nothing uploads to any server.',
      'privacyL2': 'No account, no behavioral tracking, no remote analytics.',
      'privacyL3': 'AI assist falls back to local rules when offline; when connected it injects only the current chapter/character context for writing.',
      'privacyNote': 'Clearing browser data or switching devices removes local content. Export a JSON backup regularly.',
      'nfTitle': '404 - Not found · lelele-write', 'nfMsg': 'Page not found.',
      'imageAlt': 'Image', 'snapshotLabelDefault': 'Snapshot',
      'rename': 'Rename', 'renameBook': 'Book title:', 'cycleStatus': 'Click to cycle status',
      'delBook': 'Delete book "{n}"? Its chapters, characters and codex will be removed.',
      'delChapter': 'Delete chapter "{n}"?',
      'saving': 'Saving…', 'savedAt': 'Auto-saved · {t}', 'savedLocal': 'Saved locally',
      'exportExplain': 'EPUB/TXT/Markdown are finished files to share with readers; JSON is a backup to restore this book locally.',
      'backupWarn': 'Content lives only in this browser. Switching devices or clearing data removes it; export a JSON backup regularly.',
      'onboardingSteps': '① Click "+ New book" top-left → ② Click "+ Chapter" → ③ Write in the middle box; it saves locally automatically.',
      'titleDesc': 'lelele-write — local-first frontend writing tool: books, characters, codex, timeline, EPUB export.',
      'title': 'lelele-write'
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
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = t(el.getAttribute('data-i18n-title'));
    });
    document.querySelectorAll('[data-i18n-content]').forEach(function (el) {
      el.setAttribute('content', t(el.getAttribute('data-i18n-content')));
    });
    document.querySelectorAll('[data-i18n-meta-title]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n-meta-title'));
    });
  }

  window.WI18N = { init, t, set, get: function () { return lang; }, refresh: apply };
})();
