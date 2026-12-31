'use strict';

/* 拖放本地文件时的公共工具：Electron 44 已移除 File.path，统一用 preload 暴露的
   webUtils.getPathForFile 取绝对路径；必要时回退 text/uri-list / text/plain 的 file:// 地址。 */
window.ShipsFileDrop = (function createFileDrop() {
  function fileUrlToLocalPath(value) {
    const text = String(value || '').trim();
    if (!text.startsWith('file://')) return '';
    try {
      const url = new URL(text);
      if (url.protocol !== 'file:') return '';
      return decodeURIComponent(url.pathname);
    } catch (err) {
      return '';
    }
  }

  function collectPaths(dataTransfer) {
    if (!dataTransfer) return [];
    const paths = [];
    const push = (localPath) => {
      if (localPath && !paths.includes(localPath)) paths.push(localPath);
    };
    const files = Array.from(dataTransfer.files || []);
    if (!files.length && dataTransfer.items) {
      for (const item of Array.from(dataTransfer.items)) {
        if (item.kind !== 'file' || typeof item.getAsFile !== 'function') continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    for (const file of files) {
      push(window.ships && window.ships.getPathForFile ? window.ships.getPathForFile(file) : file.path);
    }
    if (!paths.length && typeof dataTransfer.getData === 'function') {
      let uriList = '';
      try {
        uriList = dataTransfer.getData('text/uri-list');
      } catch (err) {
        uriList = '';
      }
      if (!uriList) {
        try {
          uriList = dataTransfer.getData('text/plain');
        } catch (err) {
          uriList = '';
        }
      }
      for (const line of String(uriList || '').split(/\r?\n/)) {
        const value = line.trim();
        if (value && !value.startsWith('#')) push(fileUrlToLocalPath(value));
      }
    }
    return paths;
  }

  function hasFiles(event) {
    const dataTransfer = event && event.dataTransfer;
    if (!dataTransfer) return false;
    const types = Array.from(dataTransfer.types || []);
    if (types.some((type) => type === 'Files' || type === 'application/x-moz-file')) return true;
    return Boolean(dataTransfer.files && dataTransfer.files.length);
  }

  return { fileUrlToLocalPath, collectPaths, hasFiles };
})();
