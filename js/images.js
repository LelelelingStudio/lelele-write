/* lelele-write / images.js  图片压缩入库（长边 1600px，JPEG/PNG 保留） */
(function () {
  'use strict';

  const MAX_EDGE = 1600;
  const JPEG_QUALITY = 0.82;

  function compressFile(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) return reject(new Error('不是图片文件'));
      const reader = new FileReader();
      reader.onload = function () {
        const img = new Image();
        img.onload = function () {
          let w = img.width, h = img.height;
          if (Math.max(w, h) > MAX_EDGE) {
            const scale = MAX_EDGE / Math.max(w, h);
            w = Math.round(w * scale); h = Math.round(h * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = file.type === 'image/png';
          canvas.toBlob(function (blob) {
            resolve({ blob: blob, width: w, height: h, mime: isPng ? 'image/png' : 'image/jpeg', name: file.name });
          }, isPng ? 'image/png' : 'image/jpeg', isPng ? undefined : JPEG_QUALITY);
        };
        img.onerror = function () { reject(new Error(window.WI18N.t('errImageParse'))); };
        img.src = reader.result;
      };
      reader.onerror = function () { reject(new Error(window.WI18N.t('errReadFile'))); };
      reader.readAsDataURL(file);
    });
  }

  async function addImage(bookId, file, ownerType, ownerId) {
    const compressed = await compressFile(file);
    return window.WStore.createImage(bookId, {
      blob: compressed.blob, mime: compressed.mime, name: compressed.name,
      width: compressed.width, height: compressed.height,
      ownerType: ownerType || 'chapter', ownerId: ownerId || null
    });
  }

  function objectUrl(img) {
    return img.blob ? URL.createObjectURL(img.blob) : null;
  }

  window.WImages = { addImage, compressFile, objectUrl, MAX_EDGE };
})();
