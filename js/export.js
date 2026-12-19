/* =========================================================
 * lelele-write / export.js
 * 导出：JSON 备份 / TXT / Markdown / EPUB(JSZip, 纯前端)
 * 图片：入库前已压缩；导出时按整书软上限分批，超限可跳过。
 * ========================================================= */
(function () {
  'use strict';

  const EPUB_MAX_BYTES = 15 * 1024 * 1024; // 整书 EPUB 软上限 ~15MB
  const IMG_MAX_BYTES = 2 * 1024 * 1024;  // 单图上限 ~2MB

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  function stamp() {
    const d = new Date();
    const p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '' + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  /* ---------- JSON 备份 ---------- */
  async function exportJson(bookId) {
    const book = guardBook(await window.WStore.getBook(bookId));
    const chapters = await window.WStore.listChapters(bookId);
    const payload = {
      project: 'lelele-write',
      schemaVersion: window.WDB.SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      book: book,
      chapters: chapters,
      characters: await window.WStore.listCharacters(bookId),
      codex: await window.WStore.listCodex(bookId),
      timeline: await window.WStore.listTimeline(bookId),
      foreshadows: await window.WStore.listForeshadows(bookId),
      fragments: await window.WStore.listFragments(bookId),
      images: await window.WStore.listImages(bookId),
      annotations: [],
      checkins: await window.WStore.listCheckins(bookId)
    };
    // 批注挂章节
    for (const c of chapters) {
      const notes = await window.WStore.listAnnotations(c.id);
      payload.annotations.push(...notes);
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    download(blob, `lelele-write-answers-${stamp()}.json`.replace('answers', slug(book.title)));
  }

  function slug(s) {
    return String(s || 'book').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
  }

  function guardBook(book) {
    if (!book) throw new Error((window.WI18N && window.WI18N.t('errEmptyBook')) || 'Book not found');
    return book;
  }

  /* ---------- TXT ---------- */
  async function exportTxt(bookId) {
    const book = guardBook(await window.WStore.getBook(bookId));
    const chapters = await window.WStore.listChapters(bookId);
    let out = book.title + (book.author ? ' / ' + book.author : '') + '\n\n';
    for (const c of chapters) {
      out += c.title + '\n\n' + (c.content || '') + '\n\n';
    }
    download(new Blob([out], { type: 'text/plain;charset=utf-8' }), slug(book.title) + '.txt');
  }

  /* ---------- Markdown ---------- */
  async function exportMarkdown(bookId) {
    const book = guardBook(await window.WStore.getBook(bookId));
    const chapters = await window.WStore.listChapters(bookId);
    let out = '# ' + book.title + (book.author ? '\n*' + book.author + '*\n' : '\n');
    for (const c of chapters) {
      out += '\n## ' + c.title + '\n\n' + (c.content || '') + '\n';
    }
    download(new Blob([out], { type: 'text/markdown;charset=utf-8' }), slug(book.title) + '.md');
  }

  /* ---------- EPUB ---------- */
  async function buildEpub(bookId, opts) {
    opts = opts || {};
    const JSZip = window.JSZip;
    if (!JSZip) throw new Error(window.WI18N.t('errNoZip'));

    const book = guardBook(await window.WStore.getBook(bookId));
    const chapters = await window.WStore.listChapters(bookId);
    const images = await window.WStore.listImages(bookId);

    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.folder('META-INF').file('container.xml',
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n' +
      '  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n' +
      '</container>');

    const oebps = zip.folder('OEBPS');
    const imgFolder = oebps.folder('images');
    // 每张图片在 OPF manifest 中的条目（延迟生成）
    const imgManifest = [];

    // 图片映射：仅纳入未超限的图
    const imgMap = {};
    let imgBudget = EPUB_MAX_BYTES;
    for (const img of images) {
      if (!img.blob) continue;
      if (img.blob.size > IMG_MAX_BYTES) continue;
      if (img.blob.size > imgBudget) continue;
      const ext = img.mime === 'image/png' ? 'png' : (img.mime === 'image/svg+xml' ? 'svg' : 'jpg');
      const name = 'img-' + img.id + '.' + ext;
      imgFolder.file(name, img.blob);
      imgMap[img.id] = 'images/' + name;
      imgManifest.push('<item id="img' + img.id + '" href="images/' + name +
        '" media-type="' + (img.mime || 'image/jpeg') + '"/>');
      imgBudget -= img.blob.size;
    }

    const css = 'body{font-family:serif;line-height:1.8;padding:1em;}' +
      'img{max-width:100%;height:auto;} h1{font-size:1.4em;}';
    oebps.file('style.css', css);

    // 正文转 HTML：先按行切分，逐行转义，再处理行内标记，最后插图
    function inlineMd(line) {
      let t = esc(line);
      t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      t = t.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function (m, alt, src) {
        const hit = images.find(function (x) { return x.id === src || x.name === src; });
        if (hit && imgMap[hit.id]) return '<img alt="' + esc(alt) + '" src="' + imgMap[hit.id] + '"/>';
        return '';
      });
      t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
      return t;
    }

    // 章节 XHTML
    const chapterFiles = chapters.map(function (c, i) {
      const paragraphs = String(c.content || '').split(/\n{2,}|\n/).map(function (p) {
        const t = p.trim();
        return t ? '<p>' + inlineMd(t) + '</p>' : '';
      }).filter(Boolean).join('\n');
      const lang = book.lang || (window.WI18N && window.WI18N.get()) || 'zh';
      const xhtml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="' + lang + '">\n' +
        '<head><title>' + esc(c.title) + '</title><link rel="stylesheet" href="style.css"/></head>\n' +
        '<body><h1>' + esc(c.title) + '</h1>\n' + paragraphs + '\n</body></html>';
      const fname = 'chapter-' + (i + 1) + '.xhtml';
      oebps.file(fname, xhtml);
      return { id: 'ch' + (i + 1), fname: fname, title: c.title };
    });

    // content.opf
    const nowIso = new Date().toISOString();
    const manifest = chapterFiles.map(function (f) {
      return '<item id="' + f.id + '" href="' + f.fname + '" media-type="application/xhtml+xml"/>';
    }).join('\n');
    const spine = chapterFiles.map(function (f) {
      return '<itemref idref="' + f.id + '"/>';
    }).join('\n');
    const bookLang = book.lang || (window.WI18N && window.WI18N.get()) || 'zh';
    // 目录导航文档（EPUB3 nav）
    const navLinks = chapterFiles.map(function (f, i) {
      return '<li><a href="' + f.fname + '">' + esc(f.title) + '</a></li>';
    }).join('\n');
    oebps.file('nav.xhtml',
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">\n' +
      '<head><title>' + esc(book.title) + '</title></head>\n' +
      '<body><nav epub:type="toc"><ol>\n' + navLinks + '\n</ol></nav></body></html>');

    const opf =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">\n' +
      '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
      '    <dc:identifier id="bookid">urn:lelele-write:' + esc(book.id) + '</dc:identifier>\n' +
      '    <dc:title>' + esc(book.title) + '</dc:title>\n' +
      '    <dc:creator>' + esc(book.author || 'Leleleling Studio') + '</dc:creator>\n' +
      '    <dc:language>' + bookLang + '</dc:language>\n' +
      '    <meta property="dcterms:modified">' + nowIso + '</meta>\n' +
      '  </metadata>\n' +
      '  <manifest>\n' + manifest + '\n' +
      '    <item id="css" href="style.css" media-type="text/css"/>\n' +
      '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n' +
      '    <item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/>\n' +
      imgManifest.join('\n') + '\n' +
      '  </manifest>\n' +
      '  <spine>' + spine + '</spine>\n' +
      '</package>';
    oebps.file('content.opf', opf);

    // 目录
    const navPoints = chapterFiles.map(function (f, i) {
      return '<navPoint id="nav' + i + '" playOrder="' + (i + 1) + '"><navLabel><text>' +
        esc(f.title) + '</text></navLabel><content src="' + f.fname + '"/></navPoint>';
    }).join('\n');
    const toc =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx" version="2005-1">\n' +
      '  <head><meta name="dtb:uid" content="urn:lelele-write:' + esc(book.id) + '"/></head>\n' +
      '  <docTitle><text>' + esc(book.title) + '</text></docTitle>\n' +
      '  <navMap>' + navPoints + '</navMap>\n</ncx>';
    oebps.file('toc.ncx', toc);

    const blob = await zip.generateAsync({
      type: 'blob', mimetype: 'application/epub+zip',
      compression: 'DEFLATE'
    });
    return { blob, name: slug(book.title) + '.epub', chapterCount: chapterFiles.length, imageCount: Object.keys(imgMap).length };
  }

  async function exportEpub(bookId) {
    const res = await buildEpub(bookId);
    download(res.blob, res.name);
    return res;
  }

  window.WExport = { exportJson, exportTxt, exportMarkdown, exportEpub, buildEpub, download, esc, stamp };
})();
