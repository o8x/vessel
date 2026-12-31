'use strict';

/* Lightweight built-in editor window (CodeMirror 5). Opened from the file
   manager for any text file up to 128 MiB (default previews the first 2 MiB;
   larger text files can switch to 10/15 MiB previews or load fully up to 30 MiB);
   reuses the file manager's SFTP session so saving writes straight back to the
   remote file. Binary files open read-only. */

(function bootstrapFileEditor() {
  const i18n = window.ShipsI18n;
  const { Icons, el, escapeHtml } = window.ShipsUI;

  i18n.extend({
    zh: {
      editor: {
        save: '保存',
        saveAs: '另存为',
        openVSCode: '从 VS Code 打开',
        download: '下载到本地',
        downloading: '下载中…',
        downloaded: '已下载到 {path}',
        downloadFailed: '下载失败：{error}',
        openedVSCode: '已用 VS Code 打开 {path}',
        reload: '重新加载',
        undo: '撤销',
        redo: '重做',
        wrapOn: '自动换行',
        wrapOff: '关闭自动换行',
        saving: '保存中…',
        saved: '已保存',
        unsaved: '未保存',
        loading: '加载中…',
        loadingProgress: '加载中 {percent}% · {transferred} / {total}',
        loadFailed: '加载失败：{error}',
        saveFailed: '保存失败：{error}',
        binaryReadOnly: '二进制文件，已按只读文本打开（不会写回原文件）',
        previewReadOnly: '大文件预览模式（只读）',
        previewText: '已加载 {loaded} / 共 {total}',
        previewLoad10: '加载 10MiB',
        previewLoad15: '加载 15MiB',
        previewLoadFull: '完整加载',
        previewOpenVscode: '在 VS Code 中打开',
        previewOpeningVscode: '正在用 VS Code 打开…',
        reloadConfirm: '文件已修改，确定放弃修改并重新加载？',
        saveAsTitle: '另存为（远端路径）',
        saveAsPlaceholder: '远端绝对路径，如 /home/user/file.txt',
        cancel: '取消',
        confirm: '确定',
        badPath: '请输入以 / 开头的远端绝对路径',
        plainText: '纯文本',
        position: '第 {line} 行，第 {col} 列',
        syntax: '语法',
        eol: '换行',
        size: '大小',
        findLabel: '查找内容',
        replaceLabel: '替换为',
        findPrev: '上一个',
        findNext: '下一个',
        findClose: '关闭',
        caseSensitive: '区分大小写',
        regex: '正则表达式',
        hexSearch: 'HEX 模式搜索（如 4D 48）',
        hexSearchInvalid: 'HEX 格式无效',
        replaceOne: '替换',
        replaceAll: '全部替换',
        regexInvalid: '正则无效',
        findNone: '无结果',
        cut: '剪切',
        copy: '复制',
        paste: '粘贴',
        selectAll: '全选',
        findAction: '查找',
        copyAsHex: '复制为 HEX',
        copied: '已复制到剪贴板',
        copiedHex: '已复制为 HEX',
        copyFailed: '复制失败',
        replacedAll: '已替换 {count} 处',
        openLocal: '打开本地文件',
        openLocalFailed: '打开失败：{error}',
        openLocalTooLarge: '文件超过 128 MB，请在 VS Code 中打开',
        openLocalConfirm: '当前文件有未保存修改，确定放弃并打开其他文件？',
        dropOpenHint: '松开以打开文件',
        preview: 'Markdown 预览',
        previewOn: '关闭预览',
        previewOff: '显示 Markdown 预览',
        previewOnlyMarkdown: '仅 Markdown 文件支持预览（保存为 .md 后可用）',
        previewEmpty: '（没有内容）',
        hexViewOn: '切换到 Hex 视图',
        hexViewOff: '切换到文本视图',
        hexLoading: '正在读取字节…',
        hexConverting: '正在转换字节…',
        hexConvertingProgress: '正在转换 {percent}%',
        hexLoadFailed: '读取字节失败：{error}',
        hexEmpty: '（空文件）',
        hexLabel: 'Hex',
        hexOffset: '0x{offset}',
        hexOffsetSelected: '0x{offset}（已选 {count} 字节）',
        linesOff: '隐藏行号',
        linesOn: '显示行号',
        more: '更多命令',
        goToLine: '转到行…',
        goToLineTitle: '转到行',
        goToLinePlaceholder: '行号（1 – {max}）',
        goToLineBad: '行号无效',
        duplicateLine: '复制当前行',
        deleteLine: '删除当前行',
        moveLineUp: '上移当前行',
        moveLineDown: '下移当前行',
        toggleComment: '切换注释',
        trimTrailing: '去除行尾空白',
        trimTrailingDone: '已去除行尾空白',
        indent2: '缩进 2 个空格',
        indent4: '缩进 4 个空格',
        fontBigger: '放大字号',
        fontSmaller: '缩小字号',
        fontReset: '重置字号',
        resetDefaults: '重置为默认配置',
        copyImage: '导出图片',
        copiedImage: '已复制为图片',
        copyImageFailed: '复制图片失败：{error}',
        copyImageEmpty: '没有可复制的内容',
        imageExport: '导出 Markdown 图片',
        imageWidth: '宽度',
        imageDpi: 'DPI',
        imagePadding: '留白',
        imageHint: '宽度为 CSS 布局宽度；DPI 150 时最终像素宽 = 宽度 × 150 / 96。',
        imageRendering: '渲染中…',
        imageRenderFailed: '渲染失败：{error}',
        imageReady: '{width} × {height} px',
        imageDownload: '下载',
        imageDownloading: '下载中…',
        imageDownloaded: '已保存到 {path}',
        imageDownloadFailed: '保存失败：{error}',
        imageCopy: '复制',
        imageCopied: '已复制到剪贴板',
        imageCopyFailed: '复制失败：{error}',
        imageClose: '关闭',
        recoveryTitle: '发现未保存的恢复副本',
        recoveryHint: '上次退出时该文件有未保存的修改。可按时间选择一个版本恢复到编辑器中（本地最多保留最近 5 份）。',
        recoveryRestore: '恢复所选版本',
        recoveryDiscard: '忽略并删除',
        recoveryItem: '{time} · {size}',
        recoveryRestored: '已恢复 {time} 的副本，保存前仍是未保存状态',
        recoveryCleared: '已删除恢复副本',
        menuSeparator: '—',
      },
    },
    en: {
      editor: {
        save: 'Save',
        saveAs: 'Save as',
        openVSCode: 'Open from VS Code',
        download: 'Download to local',
        downloading: 'Downloading…',
        downloaded: 'Saved to {path}',
        downloadFailed: 'Download failed: {error}',
        openedVSCode: 'Opened in VS Code: {path}',
        reload: 'Reload',
        undo: 'Undo',
        redo: 'Redo',
        wrapOn: 'Word wrap',
        wrapOff: 'No wrap',
        saving: 'Saving…',
        saved: 'Saved',
        unsaved: 'Unsaved',
        loading: 'Loading…',
        loadingProgress: 'Loading {percent}% · {transferred} / {total}',
        loadFailed: 'Load failed: {error}',
        saveFailed: 'Save failed: {error}',
        binaryReadOnly: 'Binary file opened read-only (changes are not written back)',
        previewReadOnly: 'Large-file preview (read-only)',
        previewText: 'Previewing {loaded} of {total}',
        previewLoad10: 'Load 10MiB',
        previewLoad15: 'Load 15MiB',
        previewLoadFull: 'Load full file',
        previewOpenVscode: 'Open in VS Code',
        previewOpeningVscode: 'Opening in VS Code…',
        reloadConfirm: 'Discard changes and reload this file?',
        saveAsTitle: 'Save as (remote path)',
        saveAsPlaceholder: 'Absolute remote path, e.g. /home/user/file.txt',
        cancel: 'Cancel',
        confirm: 'OK',
        badPath: 'Enter an absolute remote path starting with /',
        plainText: 'Plain text',
        position: 'Ln {line}, Col {col}',
        syntax: 'Syntax',
        eol: 'EOL',
        size: 'Size',
        findLabel: 'Find what',
        replaceLabel: 'Replace with',
        findPrev: 'Previous',
        findNext: 'Next',
        findClose: 'Close',
        caseSensitive: 'Match case',
        regex: 'Regular expression',
        hexSearch: 'HEX pattern search (e.g. 4D 48)',
        hexSearchInvalid: 'Invalid hex',
        replaceOne: 'Replace',
        replaceAll: 'Replace all',
        regexInvalid: 'Invalid regex',
        findNone: 'No results',
        cut: 'Cut',
        copy: 'Copy',
        paste: 'Paste',
        selectAll: 'Select all',
        findAction: 'Find',
        copyAsHex: 'Copy as HEX',
        copied: 'Copied to clipboard',
        copiedHex: 'Copied as HEX',
        copyFailed: 'Copy failed',
        replacedAll: 'Replaced {count} occurrence(s)',
        openLocal: 'Open local file',
        openLocalFailed: 'Open failed: {error}',
        openLocalTooLarge: 'File is larger than 128 MB; open it in VS Code',
        openLocalConfirm: 'This file has unsaved changes. Discard them and open another file?',
        dropOpenHint: 'Drop to open file',
        preview: 'Markdown preview',
        previewOn: 'Hide preview',
        previewOff: 'Show Markdown preview',
        previewOnlyMarkdown: 'Preview is available for Markdown files only (save as .md to enable)',
        previewEmpty: '(empty)',
        hexViewOn: 'Switch to hex view',
        hexViewOff: 'Switch to text view',
        hexLoading: 'Reading bytes…',
        hexConverting: 'Preparing bytes…',
        hexConvertingProgress: 'Preparing {percent}%',
        hexLoadFailed: 'Failed to read bytes: {error}',
        hexEmpty: '(empty file)',
        hexLabel: 'Hex',
        hexOffset: '0x{offset}',
        hexOffsetSelected: '0x{offset} ({count} bytes selected)',
        linesOff: 'Hide line numbers',
        linesOn: 'Show line numbers',
        more: 'More commands',
        goToLine: 'Go to line…',
        goToLineTitle: 'Go to line',
        goToLinePlaceholder: 'Line number (1 – {max})',
        goToLineBad: 'Invalid line number',
        duplicateLine: 'Duplicate line',
        deleteLine: 'Delete line',
        moveLineUp: 'Move line up',
        moveLineDown: 'Move line down',
        toggleComment: 'Toggle comment',
        trimTrailing: 'Trim trailing whitespace',
        trimTrailingDone: 'Trailing whitespace trimmed',
        indent2: 'Indent: 2 spaces',
        indent4: 'Indent: 4 spaces',
        fontBigger: 'Increase font size',
        fontSmaller: 'Decrease font size',
        fontReset: 'Reset font size',
        resetDefaults: 'Reset to defaults',
        copyImage: 'Export image',
        copiedImage: 'Copied as image',
        copyImageFailed: 'Copy image failed: {error}',
        copyImageEmpty: 'Nothing to copy',
        imageExport: 'Export Markdown image',
        imageWidth: 'Width',
        imageDpi: 'DPI',
        imagePadding: 'Padding',
        imageHint: 'Width is the CSS layout width; at 150 DPI the output pixel width = width × 150 / 96.',
        imageRendering: 'Rendering…',
        imageRenderFailed: 'Render failed: {error}',
        imageReady: '{width} × {height} px',
        imageDownload: 'Download',
        imageDownloading: 'Downloading…',
        imageDownloaded: 'Saved to {path}',
        imageDownloadFailed: 'Save failed: {error}',
        imageCopy: 'Copy',
        imageCopied: 'Copied to clipboard',
        imageCopyFailed: 'Copy failed: {error}',
        imageClose: 'Close',
        recoveryTitle: 'Unsaved recovery found',
        recoveryHint: 'This file had unsaved changes when the editor last closed. Pick a version by time to restore it (the last 5 local copies are kept).',
        recoveryRestore: 'Restore selected',
        recoveryDiscard: 'Ignore and delete',
        recoveryItem: '{time} · {size}',
        recoveryRestored: 'Restored the {time} copy; it is still unsaved',
        recoveryCleared: 'Recovery copies deleted',
        menuSeparator: '—',
      },
    },
  });

  const MODE_BY_EXT = {
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'javascript', json: 'javascript', jsonc: 'javascript',
    jsx: 'jsx', tsx: 'jsx',
    html: 'htmlmixed', htm: 'htmlmixed', vue: 'htmlmixed', svelte: 'htmlmixed',
    xml: 'xml', svg: 'xml', xsd: 'xml', plist: 'xml',
    css: 'css', scss: 'css', less: 'css', sass: 'sass',
    md: 'markdown', markdown: 'markdown', mdx: 'markdown',
    py: 'python', pyw: 'python',
    sh: 'shell', bash: 'shell', zsh: 'shell', fish: 'shell', ksh: 'shell',
    yml: 'yaml', yaml: 'yaml', toml: 'toml',
    ini: 'properties', conf: 'properties', cfg: 'properties', env: 'properties', properties: 'properties',
    sql: 'sql', go: 'go', rs: 'rust', rb: 'ruby', pl: 'perl', lua: 'lua', php: 'php',
    c: 'clike', h: 'clike', cc: 'clike', cpp: 'clike', cxx: 'clike', hpp: 'clike', hh: 'clike',
    java: 'clike', cs: 'clike', kt: 'clike', kts: 'clike', scala: 'clike',
    swift: 'swift', dart: 'dart', clj: 'clojure', cljs: 'clojure', cljc: 'clojure',
    dockerfile: 'dockerfile',
  };

  const MODE_FILES = {
    javascript: ['mode/javascript/javascript.js'],
    jsx: ['mode/javascript/javascript.js', 'mode/jsx/jsx.js'],
    xml: ['mode/xml/xml.js'],
    css: ['mode/css/css.js'],
    sass: ['mode/css/css.js', 'mode/sass/sass.js'],
    htmlmixed: ['mode/xml/xml.js', 'mode/javascript/javascript.js', 'mode/css/css.js', 'mode/htmlmixed/htmlmixed.js'],
    markdown: ['mode/markdown/markdown.js'],
    python: ['mode/python/python.js'],
    shell: ['mode/shell/shell.js'],
    yaml: ['mode/yaml/yaml.js'],
    toml: ['mode/toml/toml.js'],
    properties: ['mode/properties/properties.js'],
    sql: ['mode/sql/sql.js'],
    go: ['mode/go/go.js'],
    rust: ['mode/rust/rust.js'],
    ruby: ['mode/ruby/ruby.js'],
    perl: ['mode/perl/perl.js'],
    lua: ['mode/lua/lua.js'],
    php: ['mode/xml/xml.js', 'mode/clike/clike.js', 'mode/php/php.js'],
    clike: ['mode/clike/clike.js'],
    swift: ['mode/swift/swift.js'],
    dart: ['mode/dart/dart.js'],
    clojure: ['mode/clojure/clojure.js'],
    dockerfile: ['mode/dockerfile/dockerfile.js'],
  };

  const MODE_LABEL = {
    javascript: 'JavaScript',
    jsx: 'JSX',
    xml: 'XML',
    css: 'CSS',
    sass: 'Sass',
    htmlmixed: 'HTML',
    markdown: 'Markdown',
    python: 'Python',
    shell: 'Shell',
    yaml: 'YAML',
    toml: 'TOML',
    properties: 'Properties',
    sql: 'SQL',
    go: 'Go',
    rust: 'Rust',
    ruby: 'Ruby',
    perl: 'Perl',
    lua: 'Lua',
    php: 'PHP',
    clike: 'C/C++',
    swift: 'Swift',
    dart: 'Dart',
    clojure: 'Clojure',
    dockerfile: 'Dockerfile',
  };

  const EXT_LABEL = { ts: 'TypeScript', tsx: 'TSX', kt: 'Kotlin', kts: 'Kotlin', cs: 'C#' };

  const dom = {
    title: document.getElementById('editor-window-title'),
    titleFontSize: document.getElementById('editor-font-size-hint'),
    host: document.getElementById('editor-host'),
    open: document.getElementById('ed-open'),
    save: document.getElementById('ed-save'),
    saveAs: document.getElementById('ed-save-as'),
    openVSCode: document.getElementById('ed-open-vscode'),
    download: document.getElementById('ed-download'),
    reload: document.getElementById('ed-reload'),
    undo: document.getElementById('ed-undo'),
    redo: document.getElementById('ed-redo'),
    wrap: document.getElementById('ed-wrap'),
    preview: document.getElementById('ed-preview'),
    hexButton: document.getElementById('ed-hex'),
    hex: document.getElementById('editor-hex'),
    lines: document.getElementById('ed-lines'),
    more: document.getElementById('ed-more'),
    preview10: document.getElementById('ed-preview-10m'),
    preview15: document.getElementById('ed-preview-15m'),
    previewFull: document.getElementById('ed-preview-full'),
    fontSmaller: document.getElementById('ed-font-smaller'),
    fontBigger: document.getElementById('ed-font-bigger'),
    copyImage: document.getElementById('ed-copy-image'),
    recovery: document.getElementById('ed-recovery'),
    recoveryTitle: document.getElementById('ed-recovery-title'),
    recoveryHint: document.getElementById('ed-recovery-hint'),
    recoveryList: document.getElementById('ed-recovery-list'),
    recoveryDiscard: document.getElementById('ed-recovery-discard'),
    recoveryRestore: document.getElementById('ed-recovery-restore'),
    imageModal: document.getElementById('ed-image-modal'),
    imageTitle: document.getElementById('ed-image-title'),
    imagePreview: document.getElementById('ed-image-preview'),
    imageNote: document.getElementById('ed-image-note'),
    imageWidthLabel: document.getElementById('ed-image-width-label'),
    imageWidth: document.getElementById('ed-image-width'),
    imageDpiLabel: document.getElementById('ed-image-dpi-label'),
    imageDpi: document.getElementById('ed-image-dpi'),
    imagePaddingLabel: document.getElementById('ed-image-padding-label'),
    imagePadding: document.getElementById('ed-image-padding'),
    imageHint: document.getElementById('ed-image-hint'),
    imageClose: document.getElementById('ed-image-close'),
    imageDownload: document.getElementById('ed-image-download'),
    imageCopy: document.getElementById('ed-image-copy'),
    menu: document.getElementById('ed-menu'),
    progress: document.getElementById('ed-progress'),
    progressFill: document.getElementById('ed-progress-fill'),
    progressText: document.getElementById('ed-progress-text'),
    split: document.getElementById('editor-split'),
    previewPane: document.getElementById('ed-preview-pane'),
    ref: document.getElementById('ed-ref'),
    mode: document.getElementById('ed-mode'),
    eol: document.getElementById('ed-eol'),
    pos: document.getElementById('ed-pos'),
    size: document.getElementById('ed-size'),
    state: document.getElementById('ed-state'),
    modal: document.getElementById('ed-modal'),
    modalTitle: document.getElementById('ed-modal-title'),
    modalInput: document.getElementById('ed-modal-input'),
    modalCancel: document.getElementById('ed-modal-cancel'),
    modalConfirm: document.getElementById('ed-modal-confirm'),
    find: document.getElementById('editor-find'),
    findInput: document.getElementById('ed-find-input'),
    findCount: document.getElementById('ed-find-count'),
    findPrev: document.getElementById('ed-find-prev'),
    findNext: document.getElementById('ed-find-next'),
    findCase: document.getElementById('ed-find-case'),
    findRegex: document.getElementById('ed-find-regex'),
    findHex: document.getElementById('ed-find-hex'),
    findClose: document.getElementById('ed-find-close'),
    replaceInput: document.getElementById('ed-replace-input'),
    replaceOne: document.getElementById('ed-replace-one'),
    replaceAll: document.getElementById('ed-replace-all'),
  };

  const state = {
    path: '',
    name: '',
    reference: '',
    original: '',
    separator: '\n',
    separatorLabel: 'LF',
    mode: '',
    modeLabel: '',
    dirty: false,
    saving: false,
    downloading: false,
    readOnly: false,
    binary: false,
    // 本地文件（终端内联命令 \v edit 创建）：读写走本地 fs，另存为拉起系统保存面板。
    local: false,
    // 大文件预览：默认只加载前 2MiB（truncated=true 时只读，进度条上的文字按钮可切换 10 / 15MiB 或完整加载）。
    truncated: false,
    previewLimit: 0,
    loadedBytes: 0,
    totalBytes: 0,
    previewBusy: false,
    // 加载更多 / 重新加载期间清空内容区时，屏蔽 CodeMirror change 事件（避免误标脏）。
    loadingIntoExisting: false,
    // 用户配置（持久化到 <数据目录>/editor-settings.json）：自动换行（默认开）/
    // 显示行号（默认开）/ 缩进空格数 / 文本字号（10–28px，默认 13）/
    // Hex 视图独立字号（10–28px，默认 / 基准 15，不与文本编辑器同步）。
    wrap: true,
    lineNumbers: true,
    tabSize: 2,
    fontSize: 13,
    hexFontSize: 15,
    // 调整字号后在标题上临时显示的字号（如 "15px"），约 900ms 后自动消失。
    fontSizeHint: '',
    fontSizeHintTimer: null,
    previewOn: false,
    previewTimer: null,
    statusText: '',
    statusKind: '',
    // 文件读取进度（打开 / 重新加载 / 切换 Hex 视图时显示进度条）。
    progress: { active: false, transferred: 0, total: 0, percent: 0, labelKey: 'loading' },
    cm: null,
    sizeBytes: 0,
    sizeTimer: null,
    // 本地恢复副本：有未保存修改时定时保存，关闭 / 重新打开时可按时间恢复。
    backupTimer: null,
    lastBackupContent: '',
    dirtySent: false,
    recovery: { items: [], selected: -1 },
    // Markdown 图片导出：预览参数与最近一次渲染结果。
    imageExport: { width: 600, dpi: 150, padding: 32, dataUrl: '', widthPx: 0, heightPx: 0, timer: null, rendering: false },
    // 查找 / 替换（Command + F）
    find: {
      visible: false,
      query: '',
      replace: '',
      caseSensitive: false,
      regex: false,
      hexMode: false,
      pattern: '',
      invalid: false,
      invalidKind: '',
      matches: [],
      index: -1,
      markers: [],
      activeMarker: null,
      timer: null,
    },
    // Hex 视图（只读字节视图，虚拟滚动渲染）：二进制文件读取原始字节，文本文件取当前内容 UTF-8 字节。
    hex: {
      on: false,
      loading: false,
      loadToken: 0,
      forceRender: false,
      bytes: null,
      rawBytes: null,
      contentEl: null,
      rowHeight: 0,
      rows: 0,
      renderedStart: -1,
      renderedEnd: -1,
      visibleCells: [],
      selection: { anchor: -1, focus: -1, selecting: false },
      savedScrollTop: 0,
      renderRaf: 0,
      resizeObserver: null,
      dragMoveHandler: null,
      dragUpHandler: null,
    },
  };

  const loadedScripts = new Set();
  const HEX_BYTES_PER_ROW = (window.ShipsConstants && window.ShipsConstants.HEX_VIEW_BYTES_PER_ROW) || 16;
  const HEX_GROUP_SIZE = (window.ShipsConstants && window.ShipsConstants.HEX_VIEW_GROUP_SIZE) || 8;
  const HEX_OVERSCAN_ROWS = 4;
  const HEX_DECODE_CHUNK_CHARS = (window.ShipsConstants && window.ShipsConstants.HEX_DECODE_CHUNK_CHARS) || 1024 * 1024;
  const HEX_TEXT_ENCODE_CHUNK_CHARS =
    (window.ShipsConstants && window.ShipsConstants.HEX_TEXT_ENCODE_CHUNK_CHARS) || 512 * 1024;
  const HEX_TEXT_DECODER = typeof TextDecoder === 'function' ? new TextDecoder('utf-8') : null;
  const HEX_TEXT_ENCODER = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function extOf(name) {
    const value = String(name || '').toLowerCase();
    const dot = value.lastIndexOf('.');
    return dot > 0 && dot < value.length - 1 ? value.slice(dot + 1) : '';
  }

  function modeForName(name) {
    const ext = extOf(name);
    return MODE_BY_EXT[ext] || '';
  }

  function labelForMode(mode, name) {
    const ext = extOf(name);
    if (EXT_LABEL[ext]) return EXT_LABEL[ext];
    return MODE_LABEL[mode] || i18n.t('editor.plainText');
  }

  function loadScript(src) {
    if (loadedScripts.has(src)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `../../node_modules/codemirror/${src}`;
      script.onload = () => {
        loadedScripts.add(src);
        resolve();
      };
      script.onerror = () => reject(new Error(src));
      document.head.appendChild(script);
    });
  }

  async function ensureMode(mode) {
    const files = MODE_FILES[mode] || [];
    for (const file of files) await loadScript(file);
  }

  function detectSeparator(text) {
    if (text.includes('\r\n')) return { separator: '\r\n', label: 'CRLF' };
    if (text.includes('\r')) return { separator: '\r', label: 'CR' };
    return { separator: '\n', label: 'LF' };
  }

  function normalize(text) {
    return String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / 1024 / 1024).toFixed(2)} MB`;
  }

  function formatMiB(bytes) {
    return `${((Number(bytes) || 0) / 1024 / 1024).toFixed(2)} MiB`;
  }

  function readOnlyNotice() {
    if (state.binary) return i18n.t('editor.binaryReadOnly');
    if (state.truncated) return i18n.t('editor.previewReadOnly');
    return '';
  }

  function previewSummaryText() {
    const total = Number(state.totalBytes) || 0;
    const loadedLimit = Number(state.previewLimit) || Number(state.loadedBytes) || 0;
    const loaded = Math.min(total, loadedLimit || state.loadedBytes || 0);
    return i18n.t('editor.previewText', {
      loaded: formatMiB(loaded),
      total: formatMiB(total),
    });
  }

  /* 大文件加载更多按钮（文字按钮，直接放在进度条右侧）：按文件大小提供
     10MiB / 15MiB / 完整加载（> 30MiB 时完整加载改为“在 VS Code 中打开”）。 */
  function updatePreviewBar() {
    const truncated = Boolean(state.truncated);
    const busy = state.previewBusy || state.downloading || state.progress.active;
    const total = Number(state.totalBytes) || 0;
    const loadedLimit = Number(state.previewLimit) || Number(state.loadedBytes) || 0;
    const show10 = truncated && total >= PREVIEW_10M_BYTES && loadedLimit < PREVIEW_10M_BYTES;
    const show15 = truncated && total >= PREVIEW_15M_BYTES && loadedLimit < PREVIEW_15M_BYTES;
    if (dom.preview10) {
      dom.preview10.hidden = !show10;
      dom.preview10.textContent = i18n.t('editor.previewLoad10');
      dom.preview10.disabled = busy;
    }
    if (dom.preview15) {
      dom.preview15.hidden = !show15;
      dom.preview15.textContent = i18n.t('editor.previewLoad15');
      dom.preview15.disabled = busy;
    }
    if (dom.previewFull) {
      const openInVscode = total > FULL_LOAD_MAX_BYTES;
      dom.previewFull.hidden = !truncated;
      dom.previewFull.textContent = i18n.t(
        openInVscode ? 'editor.previewOpenVscode' : 'editor.previewLoadFull'
      );
      dom.previewFull.disabled = busy;
    }
    syncProgressBar();
  }

  /* 进度条可见性：读取进行中显示实时进度；结束后若仍是大文件前缀预览（需要加载更多）
     则保持显示并切为预览摘要文案，否则隐藏。 */
  function syncProgressBar() {
    if (!dom.progress) return;
    const visible = Boolean(state.progress.active || state.truncated);
    dom.progress.hidden = !visible;
    if (!visible) {
      dom.progress.classList.remove('is-indeterminate');
      if (dom.progressFill) dom.progressFill.style.width = '';
      if (dom.progressText) dom.progressText.textContent = '';
      return;
    }
    if (state.progress.active) return;
    dom.progress.classList.remove('is-indeterminate');
    if (dom.progressFill) dom.progressFill.style.width = '';
    if (dom.progressText) dom.progressText.textContent = previewSummaryText();
  }

  /* ------------------------------ 远端文件读取进度 ------------------------------
     打开 / 重新加载远端文件时，主进程按块回传已读字节数，这里渲染成实时进度条
     （工具栏下方的细条 + 右侧百分比 / 已读字节）。本地文件读取是同步的，不显示。 */
  function showProgress(labelKey) {
    state.progress.active = true;
    state.progress.transferred = 0;
    state.progress.total = 0;
    state.progress.percent = 0;
    state.progress.labelKey = labelKey || 'loading';
    if (!dom.progress) return;
    dom.progress.hidden = false;
    // 还没拿到文件大小：先用不确定进度（滑动的条）表示「正在读」。
    dom.progress.classList.add('is-indeterminate');
    // 清掉行内宽度，交回样式表控制（不确定态由 .is-indeterminate 决定条宽）。
    if (dom.progressFill) dom.progressFill.style.width = '';
    if (dom.progressText) dom.progressText.textContent = i18n.t(`editor.${state.progress.labelKey}`);
    updatePreviewBar();
  }

  function updateProgress(payload) {
    if (!state.progress.active) return;
    if (payload && typeof payload.labelKey === 'string' && payload.labelKey) {
      state.progress.labelKey = payload.labelKey;
    }
    const transferred = Math.max(0, Number(payload && payload.transferred) || 0);
    const total = Math.max(0, Number(payload && payload.total) || 0);
    state.progress.transferred = transferred;
    state.progress.total = total;
    const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
    state.progress.percent = percent;
    if (!dom.progress) return;
    if (total > 0) {
      dom.progress.classList.remove('is-indeterminate');
      if (dom.progressFill) dom.progressFill.style.width = `${percent}%`;
    } else {
      dom.progress.classList.add('is-indeterminate');
      if (dom.progressFill) dom.progressFill.style.width = '';
    }
    if (dom.progressText) {
      const labelKey = state.progress.labelKey || 'loading';
      if (total > 0) {
        dom.progressText.textContent =
          labelKey === 'hexConverting'
            ? i18n.t('editor.hexConvertingProgress', { percent })
            : i18n.t('editor.loadingProgress', {
              percent,
              transferred: formatBytes(transferred),
              total: formatBytes(total),
            });
      } else {
        dom.progressText.textContent = i18n.t(`editor.${labelKey}`);
      }
    }
  }

  function hideProgress() {
    state.progress.active = false;
    state.progress.transferred = 0;
    state.progress.total = 0;
    state.progress.percent = 0;
    state.progress.labelKey = 'loading';
    if (dom.progress) {
      dom.progress.classList.remove('is-indeterminate');
      if (dom.progressFill) dom.progressFill.style.width = '';
    }
    // 仍处于大文件前缀预览时由 updatePreviewBar / syncProgressBar 保持进度条可见。
    updatePreviewBar();
  }

  /* ------------------------------ Markdown 预览 ------------------------------
     只渲染受支持的语法：文件里的原始 HTML 一律转义（不执行标签，避免从远端打开的
     md 注入脚本）；链接 / 图片只保留 http(s)、mailto 与相对路径，其余丢弃。 */
  const SAFE_HREF = /^(https?:|mailto:)/i;

  function safeHref(href) {
    const value = String(href == null ? '' : href).trim();
    if (!value) return '';
    if (SAFE_HREF.test(value)) return value;
    if (/^[#/.]/.test(value)) return value;
    return '';
  }

  function safeImageSrc(src) {
    const value = String(src == null ? '' : src).trim();
    if (/^https?:/i.test(value)) return value;
    if (/^data:image\//i.test(value)) return value;
    // 相对路径（如 ![](images/a.png)）一并保留，渲染后按当前文件目录解析。
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return '';
    return value;
  }

  /* 把预览里的相对图片路径解析成可加载的 file:// 地址（仅本地文件可解析）。
     远端文件没有可访问的本地目录，相对图片保持原样（可能显示为破图）。 */
  function resolvePreviewImage(img) {
    const raw = String(img.getAttribute('src') || '');
    if (!raw) return;
    if (/^(https?:|data:|file:)/i.test(raw)) return;
    if (!state.local || !state.path) return;
    const slash = state.path.lastIndexOf('/');
    if (slash < 0) return;
    const dir = state.path.slice(0, slash + 1);
    try {
      img.src = new URL(raw, `file://${encodeURI(dir)}`).href;
    } catch (err) {
      /* 非法路径保持原样 */
    }
  }

  function fixPreviewImages(pane) {
    if (!pane) return;
    for (const img of pane.querySelectorAll('img')) resolvePreviewImage(img);
  }

  let markdownReady = false;
  function setupMarkdown() {
    const marked = window.marked;
    if (!marked || typeof marked.use !== 'function') return;
    marked.use({
      gfm: true,
      breaks: false,
      renderer: {
        // 原始 HTML（块级 / 行内）一律按文本显示
        html(token) {
          return escapeHtml(token && token.text != null ? token.text : '');
        },
        link(token) {
          const href = safeHref(token.href);
          const text = token.text != null ? token.text : escapeHtml(token.href || '');
          if (!href) return text;
          return `<a href="${escapeHtml(href)}" rel="noreferrer">${text}</a>`;
        },
        image(token) {
          const src = safeImageSrc(token.href);
          const alt = escapeHtml(token.text || '');
          if (!src) return alt;
          return `<img src="${escapeHtml(src)}" alt="${alt}" />`;
        },
      },
    });
    markdownReady = true;
  }

  function isMarkdownFile() {
    return state.mode === 'markdown';
  }

  function markdownHtml(source) {
    if (!markdownReady) setupMarkdown();
    const marked = window.marked;
    if (!marked || typeof marked.parse !== 'function') {
      return `<pre>${escapeHtml(source)}</pre>`;
    }
    try {
      return marked.parse(String(source || ''));
    } catch (err) {
      return `<pre>${escapeHtml(source)}</pre>`;
    }
  }

  function renderPreview() {
    if (!state.previewOn || !state.cm || !dom.previewPane) return;
    const source = state.cm.getValue('\n');
    const pane = dom.previewPane;
    if (!source.trim()) {
      pane.innerHTML = `<div class="editor-preview-empty">${escapeHtml(i18n.t('editor.previewEmpty'))}</div>`;
      return;
    }
    pane.innerHTML = markdownHtml(source);
    fixPreviewImages(pane);
  }

  function schedulePreview() {
    if (!state.previewOn) return;
    if (state.previewTimer) clearTimeout(state.previewTimer);
    state.previewTimer = setTimeout(() => {
      state.previewTimer = null;
      renderPreview();
    }, 300);
  }

  function setPreview(on) {
    const next = Boolean(on) && isMarkdownFile();
    state.previewOn = next;
    if (dom.previewPane) dom.previewPane.hidden = !next;
    if (dom.split) dom.split.classList.toggle('preview-on', next);
    if (next) renderPreview();
    updateToggleTips();
    requestAnimationFrame(() => {
      if (state.cm) state.cm.refresh();
    });
  }

  /* ------------------------------ Markdown 图片导出 ------------------------------
     点击工具栏按钮先打开预览弹窗，可调宽度 / DPI / 留白；预览由主进程离屏渲染，
     复制写入剪贴板，下载保存到设置里的文件下载目录。 */
  function closeImageExport() {
    if (!dom.imageModal) return;
    if (state.imageExport.timer) {
      clearTimeout(state.imageExport.timer);
      state.imageExport.timer = null;
    }
    dom.imageModal.hidden = true;
  }

  function imageModalNote(text, isError) {
    if (!dom.imageNote) return;
    dom.imageNote.textContent = text || '';
    dom.imageNote.classList.toggle('is-error', Boolean(isError));
  }

  function readImageOptions() {
    const clamp = (value, min, max, fallback) => {
      const num = Number(value);
      if (!Number.isFinite(num)) return fallback;
      return Math.min(max, Math.max(min, Math.round(num)));
    };
    const opts = {
      width: clamp(dom.imageWidth.value, 200, 2400, 600),
      dpi: clamp(dom.imageDpi.value, 72, 600, 150),
      padding: clamp(dom.imagePadding.value, 0, 200, 32),
    };
    dom.imageWidth.value = String(opts.width);
    dom.imageDpi.value = String(opts.dpi);
    dom.imagePadding.value = String(opts.padding);
    Object.assign(state.imageExport, opts);
    return opts;
  }

  let imageRenderSeq = 0;

  async function renderImageNow() {
    if (!state.cm || !dom.previewPane) return { ok: false, error: 'empty' };
    const seq = ++imageRenderSeq;
    const opts = readImageOptions();
    state.imageExport.rendering = true;
    if (dom.imageDownload) dom.imageDownload.disabled = true;
    if (dom.imageCopy) dom.imageCopy.disabled = true;
    imageModalNote(i18n.t('editor.imageRendering'));
    let result = null;
    try {
      result = await window.ships.fileEditor.renderImage(dom.previewPane.innerHTML, opts);
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    if (seq !== imageRenderSeq) return result; // 有更新的渲染请求，丢弃旧结果
    state.imageExport.rendering = false;
    if (dom.imageDownload) dom.imageDownload.disabled = false;
    if (dom.imageCopy) dom.imageCopy.disabled = false;
    if (result && result.ok) {
      state.imageExport.dataUrl = result.dataUrl;
      state.imageExport.widthPx = result.width;
      state.imageExport.heightPx = result.height;
      if (dom.imagePreview) {
        dom.imagePreview.src = result.dataUrl;
        dom.imagePreview.hidden = false;
      }
      imageModalNote(i18n.t('editor.imageReady', { width: result.width, height: result.height }));
    } else {
      state.imageExport.dataUrl = '';
      if (dom.imagePreview) {
        dom.imagePreview.hidden = true;
        dom.imagePreview.removeAttribute('src');
      }
      imageModalNote(
        i18n.t('editor.imageRenderFailed', { error: (result && result.error) || 'error' }),
        true
      );
    }
    return result;
  }

  function scheduleImageRender() {
    if (state.imageExport.timer) clearTimeout(state.imageExport.timer);
    state.imageExport.timer = setTimeout(() => {
      state.imageExport.timer = null;
      renderImageNow();
    }, 300);
  }

  async function openImageExport() {
    if (!state.previewOn || !dom.previewPane || !dom.imageModal) {
      setStatus(i18n.t('editor.copyImageEmpty'));
      return;
    }
    if (!state.cm || !state.cm.getValue('\n').trim()) {
      setStatus(i18n.t('editor.copyImageEmpty'));
      return;
    }
    dom.imageWidth.value = String(state.imageExport.width);
    dom.imageDpi.value = String(state.imageExport.dpi);
    dom.imagePadding.value = String(state.imageExport.padding);
    dom.imagePreview.hidden = true;
    dom.imagePreview.removeAttribute('src');
    dom.imageModal.hidden = false;
    renderImageNow();
  }

  async function downloadImage() {
    const result = await renderImageNow();
    if (!result || !result.ok) return;
    let saved = null;
    try {
      saved = await window.ships.fileEditor.saveImage(result.dataUrl, state.name);
    } catch (err) {
      saved = { ok: false, error: err.message };
    }
    if (saved && saved.ok) {
      imageModalNote(i18n.t('editor.imageDownloaded', { path: saved.path }));
      setStatus(i18n.t('editor.imageDownloaded', { path: saved.path }), 'is-success');
    } else {
      const text = i18n.t('editor.imageDownloadFailed', { error: (saved && saved.error) || 'error' });
      imageModalNote(text, true);
      setStatus(text, 'is-error');
    }
  }

  async function copyImageToClipboard() {
    const result = await renderImageNow();
    if (!result || !result.ok) return;
    let copied = null;
    try {
      copied = await window.ships.copyImage(result.dataUrl);
    } catch (err) {
      copied = { ok: false, error: err.message };
    }
    if (copied && copied.ok) {
      imageModalNote(i18n.t('editor.imageCopied'));
      setStatus(i18n.t('editor.copiedImage'), 'is-success');
    } else {
      const text = i18n.t('editor.imageCopyFailed', { error: (copied && copied.error) || 'error' });
      imageModalNote(text, true);
      setStatus(text, 'is-error');
    }
  }

  /* ------------------------------ 编辑器命令 ------------------------------ */

  const C = window.ShipsConstants || {};
  const DEFAULT_SETTINGS = C.EDITOR_DEFAULTS || {
    fontSize: 13,
    hexFontSize: 15,
    lineNumbers: true,
    wordWrap: true,
    tabSize: 2,
  };
  const FONT_MIN = C.EDITOR_FONT_MIN || 10;
  const FONT_MAX = C.EDITOR_FONT_MAX || 28;
  const FONT_DEFAULT = C.EDITOR_FONT_DEFAULT || 13;
  const HEX_FONT_DEFAULT = C.EDITOR_HEX_FONT_DEFAULT || 15;
  const FONT_HINT_MS = C.EDITOR_FONT_HINT_MS || 900;
  const PREVIEW_DEFAULT_BYTES = C.FILE_EDITOR_PREVIEW_BYTES || 2 * 1024 * 1024;
  const PREVIEW_10M_BYTES = C.FILE_EDITOR_PREVIEW_10M_BYTES || 10 * 1024 * 1024;
  const PREVIEW_15M_BYTES = C.FILE_EDITOR_PREVIEW_15M_BYTES || 15 * 1024 * 1024;
  const FULL_LOAD_MAX_BYTES = C.FILE_EDITOR_FULL_LOAD_MAX_BYTES || 30 * 1024 * 1024;

  function clampFontSize(value, fallback) {
    const num = Number(value);
    return Number.isFinite(num)
      ? Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(num)))
      : fallback;
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      fontSize: clampFontSize(src.fontSize, FONT_DEFAULT),
      hexFontSize: clampFontSize(src.hexFontSize, HEX_FONT_DEFAULT),
      lineNumbers: typeof src.lineNumbers === 'boolean' ? src.lineNumbers : DEFAULT_SETTINGS.lineNumbers,
      wordWrap: typeof src.wordWrap === 'boolean' ? src.wordWrap : DEFAULT_SETTINGS.wordWrap,
      tabSize: Number(src.tabSize) === 4 ? 4 : DEFAULT_SETTINGS.tabSize,
    };
  }

  function persistSettings(patch) {
    const api = window.ships && window.ships.fileEditor;
    if (!api || typeof api.setSettings !== 'function') return;
    api.setSettings(patch).catch(() => {});
  }

  /* 应用一份完整的用户配置到当前窗口（启动读取 / 配置变更广播 / 重置后调用）。 */
  function applySettings(raw) {
    const next = normalizeSettings(raw);
    state.fontSize = next.fontSize;
    state.hexFontSize = next.hexFontSize;
    state.lineNumbers = next.lineNumbers;
    state.wrap = next.wordWrap;
    state.tabSize = next.tabSize;
    applyFontSize();
    if (state.cm) {
      state.cm.setOption('lineNumbers', state.lineNumbers);
      state.cm.setOption('lineWrapping', state.wrap);
      state.cm.setOption('tabSize', state.tabSize);
      state.cm.setOption('indentUnit', state.tabSize);
    }
    updateToggleTips();
  }

  function resetEditorSettings() {
    applySettings(DEFAULT_SETTINGS);
    const api = window.ships && window.ships.fileEditor;
    if (!api || typeof api.resetSettings !== 'function') return;
    api
      .resetSettings()
      .then((result) => {
        if (result && result.ok && result.settings) applySettings(result.settings);
      })
      .catch(() => {});
  }

  function showFontSizeHint(value) {
    state.fontSizeHint = `${value}px`;
    if (state.fontSizeHintTimer) clearTimeout(state.fontSizeHintTimer);
    state.fontSizeHintTimer = setTimeout(() => {
      state.fontSizeHintTimer = null;
      state.fontSizeHint = '';
      renderStatus();
    }, FONT_HINT_MS);
    renderStatus();
  }

  function setLineNumbers(on) {
    const value = Boolean(on);
    state.lineNumbers = value;
    if (state.cm) state.cm.setOption('lineNumbers', state.lineNumbers);
    updateToggleTips();
    persistSettings({ lineNumbers: value });
  }

  function setTabSize(size) {
    const value = Number(size) === 4 ? 4 : DEFAULT_SETTINGS.tabSize;
    state.tabSize = value;
    if (state.cm) {
      state.cm.setOption('tabSize', value);
      state.cm.setOption('indentUnit', value);
    }
    persistSettings({ tabSize: value });
  }

  function setWordWrap(on) {
    const value = Boolean(on);
    state.wrap = value;
    if (state.cm) state.cm.setOption('lineWrapping', value);
    updateToggleTips();
    persistSettings({ wordWrap: value });
  }

  function toggleWordWrap() {
    setWordWrap(!state.wrap);
  }

  /* 文本编辑器与 Hex 视图各自维护独立字号：Hex 默认 / 基准 15px，不与文本字号同步。
     A+ / A- / Cmd +/-/0 作用于当前显示的视图。 */
  function zoomFont(delta) {
    if (state.hex.on) {
      const next = Math.max(FONT_MIN, Math.min(FONT_MAX, state.hexFontSize + delta));
      if (next !== state.hexFontSize) {
        state.hexFontSize = next;
        applyFontSize();
        persistSettings({ hexFontSize: state.hexFontSize });
      }
      showFontSizeHint(state.hexFontSize);
      return;
    }
    const next = Math.max(FONT_MIN, Math.min(FONT_MAX, state.fontSize + delta));
    if (next !== state.fontSize) {
      state.fontSize = next;
      applyFontSize();
      persistSettings({ fontSize: state.fontSize });
    }
    // 点击 / 快捷键调整后在标题上临时显示当前字号。
    showFontSizeHint(state.fontSize);
  }

  function resetFontSize() {
    if (state.hex.on) {
      if (state.hexFontSize !== HEX_FONT_DEFAULT) {
        state.hexFontSize = HEX_FONT_DEFAULT;
        applyFontSize();
        persistSettings({ hexFontSize: state.hexFontSize });
      }
      showFontSizeHint(state.hexFontSize);
      return;
    }
    if (state.fontSize !== FONT_DEFAULT) {
      state.fontSize = FONT_DEFAULT;
      applyFontSize();
      persistSettings({ fontSize: state.fontSize });
    }
    showFontSizeHint(state.fontSize);
  }

  function applyFontSize() {
    if (state.cm) {
      state.cm.getWrapperElement().style.fontSize = `${state.fontSize}px`;
      state.cm.refresh();
    }
    if (dom.hex) dom.hex.style.fontSize = `${state.hexFontSize}px`;
    if (state.hex.on) renderHexRows(true);
  }

  /* ------------------------------ Hex 视图 ------------------------------
     Wireshark 风格：左侧偏移（行号），中间 hexdump（每行 16 字节、字节间空半格、第 8 字节后空 1 格），
     右侧 ASCII；左右两侧按字节索引联动选中 / 高亮。大文件用虚拟滚动，只渲染可见行。 */
  function lowerAscii(byte) {
    return byte >= 65 && byte <= 90 ? byte + 32 : byte;
  }

  function visibleAscii(byte) {
    return byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.';
  }

  function yieldToUi() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  /* 先让浏览器把 loading / 进度条绘制出来，再开始可能略耗时的同步准备。 */
  function afterPaint() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  function base64ToBytes(base64) {
    const binary = atob(String(base64 || ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /* 异步分块 base64 解码：每块对齐 4 字符并让出主线程，避免大文件一次性解码卡住界面；
     过程中回报已解码字节数。isCancelled 返回 true 时中止并返回 null。 */
  async function base64ToBytesAsync(base64, totalHint, onProgress, isCancelled) {
    const source = String(base64 || '');
    if (!source) {
      if (onProgress) onProgress(0, 0);
      return new Uint8Array(0);
    }
    const estimated = Math.floor((source.length * 3) / 4);
    const total = totalHint > 0 ? totalHint : estimated;
    const bytes = new Uint8Array(totalHint > 0 ? Math.max(totalHint, estimated) : estimated);
    let offset = 0;
    let outPos = 0;
    if (onProgress) onProgress(0, total);
    while (offset < source.length) {
      if (isCancelled && isCancelled()) return null;
      const end = Math.min(source.length, offset + HEX_DECODE_CHUNK_CHARS);
      const binary = atob(source.slice(offset, end));
      for (let i = 0; i < binary.length; i += 1) bytes[outPos++] = binary.charCodeAt(i);
      offset = end;
      if (onProgress) onProgress(outPos, total || outPos);
      if (offset < source.length) await yieldToUi();
    }
    return outPos === bytes.length ? bytes : bytes.slice(0, outPos);
  }

  function encodeTextChunk(value) {
    if (HEX_TEXT_ENCODER) return HEX_TEXT_ENCODER.encode(value);
    const bytes = new Uint8Array(value.length);
    for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
    return bytes;
  }

  function textToBytes(text) {
    try {
      return encodeTextChunk(String(text == null ? '' : text));
    } catch (err) {
      const value = String(text == null ? '' : text);
      const bytes = new Uint8Array(value.length);
      for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
      return bytes;
    }
  }

  /* 异步分块把文本编码为 UTF-8 字节（含未保存修改）：按字符切块（不拆开代理对），
     每块让出主线程并回报进度，避免大文本切换 Hex 时卡顿。 */
  async function textToBytesAsync(text, onProgress, isCancelled) {
    const value = String(text == null ? '' : text);
    const total = value.length;
    if (!total) {
      if (onProgress) onProgress(0, 0);
      return new Uint8Array(0);
    }
    const parts = [];
    let totalBytes = 0;
    let offset = 0;
    if (onProgress) onProgress(0, total);
    while (offset < total) {
      if (isCancelled && isCancelled()) return null;
      let end = Math.min(total, offset + HEX_TEXT_ENCODE_CHUNK_CHARS);
      if (end < total) {
        const code = value.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end -= 1;
      }
      const part = encodeTextChunk(value.slice(offset, end));
      parts.push(part);
      totalBytes += part.length;
      offset = end;
      if (onProgress) onProgress(offset, total);
      if (offset < total) await yieldToUi();
    }
    if (parts.length === 1) return parts[0];
    const out = new Uint8Array(totalBytes);
    let pos = 0;
    for (const part of parts) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  }

  function hexRowHeight() {
    return Math.max(1, state.hexFontSize * 1.5);
  }

  function ensureHexDom() {
    const h = state.hex;
    if (!dom.hex) return;
    // 容器被重建（例如切换本地文件时清理了编辑器节点）：重新挂载内容层。
    if (h.contentEl && !dom.hex.contains(h.contentEl)) h.contentEl = null;
    if (h.contentEl) return;
    h.contentEl = el('div', { class: 'editor-hex-content' });
    dom.hex.appendChild(h.contentEl);
  }

  function clearHexContent() {
    const content = state.hex.contentEl;
    if (!content) return;
    while (content.firstChild) content.removeChild(content.firstChild);
  }

  function resetHexState() {
    const h = state.hex;
    h.loadToken += 1;
    h.loading = false;
    h.bytes = null;
    h.rawBytes = null;
    h.rows = 0;
    h.renderedStart = -1;
    h.renderedEnd = -1;
    h.visibleCells = [];
    h.savedScrollTop = 0;
    h.forceRender = false;
    h.selection.anchor = -1;
    h.selection.focus = -1;
    endHexSelection();
    clearHexContent();
    if (h.contentEl) h.contentEl.style.height = '';
    if (state.progress.active) hideProgress();
    updateToggleTips();
  }

  function hexSelectionRange() {
    const sel = state.hex.selection;
    if (sel.anchor < 0 || sel.focus < 0) return null;
    return {
      start: Math.min(sel.anchor, sel.focus),
      end: Math.max(sel.anchor, sel.focus),
    };
  }

  function hexSelectedText() {
    const range = hexSelectionRange();
    const bytes = state.hex.bytes;
    if (!range || !bytes) return '';
    const slice = bytes.subarray(range.start, range.end + 1);
    try {
      return HEX_TEXT_DECODER ? HEX_TEXT_DECODER.decode(slice) : String.fromCharCode.apply(null, Array.from(slice));
    } catch (err) {
      return '';
    }
  }

  /* 返回 0 = 非命中，1 = 命中，2 = 当前命中（按 start 排序的匹配集合上二分）。 */
  function matchStateForByte(index) {
    const f = state.find;
    const matches = f.matches;
    if (!matches.length) return 0;
    let lo = 0;
    let hi = matches.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (matches[mid].start <= index) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (found < 0) return 0;
    const item = matches[found];
    if (index < item.start || index >= item.end) return 0;
    return found === f.index ? 2 : 1;
  }

  function refreshHexHighlights() {
    const h = state.hex;
    if (!h.on) return;
    const range = hexSelectionRange();
    for (const cell of h.visibleCells) {
      const selected = Boolean(range && cell.index >= range.start && cell.index <= range.end);
      const matched = matchStateForByte(cell.index);
      cell.hexEl.classList.toggle('is-selected', selected);
      cell.asciiEl.classList.toggle('is-selected', selected);
      cell.hexEl.classList.toggle('is-match', matched > 0);
      cell.asciiEl.classList.toggle('is-match', matched > 0);
      cell.hexEl.classList.toggle('is-match-active', matched === 2);
      cell.asciiEl.classList.toggle('is-match-active', matched === 2);
    }
  }

  function buildHexRow(rowIndex, rowHeight, cells) {
    const bytes = state.hex.bytes;
    const startByte = rowIndex * HEX_BYTES_PER_ROW;
    const row = el('div', { class: 'editor-hex-row' });
    row.style.top = `${rowIndex * rowHeight}px`;
    row.style.height = `${rowHeight}px`;
    row.style.lineHeight = `${rowHeight}px`;
    const offset = el('span', { class: 'editor-hex-offset' });
    offset.textContent = startByte.toString(16).toUpperCase().padStart(8, '0');
    const hexCol = el('span', { class: 'editor-hex-bytes' });
    const asciiCol = el('span', { class: 'editor-hex-ascii' });
    for (let j = 0; j < HEX_BYTES_PER_ROW; j += 1) {
      const index = startByte + j;
      const present = index < bytes.length;
      const hexEl = el('span', { class: 'editor-hex-byte' });
      if (j + 1 === HEX_GROUP_SIZE) hexEl.classList.add('is-group-end');
      const charEl = el('span', { class: 'editor-hex-char' });
      if (!present) {
        hexEl.classList.add('is-pad');
        charEl.classList.add('is-pad');
        hexEl.textContent = '00';
        charEl.textContent = '.';
      } else {
        const byte = bytes[index];
        hexEl.textContent = byte.toString(16).padStart(2, '0').toUpperCase();
        charEl.textContent = visibleAscii(byte);
        if (byte === 0) {
          hexEl.classList.add('is-null');
          charEl.classList.add('is-null');
        } else if (byte < 0x20 || byte > 0x7e) {
          charEl.classList.add('is-nonprint');
        }
        hexEl.dataset.hexIndex = String(index);
        charEl.dataset.hexIndex = String(index);
        cells.push({ index, hexEl, asciiEl: charEl });
      }
      hexCol.appendChild(hexEl);
      asciiCol.appendChild(charEl);
    }
    row.appendChild(offset);
    row.appendChild(hexCol);
    row.appendChild(asciiCol);
    return row;
  }

  function renderHexRows(force) {
    const h = state.hex;
    if (!h.on || !dom.hex || !h.contentEl) return;
    const bytes = h.bytes;
    if (!bytes) return;
    const rowHeight = hexRowHeight();
    h.rowHeight = rowHeight;
    const totalRows = bytes.length ? Math.ceil(bytes.length / HEX_BYTES_PER_ROW) : 0;
    h.rows = totalRows;
    const content = h.contentEl;
    if (!totalRows) {
      clearHexContent();
      content.style.height = '100%';
      content.appendChild(el('div', { class: 'editor-hex-empty' }, i18n.t('editor.hexEmpty')));
      h.renderedStart = -1;
      h.renderedEnd = -1;
      h.visibleCells = [];
      return;
    }
    content.style.height = `${totalRows * rowHeight}px`;
    const clientHeight = dom.hex.clientHeight || 1;
    const scrollTop = dom.hex.scrollTop;
    const startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - HEX_OVERSCAN_ROWS);
    const endRow = Math.min(totalRows - 1, Math.ceil((scrollTop + clientHeight) / rowHeight) + HEX_OVERSCAN_ROWS);
    if (!force && h.renderedStart === startRow && h.renderedEnd === endRow && content.dataset.hexRows === '1') {
      refreshHexHighlights();
      return;
    }
    clearHexContent();
    const cells = [];
    const frag = document.createDocumentFragment();
    for (let row = startRow; row <= endRow; row += 1) {
      frag.appendChild(buildHexRow(row, rowHeight, cells));
    }
    content.appendChild(frag);
    content.dataset.hexRows = '1';
    h.renderedStart = startRow;
    h.renderedEnd = endRow;
    h.visibleCells = cells;
    refreshHexHighlights();
  }

  function requestHexRender(force) {
    const h = state.hex;
    if (!h.on) return;
    if (force) h.forceRender = true;
    if (h.renderRaf) return;
    h.renderRaf = requestAnimationFrame(() => {
      h.renderRaf = 0;
      const shouldForce = Boolean(h.forceRender);
      h.forceRender = false;
      renderHexRows(shouldForce);
    });
  }

  function endHexSelection() {
    const h = state.hex;
    h.selection.selecting = false;
    if (h.dragMoveHandler) {
      window.removeEventListener('mousemove', h.dragMoveHandler);
      h.dragMoveHandler = null;
    }
    if (h.dragUpHandler) {
      window.removeEventListener('mouseup', h.dragUpHandler);
      h.dragUpHandler = null;
    }
  }

  /* 清除 Hex 字节选中（保留查找命中高亮）。 */
  function clearHexSelection() {
    const h = state.hex;
    const had = h.selection.anchor >= 0 || h.selection.focus >= 0 || h.selection.selecting;
    h.selection.anchor = -1;
    h.selection.focus = -1;
    endHexSelection();
    if (!had) return;
    if (h.on) {
      refreshHexHighlights();
      renderStatus();
    }
  }

  function beginHexSelection(event) {
    if (event.button !== 0 || !state.hex.on) return;
    const target = event.target && event.target.closest ? event.target.closest('[data-hex-index]') : null;
    if (!target || !dom.hex || !dom.hex.contains(target)) {
      // 点击 Hex 视图空白处（偏移、行尾 / 行下方空白等）：取消当前鼠标选中。
      if (dom.hex && dom.hex.contains(event.target)) {
        clearHexSelection();
        try {
          dom.hex.focus({ preventScroll: true });
        } catch (err) {
          dom.hex.focus();
        }
      }
      return;
    }
    event.preventDefault();
    const index = Number(target.dataset.hexIndex);
    if (!Number.isFinite(index)) return;
    const h = state.hex;
    h.selection.anchor = index;
    h.selection.focus = index;
    h.selection.selecting = true;
    refreshHexHighlights();
    renderStatus();
    try {
      dom.hex.focus({ preventScroll: true });
    } catch (err) {
      dom.hex.focus();
    }
    if (h.dragMoveHandler) return;
    h.dragMoveHandler = (ev) => {
      if (!h.selection.selecting || !dom.hex) return;
      const rect = dom.hex.getBoundingClientRect();
      if (ev.clientY < rect.top + 24) dom.hex.scrollTop -= 20;
      else if (ev.clientY > rect.bottom - 24) dom.hex.scrollTop += 20;
      const pointed = document.elementFromPoint(ev.clientX, ev.clientY);
      const cellEl = pointed && pointed.closest ? pointed.closest('[data-hex-index]') : null;
      if (!cellEl || !dom.hex.contains(cellEl)) return;
      const index = Number(cellEl.dataset.hexIndex);
      if (!Number.isFinite(index) || index === h.selection.focus) return;
      h.selection.focus = index;
      refreshHexHighlights();
      renderStatus();
    };
    h.dragUpHandler = () => endHexSelection();
    window.addEventListener('mousemove', h.dragMoveHandler);
    window.addEventListener('mouseup', h.dragUpHandler);
  }

  async function fetchHexBytes(token) {
    const h = state.hex;
    const cancelled = () => token !== h.loadToken;
    // 二进制文件按只读打开，hex 视图必须展示原始字节（文本是经过有损 UTF-8 解码的，不能再编码回去）。
    // 大文件预览只展示已加载的前缀字节，不读取整文件。
    if (state.binary && state.readOnly && !state.truncated) {
      if (h.rawBytes) return h.rawBytes;
      if (!window.ships.fileEditor || typeof window.ships.fileEditor.readBytes !== 'function') {
        throw new Error('readBytes unavailable');
      }
      const result = await window.ships.fileEditor.readBytes();
      if (!result || !result.ok) throw new Error((result && result.error) || 'read');
      if (cancelled()) return null;
      // 远端 / 本地的字节读取进度由主进程经 file-editor:progress 实时回传；读取完成后
      // 继续分块 base64 解码并显示「正在转换」进度（分块让出主线程，界面不冻结）。
      const expected = Number(result.size) || 0;
      updateProgress({ transferred: 0, total: expected, labelKey: 'hexConverting' });
      const bytes = await base64ToBytesAsync(
        result.data,
        expected,
        (done, total) => {
          if (!cancelled()) updateProgress({ transferred: done, total, labelKey: 'hexConverting' });
        },
        cancelled
      );
      if (!bytes || cancelled()) return null;
      h.rawBytes = bytes;
      return bytes;
    }
    // 文本：分块 UTF-8 编码并实时回报进度。
    const text = serialize();
    if (cancelled()) return null;
    const total = text.length;
    updateProgress({ transferred: 0, total, labelKey: 'hexConverting' });
    const bytes = await textToBytesAsync(
      text,
      (done, length) => {
        if (!cancelled()) updateProgress({ transferred: done, total: length, labelKey: 'hexConverting' });
      },
      cancelled
    );
    if (!bytes || cancelled()) return null;
    return bytes;
  }

  async function setHexView(on) {
    const next = Boolean(on);
    const h = state.hex;
    if (next === h.on || h.loading || !state.cm) return;
    if (next) {
      if (!dom.hex) return;
      ensureHexDom();
      const token = ++h.loadToken;
      h.loading = true;
      updateToggleTips();
      showProgress('hexLoading');
      setStatus(i18n.t('editor.hexLoading'));
      try {
        // 先让 loading / 进度条完成一次绘制，再开始读取 / 转换字节。
        await afterPaint();
        if (token !== h.loadToken) return;
        const bytes = await fetchHexBytes(token);
        if (token !== h.loadToken || !bytes) return;
        h.loading = false;
        h.bytes = bytes;
        h.on = true;
        h.selection.anchor = -1;
        h.selection.focus = -1;
        endHexSelection();
        h.renderedStart = -1;
        h.renderedEnd = -1;
        h.visibleCells = [];
        if (h.contentEl) delete h.contentEl.dataset.hexRows;
        dom.hex.hidden = false;
        dom.hex.style.fontSize = `${state.hexFontSize}px`;
        if (dom.host) dom.host.classList.add('is-hex');
        dom.hex.scrollTop = h.savedScrollTop || 0;
        renderHexRows(true);
        updateToggleTips();
        applyReadOnlyState();
        setStatus(readOnlyNotice());
        renderStatus();
        if (state.find.visible) refreshFind();
        else refreshHexHighlights();
        try {
          dom.hex.focus({ preventScroll: true });
        } catch (err) {
          dom.hex.focus();
        }
      } catch (err) {
        if (token !== h.loadToken) return;
        h.loading = false;
        updateToggleTips();
        setStatus(i18n.t('editor.hexLoadFailed', { error: err.message || 'error' }), 'is-error');
      } finally {
        if (token === h.loadToken) hideProgress();
      }
    } else {
      h.on = false;
      h.savedScrollTop = dom.hex ? dom.hex.scrollTop : 0;
      endHexSelection();
      if (dom.hex) dom.hex.hidden = true;
      if (dom.host) dom.host.classList.remove('is-hex');
      updateToggleTips();
      applyReadOnlyState();
      renderStatus();
      if (state.cm) {
        state.cm.refresh();
        state.cm.focus();
      }
      if (state.find.visible) refreshFind();
    }
  }

  async function refreshHexBytes() {
    const h = state.hex;
    h.rawBytes = null;
    if (!h.on) return;
    const token = ++h.loadToken;
    h.loading = true;
    updateToggleTips();
    showProgress('hexLoading');
    setStatus(i18n.t('editor.hexLoading'));
    try {
      await afterPaint();
      if (token !== h.loadToken) return;
      const bytes = await fetchHexBytes(token);
      if (token !== h.loadToken || !bytes) return;
      h.bytes = bytes;
      h.selection.anchor = -1;
      h.selection.focus = -1;
      h.renderedStart = -1;
      h.renderedEnd = -1;
      h.visibleCells = [];
      if (h.contentEl) delete h.contentEl.dataset.hexRows;
      h.savedScrollTop = 0;
      if (dom.hex) dom.hex.scrollTop = 0;
      renderHexRows(true);
      if (state.find.visible) refreshFind();
      else refreshHexHighlights();
      renderStatus();
    } catch (err) {
      if (token !== h.loadToken) return;
      h.bytes = new Uint8Array(0);
      setStatus(i18n.t('editor.hexLoadFailed', { error: err.message || 'error' }), 'is-error');
      renderHexRows(true);
    } finally {
      if (token === h.loadToken) {
        h.loading = false;
        updateToggleTips();
        hideProgress();
      }
    }
  }

  function duplicateLine() {
    const cm = state.cm;
    if (!cm || state.readOnly || state.hex.on) return;
    const cursor = cm.getCursor();
    const line = cm.getLine(cursor.line);
    cm.replaceRange(`\n${line}`, { line: cursor.line, ch: line.length });
    cm.setCursor({ line: cursor.line + 1, ch: cursor.ch });
  }

  function deleteLine() {
    const cm = state.cm;
    if (!cm || state.readOnly || state.hex.on) return;
    const cursor = cm.getCursor();
    const count = cm.lineCount();
    if (count <= 1) {
      cm.setValue('');
      return;
    }
    if (cursor.line === count - 1) {
      const prevLength = cm.getLine(cursor.line - 1).length;
      cm.replaceRange(
        '',
        { line: cursor.line - 1, ch: prevLength },
        { line: cursor.line, ch: cm.getLine(cursor.line).length }
      );
    } else {
      cm.replaceRange('', { line: cursor.line, ch: 0 }, { line: cursor.line + 1, ch: 0 });
    }
  }

  function moveLine(direction) {
    const cm = state.cm;
    if (!cm || state.readOnly || state.hex.on) return;
    const cursor = cm.getCursor();
    const target = cursor.line + direction;
    if (target < 0 || target >= cm.lineCount()) return;
    const current = cm.getLine(cursor.line);
    const other = cm.getLine(target);
    cm.operation(() => {
      cm.replaceRange(other, { line: cursor.line, ch: 0 }, { line: cursor.line, ch: current.length });
      cm.replaceRange(current, { line: target, ch: 0 }, { line: target, ch: other.length });
    });
    cm.setCursor({ line: target, ch: cursor.ch });
  }

  function toggleComment() {
    const cm = state.cm;
    if (!cm || state.readOnly || state.hex.on || typeof cm.toggleComment !== 'function') return;
    try {
      cm.toggleComment();
    } catch (err) {
      /* 该语言没有注释配置时忽略 */
    }
  }

  function trimTrailingWhitespace() {
    const cm = state.cm;
    if (!cm || state.readOnly || state.hex.on) return;
    const total = cm.lineCount();
    let changed = 0;
    cm.operation(() => {
      for (let index = 0; index < total; index += 1) {
        const line = cm.getLine(index);
        const trimmed = line.replace(/[ \t]+$/, '');
        if (trimmed === line) continue;
        // 只删除行尾空白：把 [trimmed.length, line.length) 区间替换成空串。
        cm.replaceRange('', { line: index, ch: trimmed.length }, { line: index, ch: line.length });
        changed += 1;
      }
    });
    if (changed) setStatus(i18n.t('editor.trimTrailingDone'), 'is-success');
  }

  function goToLine() {
    if (!state.cm || state.hex.on) return;
    openModal({
      title: i18n.t('editor.goToLineTitle'),
      placeholder: i18n.t('editor.goToLinePlaceholder', { max: state.cm.lineCount() }),
      value: String(state.cm.getCursor().line + 1),
      onConfirm: (value) => {
        const line = parseInt(String(value).trim(), 10);
        if (!Number.isFinite(line) || line < 1 || line > state.cm.lineCount()) {
          setStatus(i18n.t('editor.goToLineBad'), 'is-error');
          return;
        }
        state.cm.setCursor({ line: line - 1, ch: 0 });
        state.cm.focus();
      },
    });
  }

  /* 切换到刚选定的本地文件：先清空当前编辑器实例，再按新路径重新加载。 */
  async function applyOpenedLocalFile(result) {
    if (!result || result.canceled) return;
    if (!result.ok) {
      setStatus(
        result.error === 'too-large'
          ? i18n.t('editor.openLocalTooLarge')
          : i18n.t('editor.openLocalFailed', { error: result.error || 'error' }),
        'is-error'
      );
      return;
    }
    // 换文件：先清空当前编辑器实例，再按新路径重新加载
    if (state.hex.on) await setHexView(false);
    resetHexState();
    state.dirty = false;
    state.truncated = false;
    state.previewLimit = 0;
    state.loadedBytes = 0;
    state.totalBytes = 0;
    state.readOnly = false;
    updatePreviewBar();
    state.previewOn = false;
    if (state.previewTimer) {
      clearTimeout(state.previewTimer);
      state.previewTimer = null;
    }
    // 只移除 CodeMirror 节点，保留 #editor-hex（Hex 视图容器），否则之后切换 Hex 会白屏。
    if (state.cm) {
      const wrapper = state.cm.getWrapperElement();
      if (wrapper && wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
      state.cm = null;
    }
    if (dom.host) {
      const stale = dom.host.querySelectorAll('.CodeMirror');
      for (const node of stale) node.remove();
    }
    if (dom.previewPane) dom.previewPane.hidden = true;
    if (dom.split) dom.split.classList.remove('preview-on');
    closeRecovery();
    await loadFile();
    applyLocale();
  }

  /* 打开本地文件：拉起系统打开面板，把当前窗口切换到该文件。 */
  async function openLocalFile() {
    if (!window.ships.fileEditor || typeof window.ships.fileEditor.openLocal !== 'function') return;
    if (state.dirty && !window.confirm(i18n.t('editor.openLocalConfirm'))) return;
    let result = null;
    try {
      result = await window.ships.fileEditor.openLocal();
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    await applyOpenedLocalFile(result);
  }

  /* 拖动本地文件到编辑器窗口：直接按路径打开并切换到该文件。 */
  async function openDroppedLocalFile(filePath) {
    if (!filePath) return;
    if (!window.ships.fileEditor || typeof window.ships.fileEditor.openPath !== 'function') return;
    if (state.dirty && !window.confirm(i18n.t('editor.openLocalConfirm'))) return;
    let result = null;
    try {
      result = await window.ships.fileEditor.openPath(filePath);
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    await applyOpenedLocalFile(result);
  }

  function docByteLength() {
    if (!state.cm) return 0;
    try {
      return new TextEncoder().encode(state.cm.getValue('\n')).length;
    } catch (err) {
      return state.cm.getValue('\n').length;
    }
  }

  function setStatus(text, kind) {
    state.statusText = text || '';
    state.statusKind = kind || '';
    renderStatus();
  }

  function renderStatus() {
    if (dom.ref) dom.ref.textContent = state.reference || state.path;
    if (dom.mode) {
      dom.mode.textContent = state.hex.on
        ? i18n.t('editor.hexLabel')
        : state.modeLabel || i18n.t('editor.plainText');
    }
    if (dom.eol) dom.eol.textContent = state.separatorLabel;
    if (dom.size) {
      dom.size.textContent = formatBytes(state.truncated ? state.totalBytes : state.sizeBytes);
    }
    if (dom.state) {
      dom.state.textContent = state.statusText;
      dom.state.className = `editor-status-right${state.statusKind ? ` ${state.statusKind}` : ''}`;
    }
    if (state.hex.on) {
      const focus =
        state.hex.selection.focus >= 0
          ? state.hex.selection.focus
          : state.hex.selection.anchor >= 0
            ? state.hex.selection.anchor
            : 0;
      const range = hexSelectionRange();
      const count = range ? range.end - range.start + 1 : 0;
      const offset = focus.toString(16).toUpperCase().padStart(8, '0');
      dom.pos.textContent =
        count > 1
          ? i18n.t('editor.hexOffsetSelected', { offset, count })
          : i18n.t('editor.hexOffset', { offset });
    } else if (state.cm) {
      const cursor = state.cm.getCursor();
      dom.pos.textContent = i18n.t('editor.position', { line: cursor.line + 1, col: cursor.ch + 1 });
    } else if (dom.pos) {
      dom.pos.textContent = '';
    }
    const windowTitle = `${state.dirty ? '* ' : ''}${state.name || 'Vessel Editor'} — Vessel Editor`;
    // 刚调整字号时在窗口标题末尾临时带上字号（如 "· 15px"）。
    document.title = state.fontSizeHint ? `${windowTitle} · ${state.fontSizeHint}` : windowTitle;
    // 模态标题栏与窗口标题保持一致（文件名 + 未保存标记）；字号提示单独显示在标题旁，避免长文件名截断。
    if (dom.title) dom.title.textContent = windowTitle;
    if (dom.titleFontSize) {
      dom.titleFontSize.textContent = state.fontSizeHint || '';
      dom.titleFontSize.hidden = !state.fontSizeHint;
    }
  }

  function scheduleSize() {
    if (state.truncated) return;
    if (state.sizeTimer) clearTimeout(state.sizeTimer);
    state.sizeTimer = setTimeout(() => {
      state.sizeTimer = null;
      state.sizeBytes = docByteLength();
      if (dom.size) dom.size.textContent = formatBytes(state.sizeBytes);
    }, 250);
  }

  function serialize() {
    if (!state.cm) return '';
    // 直接让 CodeMirror 用原分隔符拼接，避免大文本再 split / join 复制一遍。
    return state.cm.getValue(state.separator || '\n');
  }

  function syncDirty() {
    if (!state.cm) return;
    state.dirty = state.cm.getValue('\n') !== state.original;
    renderStatus();
    scheduleSize();
    notifyDirty();
  }

  /* 把未保存状态同步给主进程：关闭窗口时据此弹出二次确认。 */
  function notifyDirty() {
    if (state.dirty === state.dirtySent) return;
    state.dirtySent = state.dirty;
    try {
      window.ships.fileEditor.setDirty(state.dirty).catch(() => {});
    } catch (err) {
      /* 忽略：主进程未注册时不影响编辑 */
    }
  }

  /* ------------------------------ 本地恢复副本 ------------------------------
     有未保存修改时，每隔 EDITOR_BACKUP_INTERVAL_MS 写一份本地副本（主进程只保留
     最近 5 份）。正常保存后清空；意外关闭后重新打开该文件时提示按时间恢复。 */
  function backupIfNeeded() {
    if (!state.cm || state.readOnly || !state.dirty) return;
    const content = state.cm.getValue('\n');
    if (!content || content === state.lastBackupContent) return;
    state.lastBackupContent = content;
    window.ships.fileEditor.backup(content).catch(() => {
      state.lastBackupContent = '';
    });
  }

  function startBackupTimer() {
    if (state.backupTimer) clearInterval(state.backupTimer);
    const interval = (window.ShipsConstants && window.ShipsConstants.EDITOR_BACKUP_INTERVAL_MS) || 30000;
    state.backupTimer = setInterval(backupIfNeeded, interval);
  }

  function clearBackups() {
    state.lastBackupContent = '';
    try {
      window.ships.fileEditor.clearBackups().catch(() => {});
    } catch (err) {
      /* ignore */
    }
  }

  function formatBackupTime(time) {
    try {
      return new Date(time).toLocaleString();
    } catch (err) {
      return String(time);
    }
  }

  function renderRecoveryList() {
    if (!dom.recoveryList) return;
    dom.recoveryList.innerHTML = '';
    state.recovery.items.forEach((item, index) => {
      const button = el('button', {
        class: `editor-recovery-item${index === state.recovery.selected ? ' is-active' : ''}`,
        type: 'button',
      });
      button.appendChild(el('span', { class: 'editor-recovery-time' }, formatBackupTime(item.time)));
      button.appendChild(el('span', { class: 'editor-recovery-size' }, formatBytes(item.size)));
      button.addEventListener('click', () => {
        state.recovery.selected = index;
        renderRecoveryList();
      });
      dom.recoveryList.appendChild(button);
    });
  }

  function closeRecovery() {
    if (dom.recovery) dom.recovery.hidden = true;
    state.recovery.items = [];
    state.recovery.selected = -1;
  }

  /* 打开文件后检查是否有上次意外退出留下的恢复副本。 */
  async function checkRecovery() {
    if (!window.ships.fileEditor || typeof window.ships.fileEditor.backups !== 'function') return;
    let result = null;
    try {
      result = await window.ships.fileEditor.backups();
    } catch (err) {
      return;
    }
    if (!result || !result.ok || !result.items || !result.items.length) return;
    state.recovery.items = result.items;
    state.recovery.selected = 0;
    if (!dom.recovery) return;
    dom.recoveryTitle.textContent = i18n.t('editor.recoveryTitle');
    dom.recoveryHint.textContent = i18n.t('editor.recoveryHint');
    dom.recoveryDiscard.textContent = i18n.t('editor.recoveryDiscard');
    dom.recoveryRestore.textContent = i18n.t('editor.recoveryRestore');
    renderRecoveryList();
    dom.recovery.hidden = false;
  }

  async function restoreSelectedBackup() {
    const item = state.recovery.items[state.recovery.selected];
    if (!item || !state.cm) return;
    let result = null;
    try {
      result = await window.ships.fileEditor.readBackup(item.id);
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    if (!result || !result.ok) {
      setStatus(i18n.t('editor.loadFailed', { error: (result && result.error) || 'error' }), 'is-error');
      return;
    }
    state.cm.setValue(normalize(result.content));
    // 恢复副本是完整内容：退出大文件前缀预览态，恢复按二进制只读或可编辑状态。
    state.truncated = false;
    state.previewLimit = 0;
    state.loadedBytes = state.cm.getValue('\n').length;
    state.readOnly = state.binary;
    updatePreviewBar();
    applyReadOnlyState();
    syncDirty();
    closeRecovery();
    setStatus(i18n.t('editor.recoveryRestored', { time: formatBackupTime(item.time) }), 'is-success');
  }

  function discardRecovery() {
    clearBackups();
    closeRecovery();
    setStatus(i18n.t('editor.recoveryCleared'), 'is-success');
  }

  function createEditor(mode, value) {
    const wrap = state.wrap;
    state.cm = window.CodeMirror(dom.host, {
      value,
      mode: mode || null,
      lineNumbers: state.lineNumbers,
      lineWrapping: wrap,
      readOnly: state.readOnly,
      tabSize: state.tabSize,
      indentUnit: state.tabSize,
      indentWithTabs: false,
      matchBrackets: true,
      autoCloseBrackets: true,
      styleActiveLine: true,
      extraKeys: {
        'Cmd-S': save,
        'Ctrl-S': save,
        'Cmd-Shift-S': saveAs,
        'Ctrl-Shift-S': saveAs,
        'Cmd-/': toggleComment,
        'Ctrl-/': toggleComment,
        'Alt-Up': () => moveLine(-1),
        'Alt-Down': () => moveLine(1),
      },
    });
    state.cm.on('change', () => {
      if (state.loadingIntoExisting) return;
      syncDirty();
      scheduleFindRefresh();
      schedulePreview();
    });
    state.cm.on('cursorActivity', renderStatus);
    applyFontSize();
    renderStatus();
  }

  /* ------------------------------ 查找 / 替换 ------------------------------
     Command + F 打开：停靠在工具栏下方的两行面板（查找内容 / 替换为），
     全部命中弱高亮、当前命中强高亮；匹配位置按文档全文计算（支持区分大小写与正则）。 */
  function clearFindMarkers() {
    const f = state.find;
    for (const marker of f.markers) marker.clear();
    f.markers = [];
    if (f.activeMarker) {
      f.activeMarker.clear();
      f.activeMarker = null;
    }
  }

  function utf8ByteLength(text) {
    if (!text) return 0;
    try {
      return new TextEncoder().encode(text).length;
    } catch (err) {
      return text.length;
    }
  }

  /* 解析 HEX 搜索关键字：允许 4D 48 / 4d48 / 0x4D 0x48 等写法。 */
  function parseHexQuery(query) {
    const compact = String(query == null ? '' : query).replace(/0x/gi, '').replace(/\s+/g, '');
    if (!compact) return { ok: true, bytes: new Uint8Array(0) };
    if (!/^[0-9a-fA-F]+$/.test(compact) || compact.length % 2 !== 0) return { ok: false, bytes: null };
    const bytes = new Uint8Array(compact.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(compact.slice(i * 2, i * 2 + 2), 16);
    return { ok: true, bytes };
  }

  /* 在字节数组中查找非重叠字节序列（普通查找 fold 时仅折叠 ASCII 字母）。 */
  function collectByteMatches(bytes, needle, fold, matches, label) {
    for (let i = 0; i <= bytes.length - needle.length; ) {
      let matched = true;
      for (let j = 0; j < needle.length; j += 1) {
        const hay = fold ? lowerAscii(bytes[i + j]) : bytes[i + j];
        const pin = fold ? lowerAscii(needle[j]) : needle[j];
        if (hay !== pin) {
          matched = false;
          break;
        }
      }
      if (matched) {
        matches.push({ start: i, end: i + needle.length, text: label });
        if (matches.length >= 20000) return matches;
        i += needle.length;
      } else {
        i += 1;
      }
    }
    return matches;
  }

  function utf8CodePointLength(codePoint) {
    if (codePoint <= 0x7f) return 1;
    if (codePoint <= 0x7ff) return 2;
    if (codePoint <= 0xffff) return 3;
    return 4;
  }

  /* 文本视图 HEX 模式：把关键字按 UTF-8 字节匹配，并映射回文本字符下标。 */
  function findHexMatchesInText(text, needle) {
    const result = [];
    if (!text || !needle || !needle.length) return result;
    const bytes = textToBytes(text);
    const byteMatches = collectByteMatches(bytes, needle, false, [], '');
    if (!byteMatches.length) return result;
    const byteToChar = new Int32Array(bytes.length + 1).fill(-1);
    let bytePos = 0;
    let charPos = 0;
    for (const ch of text) {
      byteToChar[bytePos] = charPos;
      bytePos += utf8CodePointLength(ch.codePointAt(0));
      charPos += ch.length;
    }
    byteToChar[bytePos] = charPos;
    for (const item of byteMatches) {
      const from = byteToChar[item.start];
      const to = byteToChar[item.end];
      if (from >= 0 && to >= 0) result.push({ fromIndex: from, toIndex: to });
    }
    return result;
  }

  /* Hex 视图搜索：HEX 模式按解析后的字节序列精确匹配；普通模式按 UTF-8 字节
     （不区分大小写时仅折叠 ASCII 字母）；正则搜索在 UTF-8 解码文本上匹配并
     按增量字节偏移映射回字节区间。 */
  function findMatchesInHex(bytes, query, regex, caseSensitive, hexMode) {
    const matches = [];
    if (!bytes || !query) return { matches, invalid: false, invalidKind: '', pattern: '' };
    if (hexMode) {
      const parsed = parseHexQuery(query);
      if (!parsed.ok) return { matches, invalid: true, invalidKind: 'hex', pattern: '' };
      if (!parsed.bytes.length) return { matches, invalid: false, invalidKind: '', pattern: query };
      collectByteMatches(bytes, parsed.bytes, false, matches, query);
      return { matches, invalid: false, invalidKind: '', pattern: query };
    }
    if (regex) {
      try {
        new RegExp(query, caseSensitive ? 'g' : 'gi');
      } catch (err) {
        return { matches, invalid: true, invalidKind: 'regex', pattern: '' };
      }
      let text = '';
      try {
        text = HEX_TEXT_DECODER ? HEX_TEXT_DECODER.decode(bytes) : '';
      } catch (err) {
        text = '';
      }
      const re = new RegExp(query, caseSensitive ? 'g' : 'gi');
      let match = re.exec(text);
      let lastChar = 0;
      let lastByte = 0;
      while (match !== null) {
        if (!match[0].length) {
          re.lastIndex += 1;
          match = re.exec(text);
          continue;
        }
        lastByte += utf8ByteLength(text.slice(lastChar, match.index));
        const start = lastByte;
        const length = utf8ByteLength(match[0]);
        lastByte += length;
        lastChar = match.index + match[0].length;
        if (start + length <= bytes.length) {
          matches.push({ start, end: start + length, text: match[0] });
          if (matches.length >= 20000) break;
        }
        match = re.exec(text);
      }
      return { matches, invalid: false, invalidKind: '', pattern: query };
    }
    const needle = textToBytes(query);
    if (!needle.length) return { matches, invalid: false, invalidKind: '', pattern: query };
    collectByteMatches(bytes, needle, !caseSensitive, matches, query);
    return { matches, invalid: false, invalidKind: '', pattern: query };
  }

  function updateFindCount() {
    const f = state.find;
    if (!dom.findCount) return;
    dom.findCount.classList.toggle('is-error', Boolean(f.invalid));
    if (f.invalid) {
      dom.findCount.textContent = i18n.t(f.invalidKind === 'hex' ? 'editor.hexSearchInvalid' : 'editor.regexInvalid');
      return;
    }
    if (!f.query) {
      dom.findCount.textContent = '';
      return;
    }
    if (!f.matches.length) {
      dom.findCount.textContent = i18n.t('editor.findNone');
      return;
    }
    dom.findCount.textContent = `${f.index >= 0 ? f.index + 1 : 0} / ${f.matches.length}`;
  }

  function activateFindMatch(scroll) {
    const f = state.find;
    if (state.hex.on) {
      // Hex 视图搜索时自动取消鼠标字节选中，避免与查找高亮叠加。
      clearHexSelection();
      const item = f.matches[f.index];
      if (item && scroll && dom.hex) {
        const rowHeight = state.hex.rowHeight || hexRowHeight();
        const row = Math.floor(item.start / HEX_BYTES_PER_ROW);
        const top = row * rowHeight;
        const viewHeight = dom.hex.clientHeight || 0;
        if (top < dom.hex.scrollTop || top + rowHeight > dom.hex.scrollTop + viewHeight) {
          dom.hex.scrollTop = Math.max(0, top - Math.floor((viewHeight - rowHeight) / 2));
        }
        state.hex.savedScrollTop = dom.hex.scrollTop;
        renderHexRows(true);
      } else {
        refreshHexHighlights();
      }
      updateFindCount();
      renderStatus();
      return;
    }
    if (f.activeMarker) {
      f.activeMarker.clear();
      f.activeMarker = null;
    }
    const item = f.matches[f.index];
    if (!item || !state.cm) {
      updateFindCount();
      return;
    }
    f.activeMarker = state.cm.markText(item.from, item.to, { className: 'cm-find-active' });
    if (scroll) {
      state.cm.setSelection(item.from, item.to);
      state.cm.scrollIntoView({ from: item.from, to: item.to }, 60);
    }
    updateFindCount();
  }

  /* 重新计算全部命中并刷新高亮 / 计数（默认把视图带到光标之后的第一处命中）。 */
  function refreshFind() {
    const f = state.find;
    f.matches = [];
    f.index = -1;
    f.invalid = false;
    f.invalidKind = '';
    clearFindMarkers();
    const cm = state.cm;
    const query = String(f.query || '');
    if (!cm || !query) {
      updateFindCount();
      if (state.hex.on) refreshHexHighlights();
      return;
    }
    if (state.hex.on) {
      // 输入搜索内容时自动取消当前鼠标选中（打开查找时已取其文本作为初始关键词）。
      clearHexSelection();
      const result = findMatchesInHex(state.hex.bytes, query, f.regex, f.caseSensitive, f.hexMode);
      if (result.invalid) {
        f.invalid = true;
        f.invalidKind = result.invalidKind || 'regex';
        updateFindCount();
        refreshHexHighlights();
        return;
      }
      f.pattern = result.pattern || query;
      f.matches = result.matches;
      if (f.matches.length) {
        const anchor = state.hex.selection.anchor >= 0 ? state.hex.selection.anchor : 0;
        const nextIndex = f.matches.findIndex((item) => item.start >= anchor);
        f.index = nextIndex >= 0 ? nextIndex : 0;
        activateFindMatch(true);
      } else {
        updateFindCount();
        refreshHexHighlights();
      }
      return;
    }
    const text = cm.getValue('\n');
    const cmp = (window.CodeMirror && window.CodeMirror.cmpPos) || null;
    const cursor = cm.getCursor();
    if (f.hexMode) {
      const parsed = parseHexQuery(query);
      if (!parsed.ok) {
        f.invalid = true;
        f.invalidKind = 'hex';
        updateFindCount();
        return;
      }
      f.pattern = query;
      const hexMatches = findHexMatchesInText(text, parsed.bytes);
      for (const item of hexMatches) {
        const from = cm.posFromIndex(item.fromIndex);
        const to = cm.posFromIndex(item.toIndex);
        f.matches.push({ from, to, text: text.slice(item.fromIndex, item.toIndex) });
        if (f.index < 0 && (!cmp || cmp(from, cursor) >= 0)) f.index = f.matches.length - 1;
      }
      if (f.matches.length && f.index < 0) f.index = 0;
      f.markers = f.matches.map((item) => cm.markText(item.from, item.to, { className: 'cm-find-match' }));
      if (f.index >= 0) activateFindMatch(true);
      else updateFindCount();
      return;
    }
    const source = f.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      // 先验证正则合法性（非法时只提示，不阻塞输入）。
      new RegExp(source, f.caseSensitive ? 'g' : 'gi');
    } catch (err) {
      f.invalid = true;
      f.invalidKind = 'regex';
      updateFindCount();
      return;
    }
    f.pattern = source;
    const re = new RegExp(source, f.caseSensitive ? 'g' : 'gi');
    let match = re.exec(text);
    while (match !== null) {
      if (!match[0].length) {
        re.lastIndex += 1;
      } else {
        const from = cm.posFromIndex(match.index);
        const to = cm.posFromIndex(match.index + match[0].length);
        f.matches.push({ from, to, text: match[0] });
        if (f.index < 0 && (!cmp || cmp(from, cursor) >= 0)) f.index = f.matches.length - 1;
        if (f.matches.length >= 20000) break;
      }
      match = re.exec(text);
    }
    if (f.matches.length && f.index < 0) f.index = 0;
    f.markers = f.matches.map((item) => cm.markText(item.from, item.to, { className: 'cm-find-match' }));
    if (f.index >= 0) activateFindMatch(true);
    else updateFindCount();
  }

  function scheduleFindRefresh() {
    const f = state.find;
    if (!f.visible) return;
    if (f.timer) clearTimeout(f.timer);
    f.timer = setTimeout(() => {
      f.timer = null;
      refreshFind();
    }, 180);
  }

  function findStep(direction) {
    const f = state.find;
    if (!f.visible) {
      openFind(false);
      return;
    }
    if (!f.matches.length && !f.invalid) refreshFind();
    if (!f.matches.length) return;
    if (f.index < 0) f.index = direction > 0 ? 0 : f.matches.length - 1;
    else f.index = (f.index + direction + f.matches.length) % f.matches.length;
    activateFindMatch(true);
  }

  function replacementForMatch(item) {
    const f = state.find;
    if (!f.regex) return f.replace;
    try {
      const single = new RegExp(f.pattern, f.caseSensitive ? '' : 'i');
      return item.text.replace(single, f.replace);
    } catch (err) {
      return f.replace;
    }
  }

  function replaceOne() {
    const f = state.find;
    if (!state.cm || state.hex.on) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    if (!f.matches.length && !f.invalid) refreshFind();
    if (!f.matches.length) return;
    if (f.index < 0) f.index = 0;
    const item = f.matches[f.index];
    const next = replacementForMatch(item);
    state.cm.replaceRange(next, item.from, item.to);
    refreshFind();
  }

  function replaceAll() {
    const f = state.find;
    if (!state.cm || state.hex.on) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    if (!f.matches.length && !f.invalid) refreshFind();
    const items = f.matches.slice();
    if (!items.length) return;
    const replacements = items.map((item) => replacementForMatch(item));
    // 从后往前替换，避免前面的改动影响后面命中的位置。
    state.cm.operation(() => {
      for (let i = items.length - 1; i >= 0; i -= 1) {
        state.cm.replaceRange(replacements[i], items[i].from, items[i].to);
      }
    });
    syncDirty();
    refreshFind();
    setStatus(i18n.t('editor.replacedAll', { count: items.length }), 'is-success');
  }

  function openFind(focusReplace) {
    if (!state.cm) return;
    const f = state.find;
    f.visible = true;
    dom.find.hidden = false;
    // 有单行选区时用它作为初始关键词（Word 的习惯）。
    const selection = state.hex.on ? hexSelectedText() : state.cm.getSelection();
    if (selection && !selection.includes('\n')) {
      f.query = selection;
      dom.findInput.value = selection;
    }
    // Hex 视图打开查找即自动取消当前鼠标字节选中。
    if (state.hex.on) clearHexSelection();
    refreshFind();
    const target = focusReplace ? dom.replaceInput : dom.findInput;
    target.focus();
    target.select();
    // 面板显隐改变了编辑器可用高度：下一帧让 CodeMirror / Hex 视图重新测量。
    requestAnimationFrame(() => {
      if (state.cm) state.cm.refresh();
      if (state.hex.on) requestHexRender(true);
    });
  }

  function closeFind() {
    const f = state.find;
    f.visible = false;
    if (f.timer) {
      clearTimeout(f.timer);
      f.timer = null;
    }
    clearFindMarkers();
    f.matches = [];
    f.index = -1;
    f.invalid = false;
    f.invalidKind = '';
    updateFindCount();
    if (state.hex.on) refreshHexHighlights();
    if (dom.find) dom.find.hidden = true;
    if (state.hex.on && dom.hex) dom.hex.focus();
    else if (state.cm) state.cm.focus();
    requestAnimationFrame(() => {
      if (state.cm) state.cm.refresh();
      if (state.hex.on) requestHexRender(true);
    });
  }

  /* 二进制文件按只读方式呈现：禁用保存 / 另存为 / 从 VS Code 打开 / 下载，
     避免把有损解码后的文本写回或导出。 */
  function applyReadOnlyState() {
    if (state.cm) state.cm.setOption('readOnly', state.readOnly);
    for (const button of [dom.save, dom.saveAs, dom.openVSCode, dom.download]) {
      if (button) button.disabled = state.readOnly;
    }
    for (const button of [dom.replaceOne, dom.replaceAll]) {
      if (button) button.disabled = state.readOnly || state.hex.on;
    }
    for (const button of [dom.undo, dom.redo]) {
      if (button) button.disabled = state.readOnly || state.hex.on;
    }
    updateToggleTips();
  }

  /* 读取当前文件：maxBytes 给定时只读前 N 字节（大文件预览）；远端显示实时进度条。 */
  async function readCurrentFile(maxBytes) {
    const rawLimit = Number(maxBytes);
    const payload =
      Number.isFinite(rawLimit) && rawLimit > 0 ? { maxBytes: Math.floor(rawLimit) } : undefined;
    if (state.local) return window.ships.fileEditor.read(payload);
    showProgress();
    try {
      return await window.ships.fileEditor.read(payload);
    } finally {
      hideProgress();
    }
  }

  function applyLoadedMeta(read, requestedLimit) {
    const sep = detectSeparator(read.content);
    state.separator = sep.separator;
    state.separatorLabel = sep.label;
    state.original = normalize(read.content);
    const total = Number(read.size) || 0;
    state.totalBytes = total;
    state.sizeBytes = total;
    const bytesRead = Number(read.bytesRead);
    state.loadedBytes = Number.isFinite(bytesRead) ? bytesRead : state.original.length;
    state.truncated = Boolean(read.truncated);
    const limit = Number(requestedLimit);
    state.previewLimit = state.truncated
      ? Number.isFinite(limit) && limit > 0
        ? Math.floor(limit)
        : state.loadedBytes
      : 0;
    state.binary = Boolean(read.binary);
    state.readOnly = Boolean(state.binary || state.truncated);
    state.dirty = false;
    state.dirtySent = true;
    state.lastBackupContent = '';
  }

  function loadErrorMessage(read) {
    const code = (read && read.error) || 'read';
    if (code === 'too-large') return i18n.t('editor.openLocalTooLarge');
    return i18n.t('editor.loadFailed', { error: code });
  }

  /* 读取 / 加载更多期间：清空内容区并把编辑器锁为只读（进度条工作中不允许编辑）。
     返回快照，读取失败时据此恢复原来的内容与只读状态。 */
  function beginLoadingIntoEditor(keepHex) {
    const previous = {
      content: state.cm.getValue('\n'),
      readOnly: state.readOnly,
      previewOn: state.previewOn,
    };
    if (state.previewTimer) {
      clearTimeout(state.previewTimer);
      state.previewTimer = null;
    }
    state.loadingIntoExisting = true;
    try {
      state.cm.setValue('');
    } finally {
      state.loadingIntoExisting = false;
    }
    state.readOnly = true;
    applyReadOnlyState();
    if (state.previewOn && dom.previewPane) dom.previewPane.innerHTML = '';
    if (keepHex && state.hex.on) {
      const h = state.hex;
      h.bytes = null;
      h.renderedStart = -1;
      h.renderedEnd = -1;
      h.visibleCells = [];
      clearHexContent();
      if (h.contentEl) h.contentEl.style.height = '';
    }
    renderStatus();
    return previous;
  }

  function restoreEditorAfterFailedLoad(previous) {
    if (!previous || !state.cm) return;
    state.readOnly = previous.readOnly;
    state.loadingIntoExisting = true;
    try {
      state.cm.setValue(previous.content);
    } finally {
      state.loadingIntoExisting = false;
    }
    applyReadOnlyState();
    if (previous.previewOn) renderPreview();
    if (state.find.visible) refreshFind();
    renderStatus();
  }

  /* 用新的预览 / 完整内容重置现有编辑器（保留窗口，重置内容 / 撤销历史 / 滚动）。 */
  async function loadIntoExistingEditor(limit, options) {
    if (!state.cm) return false;
    const opts = options || {};
    let requested = Number(limit);
    if (!Number.isFinite(requested) || requested < 0) requested = 0;
    const keepHex = Boolean(opts.keepHex);
    if (state.hex.on && !keepHex) await setHexView(false);
    const previous = beginLoadingIntoEditor(keepHex);
    let read;
    try {
      read = await readCurrentFile(requested);
      if (!read || !read.ok) {
        setStatus(loadErrorMessage(read), 'is-error');
        restoreEditorAfterFailedLoad(previous);
        return false;
      }
      // 完整加载时若文件已增长到 > 30MiB，退回默认 2MiB 预览（> 30MiB 不完整加载）。
      if (requested === 0 && !read.truncated && Number(read.size) > FULL_LOAD_MAX_BYTES) {
        requested = PREVIEW_DEFAULT_BYTES;
        read = await readCurrentFile(requested);
        if (!read || !read.ok) {
          setStatus(loadErrorMessage(read), 'is-error');
          restoreEditorAfterFailedLoad(previous);
          return false;
        }
      }
    } catch (err) {
      setStatus(loadErrorMessage({ error: (err && err.message) || 'read' }), 'is-error');
      restoreEditorAfterFailedLoad(previous);
      return false;
    }
    applyLoadedMeta(read, requested > 0 ? requested : 0);
    clearBackups();
    state.cm.setValue(state.original);
    if (typeof state.cm.clearHistory === 'function') state.cm.clearHistory();
    state.cm.setOption('readOnly', state.readOnly);
    // 重置内容后同步清除主进程侧的未保存标记（例如 reload 放弃修改后）。
    state.dirty = false;
    state.dirtySent = true;
    try {
      window.ships.fileEditor.setDirty(false).catch(() => {});
    } catch (err) {
      /* ignore */
    }
    clearFindMarkers();
    applyReadOnlyState();
    if (state.previewOn) renderPreview();
    updatePreviewBar();
    updateToggleTips();
    if (keepHex && state.hex.on) await refreshHexBytes();
    if (state.find.visible) refreshFind();
    renderStatus();
    setStatus(readOnlyNotice());
    return true;
  }

  async function loadPreviewAtLimit(limit) {
    if (state.previewBusy) return;
    state.previewBusy = true;
    updatePreviewBar();
    try {
      await loadIntoExistingEditor(limit);
    } finally {
      state.previewBusy = false;
      updatePreviewBar();
    }
  }

  async function openOriginalInVSCode() {
    if (state.downloading) return;
    const api = window.ships && window.ships.fileEditor;
    if (!api || typeof api.openOriginalInVSCode !== 'function') return;
    state.downloading = true;
    updatePreviewBar();
    setStatus(i18n.t('editor.previewOpeningVscode'));
    const remote = !state.local;
    if (remote) showProgress();
    let result = null;
    try {
      result = await api.openOriginalInVSCode();
    } catch (err) {
      result = { ok: false, error: err.message };
    } finally {
      if (remote) hideProgress();
      state.downloading = false;
      updatePreviewBar();
    }
    if (result && result.ok) {
      setStatus(i18n.t('editor.openedVSCode', { path: result.path || state.path }), 'is-success');
    } else {
      setStatus(i18n.t('editor.downloadFailed', { error: (result && result.error) || 'error' }), 'is-error');
    }
  }

  async function handlePreviewFull() {
    if (state.previewBusy || state.downloading) return;
    if (Number(state.totalBytes) > FULL_LOAD_MAX_BYTES) {
      await openOriginalInVSCode();
      return;
    }
    await loadPreviewAtLimit(0);
  }

  async function loadFile() {
    setStatus(i18n.t('editor.loading'));
    const info = await window.ships.fileEditor.info();
    if (!info || !info.ok) {
      setStatus(i18n.t('editor.loadFailed', { error: 'info' }), 'is-error');
      return;
    }
    state.path = info.path || '';
    state.name = info.name || state.path.split('/').pop() || 'Untitled';
    state.reference = info.reference || state.path;
    state.local = Boolean(info.local);
    // 默认只读预览前 2MiB；≤ 2MiB 的文件会自然得到完整内容。
    const read = await readCurrentFile(PREVIEW_DEFAULT_BYTES);
    if (!read || !read.ok) {
      setStatus(loadErrorMessage(read), 'is-error');
      return;
    }
    applyLoadedMeta(read, PREVIEW_DEFAULT_BYTES);
    state.mode = modeForName(state.name);
    state.modeLabel = labelForMode(state.mode, state.name);
    try {
      await ensureMode(state.mode);
    } catch (err) {
      state.mode = '';
      state.modeLabel = i18n.t('editor.plainText');
    }
    resetHexState();
    createEditor(state.mode, state.original);
    notifyDirty();
    applyReadOnlyState();
    updatePreviewBar();
    // Markdown 文件默认打开预览（要求：打开 md 即可预览）；其他文件关闭预览。
    setPreview(isMarkdownFile());
    setStatus(readOnlyNotice());
    renderStatus();
    void checkRecovery();
  }

  async function save() {
    if (!state.cm || state.saving) return false;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return false;
    }
    state.saving = true;
    setStatus(i18n.t('editor.saving'));
    let result = null;
    try {
      result = await window.ships.fileEditor.save(serialize());
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    state.saving = false;
    if (result && result.ok) {
      state.original = state.cm.getValue('\n');
      state.sizeBytes = Number(result.bytes) || docByteLength();
      state.dirty = false;
      state.dirtySent = true;
      notifyDirty();
      clearBackups();
      setStatus('');
      renderStatus();
      return true;
    }
    setStatus(i18n.t('editor.saveFailed', { error: (result && result.error) || 'error' }), 'is-error');
    renderStatus();
    return false;
  }

  /* 模态输入框：通用（另存为远端路径 / 转到行共用），确认时调用当前 action。 */
  let modalAction = null;

  function openModal(config) {
    const options = config || {};
    dom.modalTitle.textContent = options.title || '';
    dom.modalInput.placeholder = options.placeholder || '';
    dom.modalInput.value = options.value || '';
    dom.modalCancel.textContent = i18n.t('editor.cancel');
    dom.modalConfirm.textContent = i18n.t('editor.confirm');
    modalAction = typeof options.onConfirm === 'function' ? options.onConfirm : null;
    dom.modal.hidden = false;
    dom.modalInput.focus();
    dom.modalInput.select();
  }

  function closeModal() {
    dom.modal.hidden = true;
    modalAction = null;
  }

  function saveAs() {
    if (!state.cm) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    // 本地文件：拉起系统保存面板（Finder 样式）选位置，不弹路径输入框。
    if (state.local) {
      void saveAsTo('');
      return;
    }
    openModal({
      title: i18n.t('editor.saveAsTitle'),
      placeholder: i18n.t('editor.saveAsPlaceholder'),
      value: state.path,
      onConfirm: (value) => saveAsTo(value),
    });
  }

  async function saveAsTo(nextPath) {
    if (!state.cm || state.saving) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    const value = state.local ? '' : String(nextPath || '').trim();
    if (!state.local && !value.startsWith('/')) {
      setStatus(i18n.t('editor.badPath'), 'is-error');
      return;
    }
    state.saving = true;
    setStatus(i18n.t('editor.saving'));
    let result = null;
    try {
      result = await window.ships.fileEditor.saveAs(value, serialize());
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    state.saving = false;
    if (result && result.canceled) {
      setStatus('');
      renderStatus();
      return;
    }
    if (result && result.ok) {
      const nextPath2 = state.local ? String(result.path || '') : value;
      state.path = nextPath2;
      state.name = nextPath2.split('/').pop() || nextPath2;
      state.mode = modeForName(state.name);
      state.modeLabel = labelForMode(state.mode, state.name);
      try {
        await ensureMode(state.mode);
        state.cm.setOption('mode', state.mode || null);
      } catch (err) {
        state.mode = '';
        state.cm.setOption('mode', null);
      }
      state.original = state.cm.getValue('\n');
      state.sizeBytes = Number(result.bytes) || docByteLength();
      state.dirty = false;
      state.dirtySent = true;
      notifyDirty();
      clearBackups();
      const info = await window.ships.fileEditor.info();
      if (info && info.ok) state.reference = info.reference || state.path;
      // 另存为 .md（或其他 Markdown 扩展名）后自动打开预览。
      setPreview(isMarkdownFile());
      applyLocale();
      setStatus('');
    } else {
      setStatus(i18n.t('editor.saveFailed', { error: (result && result.error) || 'error' }), 'is-error');
    }
    renderStatus();
  }

  async function openInVSCode() {
    if (!state.cm || state.saving || state.downloading) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    state.downloading = true;
    setStatus(i18n.t('editor.downloading'));
    let result = null;
    try {
      result = await window.ships.fileEditor.openVSCode({ content: serialize(), name: state.name });
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    state.downloading = false;
    if (result && result.ok) setStatus(i18n.t('editor.openedVSCode', { path: result.path }), 'is-success');
    else setStatus(i18n.t('editor.downloadFailed', { error: (result && result.error) || 'error' }), 'is-error');
  }

  async function downloadToLocal() {
    if (!state.cm || state.saving || state.downloading) return;
    if (state.readOnly) {
      setStatus(readOnlyNotice());
      return;
    }
    state.downloading = true;
    setStatus(i18n.t('editor.downloading'));
    let result = null;
    try {
      result = await window.ships.fileEditor.download({ content: serialize(), name: state.name });
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    state.downloading = false;
    if (result && result.ok) setStatus(i18n.t('editor.downloaded', { path: result.path }), 'is-success');
    else setStatus(i18n.t('editor.downloadFailed', { error: (result && result.error) || 'error' }), 'is-error');
  }

  async function reload() {
    if (!state.cm) return;
    if (state.dirty && !window.confirm(i18n.t('editor.reloadConfirm'))) return;
    const limit = state.truncated && state.previewLimit ? state.previewLimit : 0;
    await loadIntoExistingEditor(limit, { keepHex: true });
  }

  function setIconButton(button, icon, tipKey, iconSize) {
    if (!button) return;
    // 统一转成 currentColor，保证状态型按钮（Hex / 预览 / 行号等）的图标跟随文字变色。
    button.innerHTML = icon(iconSize || 17, true);
    button.setAttribute('data-tip', i18n.t(tipKey));
    button.setAttribute('aria-label', i18n.t(tipKey));
  }

  /* 状态型按钮（自动换行 / 预览 / 行号）的提示与高亮。 */
  function updateToggleTips() {
    if (dom.wrap) {
      const key = state.wrap ? 'editor.wrapOff' : 'editor.wrapOn';
      dom.wrap.setAttribute('data-tip', i18n.t(key));
      dom.wrap.setAttribute('aria-label', i18n.t(key));
      dom.wrap.style.color = state.wrap ? 'var(--color-accent)' : '';
    }
    if (dom.lines) {
      const key = state.lineNumbers ? 'editor.linesOff' : 'editor.linesOn';
      dom.lines.setAttribute('data-tip', i18n.t(key));
      dom.lines.setAttribute('aria-label', i18n.t(key));
      dom.lines.style.color = state.lineNumbers ? 'var(--color-accent)' : '';
    }
    if (dom.hexButton) {
      const key = state.hex.on ? 'editor.hexViewOff' : 'editor.hexViewOn';
      dom.hexButton.setAttribute('data-tip', i18n.t(key));
      dom.hexButton.setAttribute('aria-label', i18n.t(key));
      dom.hexButton.style.color = state.hex.on ? 'var(--color-accent)' : '';
      dom.hexButton.disabled = state.hex.loading;
    }
    if (dom.preview) {
      const key = state.previewOn ? 'editor.previewOn' : 'editor.previewOff';
      dom.preview.setAttribute('data-tip', i18n.t(key));
      dom.preview.setAttribute('aria-label', i18n.t(key));
      dom.preview.style.color = state.previewOn ? 'var(--color-accent)' : '';
      dom.preview.disabled = !isMarkdownFile();
    }
    if (dom.copyImage) {
      const enabled = state.previewOn && !state.readOnly;
      dom.copyImage.disabled = !enabled;
      dom.copyImage.style.opacity = enabled ? '' : '0.4';
    }
  }

  /* ------------------------------ 更多命令菜单 ------------------------------ */

  function closeMenu() {
    if (!dom.menu || dom.menu.hidden) return;
    dom.menu.hidden = true;
    dom.menu.innerHTML = '';
    document.removeEventListener('mousedown', onMenuDown, true);
    window.removeEventListener('blur', closeMenu);
    window.removeEventListener('resize', closeMenu);
  }

  function onMenuDown(event) {
    if (!dom.menu) return;
    if (dom.menu.contains(event.target) || (dom.more && dom.more.contains(event.target))) return;
    closeMenu();
  }

  function menuItems() {
    return [
      { label: i18n.t('editor.goToLine'), hint: '⌘L', run: goToLine },
      { separator: true },
      { label: i18n.t('editor.duplicateLine'), hint: '⌘D', run: duplicateLine },
      { label: i18n.t('editor.deleteLine'), hint: '⌘⇧K', run: deleteLine },
      { label: i18n.t('editor.moveLineUp'), hint: '⌥↑', run: () => moveLine(-1) },
      { label: i18n.t('editor.moveLineDown'), hint: '⌥↓', run: () => moveLine(1) },
      { label: i18n.t('editor.toggleComment'), hint: '⌘/', run: toggleComment },
      { label: i18n.t('editor.trimTrailing'), run: trimTrailingWhitespace },
      { separator: true },
      { label: i18n.t('editor.indent2'), run: () => setTabSize(2) },
      { label: i18n.t('editor.indent4'), run: () => setTabSize(4) },
      {
        label: i18n.t(state.lineNumbers ? 'editor.linesOff' : 'editor.linesOn'),
        run: () => setLineNumbers(!state.lineNumbers),
      },
      { separator: true },
      { label: i18n.t('editor.resetDefaults'), run: resetEditorSettings },
    ];
  }

  function openMenu() {
    if (!dom.menu || !dom.more) return;
    dom.menu.innerHTML = '';
    for (const item of menuItems()) {
      if (item.separator) {
        dom.menu.appendChild(el('div', { class: 'editor-menu-sep' }));
        continue;
      }
      const button = el('button', { class: 'editor-menu-item', type: 'button' });
      button.appendChild(el('span', {}, item.label));
      if (item.hint) button.appendChild(el('span', { class: 'editor-menu-hint' }, item.hint));
      button.addEventListener('click', () => {
        closeMenu();
        item.run();
      });
      dom.menu.appendChild(button);
    }
    dom.menu.hidden = false;
    const rect = dom.more.getBoundingClientRect();
    const width = dom.menu.offsetWidth;
    const left = Math.max(6, Math.min(rect.right - width, window.innerWidth - width - 6));
    dom.menu.style.left = `${left}px`;
    dom.menu.style.top = `${rect.bottom + 4}px`;
    document.addEventListener('mousedown', onMenuDown, true);
    window.addEventListener('blur', closeMenu);
    window.addEventListener('resize', closeMenu);
  }

  /* 同步查找面板里 HEX 模式开关的文案 / 状态与输入框占位符。 */
  function updateFindHexUi() {
    if (dom.findHex) {
      dom.findHex.setAttribute('aria-pressed', String(state.find.hexMode));
      dom.findHex.setAttribute('data-tip', i18n.t('editor.hexSearch'));
      dom.findHex.setAttribute('aria-label', i18n.t('editor.hexSearch'));
    }
    if (dom.findRegex) dom.findRegex.setAttribute('aria-pressed', String(state.find.regex));
    if (dom.findInput) dom.findInput.placeholder = state.find.hexMode ? '4D 48' : i18n.t('editor.findLabel');
  }

  let dropOverlay = null;

  function applyLocale() {
    if (dropOverlay) dropOverlay.textContent = i18n.t('editor.dropOpenHint');
    setIconButton(dom.open, Icons.folder, 'editor.openLocal');
    setIconButton(dom.save, Icons.save, 'editor.save');
    setIconButton(dom.saveAs, Icons.saveAs, 'editor.saveAs');
    setIconButton(dom.openVSCode, Icons.code, 'editor.openVSCode');
    setIconButton(dom.download, Icons.download, 'editor.download');
    setIconButton(dom.reload, Icons.refresh, 'editor.reload');
    setIconButton(dom.undo, Icons.undo, 'editor.undo');
    setIconButton(dom.redo, Icons.redo, 'editor.redo');
    setIconButton(dom.preview, Icons.eye, 'editor.preview');
    setIconButton(dom.hexButton, Icons.hex, 'editor.hexViewOn');
    setIconButton(dom.lines, Icons.hash, 'editor.linesOff');
    setIconButton(dom.wrap, Icons.wrap, 'editor.wrapOn');
    setIconButton(dom.copyImage, Icons.image, 'editor.copyImage');
    if (dom.fontSmaller) {
      dom.fontSmaller.setAttribute('data-tip', i18n.t('editor.fontSmaller'));
      dom.fontSmaller.setAttribute('aria-label', i18n.t('editor.fontSmaller'));
    }
    if (dom.fontBigger) {
      dom.fontBigger.setAttribute('data-tip', i18n.t('editor.fontBigger'));
      dom.fontBigger.setAttribute('aria-label', i18n.t('editor.fontBigger'));
    }
    setIconButton(dom.more, Icons.chevronDown, 'editor.more');
    updateToggleTips();
    updatePreviewBar();
    if (dom.findInput) dom.findInput.setAttribute('aria-label', i18n.t('editor.findLabel'));
    if (dom.replaceInput) {
      dom.replaceInput.setAttribute('aria-label', i18n.t('editor.replaceLabel'));
      dom.replaceInput.placeholder = i18n.t('editor.replaceLabel');
    }
    setIconButton(dom.findPrev, Icons.chevronUp, 'editor.findPrev', 14);
    setIconButton(dom.findNext, Icons.chevronDown, 'editor.findNext', 14);
    setIconButton(dom.findClose, Icons.x, 'editor.findClose', 14);
    setIconButton(dom.findCase, Icons.caseSensitive, 'editor.caseSensitive', 14);
    if (dom.findRegex) {
      dom.findRegex.setAttribute('data-tip', i18n.t('editor.regex'));
      dom.findRegex.setAttribute('aria-label', i18n.t('editor.regex'));
    }
    updateFindHexUi();
    if (dom.replaceOne) dom.replaceOne.textContent = i18n.t('editor.replaceOne');
    if (dom.replaceAll) dom.replaceAll.textContent = i18n.t('editor.replaceAll');
    if (dom.imageTitle) dom.imageTitle.textContent = i18n.t('editor.imageExport');
    if (dom.imageWidthLabel) dom.imageWidthLabel.textContent = i18n.t('editor.imageWidth');
    if (dom.imageDpiLabel) dom.imageDpiLabel.textContent = i18n.t('editor.imageDpi');
    if (dom.imagePaddingLabel) dom.imagePaddingLabel.textContent = i18n.t('editor.imagePadding');
    if (dom.imageHint) dom.imageHint.textContent = i18n.t('editor.imageHint');
    if (dom.imageClose) dom.imageClose.textContent = i18n.t('editor.imageClose');
    if (dom.imageDownload) dom.imageDownload.textContent = i18n.t('editor.imageDownload');
    if (dom.imageCopy) dom.imageCopy.textContent = i18n.t('editor.imageCopy');
    state.modeLabel = labelForMode(state.mode, state.name);
    renderStatus();
    updateFindCount();
    // 读取进行中切换语言：进度文案跟着刷新。
    if (state.progress.active) {
      updateProgress({ transferred: state.progress.transferred, total: state.progress.total });
    }
  }

  /* ------------------------------ 编辑区右键菜单 ------------------------------
     文本视图：撤销 / 重做 / 剪切 / 复制 / 粘贴 / 全选 / 查找 / 复制为 HEX / 切换 Hex 视图；
     Hex 视图：复制（UTF-8 文本）/ 复制为 HEX / 全选 / 查找 / 切换文本视图。 */
  let contextMenuEl = null;

  function closeEditorContextMenu() {
    if (!contextMenuEl) return;
    contextMenuEl.remove();
    contextMenuEl = null;
    document.removeEventListener('mousedown', onEditorContextMenuDown, true);
    window.removeEventListener('blur', closeEditorContextMenu);
    window.removeEventListener('resize', closeEditorContextMenu);
  }

  function onEditorContextMenuDown(event) {
    if (contextMenuEl && !contextMenuEl.contains(event.target)) closeEditorContextMenu();
  }

  function bytesToHexText(bytes, start, end) {
    const parts = [];
    const from = Math.max(0, start);
    const to = Math.min(bytes.length - 1, end);
    for (let i = from; i <= to; i += 1) parts.push(bytes[i].toString(16).padStart(2, '0').toUpperCase());
    return parts.join(' ');
  }

  async function copyTextToClipboard(text, successKey) {
    if (!text) return false;
    if (!window.ships.fileEditor || typeof window.ships.fileEditor.copyText !== 'function') {
      setStatus(i18n.t('editor.copyFailed'), 'is-error');
      return false;
    }
    let result = null;
    try {
      result = await window.ships.fileEditor.copyText(text);
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    if (result && result.ok) {
      setStatus(i18n.t(successKey || 'editor.copied'), 'is-success');
      return true;
    }
    setStatus(i18n.t('editor.copyFailed'), 'is-error');
    return false;
  }

  function copyTextSelection() {
    if (!state.cm || state.hex.on) return;
    const text = state.cm.getSelection();
    if (text) void copyTextToClipboard(text);
  }

  async function cutTextSelection() {
    if (!state.cm || state.readOnly || state.hex.on) return;
    const text = state.cm.getSelection();
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok && state.cm && !state.hex.on) state.cm.replaceSelection('');
  }

  async function pasteIntoEditor() {
    if (!state.cm || state.readOnly || state.hex.on) return;
    if (!window.ships.fileEditor || typeof window.ships.fileEditor.pasteText !== 'function') return;
    let text = '';
    try {
      const result = await window.ships.fileEditor.pasteText();
      text = result && result.ok ? String(result.text || '') : '';
    } catch (err) {
      text = '';
    }
    if (!text || !state.cm || state.hex.on) return;
    state.cm.replaceSelection(text, 'end');
    state.cm.focus();
  }

  function selectAllText() {
    if (!state.cm || state.hex.on) return;
    const lastLine = state.cm.lastLine();
    state.cm.setSelection({ line: 0, ch: 0 }, { line: lastLine, ch: state.cm.getLine(lastLine).length });
    state.cm.focus();
  }

  function selectAllHex() {
    const bytes = state.hex.bytes;
    if (!state.hex.on || !bytes || !bytes.length) return;
    state.hex.selection.anchor = 0;
    state.hex.selection.focus = bytes.length - 1;
    endHexSelection();
    refreshHexHighlights();
    renderStatus();
    if (dom.hex) dom.hex.focus();
  }

  function copyHexSelection() {
    if (!state.hex.on) return;
    const text = hexSelectedText();
    if (text) void copyTextToClipboard(text);
  }

  function copyHexSelectionAsHex() {
    if (!state.hex.on) return;
    const range = hexSelectionRange();
    if (!range || !state.hex.bytes) return;
    void copyTextToClipboard(bytesToHexText(state.hex.bytes, range.start, range.end), 'editor.copiedHex');
  }

  function copyTextSelectionAsHex() {
    if (!state.cm || state.hex.on) return;
    const selection = state.cm.getSelection();
    if (!selection) return;
    const bytes = textToBytes(selection);
    void copyTextToClipboard(bytesToHexText(bytes, 0, bytes.length - 1), 'editor.copiedHex');
  }

  /* 文本视图与 Hex 视图共用同一套右键菜单结构，当前不可用的功能置灰禁用。 */
  function buildEditorContextItems() {
    const cm = state.cm;
    const hexOn = state.hex.on;
    const bytes = state.hex.bytes;
    const hasSelection = hexOn
      ? Boolean(hexSelectionRange())
      : Boolean(!hexOn && cm && cm.somethingSelected());
    const canEdit = !hexOn && !state.readOnly && Boolean(cm);
    const canSelectAll = hexOn ? Boolean(bytes && bytes.length) : Boolean(cm);
    const items = [
      { label: i18n.t('editor.undo'), disabled: !canEdit, run: () => cm && cm.undo() },
      { label: i18n.t('editor.redo'), disabled: !canEdit, run: () => cm && cm.redo() },
      { separator: true },
      {
        label: i18n.t('editor.cut'),
        disabled: !canEdit || !hasSelection,
        run: () => void cutTextSelection(),
      },
      {
        label: i18n.t('editor.copy'),
        disabled: !hasSelection,
        run: hexOn ? copyHexSelection : copyTextSelection,
      },
      {
        label: i18n.t('editor.paste'),
        disabled: !canEdit,
        run: () => void pasteIntoEditor(),
      },
      { separator: true },
      {
        label: i18n.t('editor.selectAll'),
        disabled: !canSelectAll,
        run: hexOn ? selectAllHex : selectAllText,
      },
      { label: i18n.t('editor.findAction'), run: () => openFind(false) },
      {
        label: i18n.t(state.wrap ? 'editor.wrapOff' : 'editor.wrapOn'),
        run: toggleWordWrap,
      },
      { separator: true },
      {
        label: i18n.t('editor.copyAsHex'),
        disabled: !hasSelection,
        run: hexOn ? copyHexSelectionAsHex : copyTextSelectionAsHex,
      },
      {
        label: i18n.t(hexOn ? 'editor.hexViewOff' : 'editor.hexViewOn'),
        run: () => void setHexView(!hexOn),
      },
    ];
    return items;
  }

  function openEditorContextMenu(x, y, items) {
    closeEditorContextMenu();
    closeMenu();
    const menu = el('div', { class: 'fm-menu editor-context-menu' });
    for (const item of items) {
      if (item.separator) {
        menu.appendChild(el('div', { class: 'editor-menu-sep' }));
        continue;
      }
      const button = el('button', { class: 'fm-menu-item', type: 'button' });
      button.appendChild(el('span', {}, item.label));
      if (item.disabled) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
      } else {
        button.addEventListener('click', () => {
          const run = item.run;
          closeEditorContextMenu();
          if (typeof run === 'function') run();
        });
      }
      menu.appendChild(button);
    }
    document.body.appendChild(menu);
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const margin = 8;
    menu.style.left = `${Math.max(margin, Math.min(x, window.innerWidth - width - margin))}px`;
    menu.style.top = `${Math.max(margin, Math.min(y, window.innerHeight - height - margin))}px`;
    contextMenuEl = menu;
    document.addEventListener('mousedown', onEditorContextMenuDown, true);
    window.addEventListener('blur', closeEditorContextMenu);
    window.addEventListener('resize', closeEditorContextMenu);
  }

  function onEditorContextMenu(event) {
    if (!dom.host || !dom.host.contains(event.target)) return;
    event.preventDefault();
    if (state.hex.on && dom.hex && dom.hex.contains(event.target)) {
      const cellEl = event.target.closest ? event.target.closest('[data-hex-index]') : null;
      if (cellEl) {
        const index = Number(cellEl.dataset.hexIndex);
        const range = hexSelectionRange();
        if (Number.isFinite(index) && (!range || index < range.start || index > range.end)) {
          state.hex.selection.anchor = index;
          state.hex.selection.focus = index;
          endHexSelection();
          refreshHexHighlights();
          renderStatus();
        }
      }
    }
    openEditorContextMenu(event.clientX, event.clientY, buildEditorContextItems());
  }

  dom.open.addEventListener('click', () => openLocalFile());
  dom.save.addEventListener('click', () => save());
  dom.saveAs.addEventListener('click', () => saveAs());
  dom.openVSCode.addEventListener('click', () => openInVSCode());
  dom.download.addEventListener('click', () => downloadToLocal());
  dom.reload.addEventListener('click', () => reload());
  // 远端文件读取进度：主进程按块回传，实时刷新进度条。
  if (window.ships.fileEditor && typeof window.ships.fileEditor.onProgress === 'function') {
    window.ships.fileEditor.onProgress((payload) => updateProgress(payload));
  }
  // Cmd +/+/-/0（主进程路由过来）：只调整编辑器字号，不修改页面缩放因子。
  if (window.ships.fileEditor && typeof window.ships.fileEditor.onZoom === 'function') {
    window.ships.fileEditor.onZoom((direction) => {
      if (direction === 'in') zoomFont(1);
      else if (direction === 'out') zoomFont(-1);
      else if (direction === 'reset') resetFontSize();
    });
  }
  dom.undo.addEventListener('click', () => state.cm && state.cm.undo());
  dom.redo.addEventListener('click', () => state.cm && state.cm.redo());
  if (dom.more) dom.more.addEventListener('click', () => (dom.menu && dom.menu.hidden ? openMenu() : closeMenu()));
  if (dom.fontSmaller) dom.fontSmaller.addEventListener('click', () => zoomFont(-1));
  if (dom.fontBigger) dom.fontBigger.addEventListener('click', () => zoomFont(1));
  if (dom.copyImage) dom.copyImage.addEventListener('click', () => openImageExport());
  if (dom.hexButton) {
    dom.hexButton.addEventListener('click', () => {
      void setHexView(!state.hex.on);
    });
  }
  if (dom.host) dom.host.addEventListener('contextmenu', onEditorContextMenu);
  if (dom.hex) {
    dom.hex.addEventListener('mousedown', beginHexSelection);
    dom.hex.addEventListener('scroll', () => {
      state.hex.savedScrollTop = dom.hex.scrollTop;
      requestHexRender(false);
    });
    window.addEventListener('resize', () => requestHexRender(true));
    if (typeof ResizeObserver === 'function') {
      state.hex.resizeObserver = new ResizeObserver(() => requestHexRender(true));
      state.hex.resizeObserver.observe(dom.hex);
    }
  }
  if (dom.preview) {
    dom.preview.addEventListener('click', () => setPreview(!state.previewOn));
  }
  if (dom.lines) {
    dom.lines.addEventListener('click', () => setLineNumbers(!state.lineNumbers));
  }
  // 预览里的链接交给系统浏览器打开（不在应用内导航）。
  if (dom.previewPane) {
    dom.previewPane.addEventListener('click', (event) => {
      const link = event.target && event.target.closest ? event.target.closest('a') : null;
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute('href') || '';
      if (href && window.ships.openExternal) window.ships.openExternal(href);
    });
  }
  if (dom.wrap) dom.wrap.addEventListener('click', toggleWordWrap);
  if (dom.preview10) dom.preview10.addEventListener('click', () => void loadPreviewAtLimit(PREVIEW_10M_BYTES));
  if (dom.preview15) dom.preview15.addEventListener('click', () => void loadPreviewAtLimit(PREVIEW_15M_BYTES));
  if (dom.previewFull) dom.previewFull.addEventListener('click', () => void handlePreviewFull());

  /* 查找 / 替换面板交互 */
  if (dom.findInput) {
    dom.findInput.addEventListener('input', () => {
      state.find.query = dom.findInput.value;
      refreshFind();
    });
    dom.findInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        findStep(event.shiftKey ? -1 : 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeFind();
      }
    });
  }
  if (dom.replaceInput) {
    dom.replaceInput.addEventListener('input', () => {
      state.find.replace = dom.replaceInput.value;
    });
    dom.replaceInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        replaceOne();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeFind();
      }
    });
  }
  if (dom.findPrev) dom.findPrev.addEventListener('click', () => findStep(-1));
  if (dom.findNext) dom.findNext.addEventListener('click', () => findStep(1));
  if (dom.findClose) dom.findClose.addEventListener('click', closeFind);
  if (dom.findCase) {
    dom.findCase.addEventListener('click', () => {
      state.find.caseSensitive = !state.find.caseSensitive;
      dom.findCase.setAttribute('aria-pressed', String(state.find.caseSensitive));
      refreshFind();
    });
  }
  if (dom.findRegex) {
    dom.findRegex.addEventListener('click', () => {
      state.find.regex = !state.find.regex;
      if (state.find.regex) state.find.hexMode = false;
      updateFindHexUi();
      refreshFind();
    });
  }
  if (dom.findHex) {
    dom.findHex.addEventListener('click', () => {
      state.find.hexMode = !state.find.hexMode;
      if (state.find.hexMode) state.find.regex = false;
      updateFindHexUi();
      refreshFind();
    });
  }
  if (dom.replaceOne) dom.replaceOne.addEventListener('click', replaceOne);
  if (dom.replaceAll) dom.replaceAll.addEventListener('click', replaceAll);

  dom.modalCancel.addEventListener('click', closeModal);
  dom.modalConfirm.addEventListener('click', () => {
    const value = dom.modalInput.value;
    const action = modalAction;
    closeModal();
    if (action) action(value);
  });
  dom.modalInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      dom.modalConfirm.click();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
    }
  });
  dom.modal.addEventListener('mousedown', (event) => {
    if (event.target === dom.modal) closeModal();
  });
  if (dom.recoveryRestore) dom.recoveryRestore.addEventListener('click', () => restoreSelectedBackup());
  if (dom.recoveryDiscard) dom.recoveryDiscard.addEventListener('click', () => discardRecovery());
  if (dom.imageClose) dom.imageClose.addEventListener('click', () => closeImageExport());
  if (dom.imageDownload) dom.imageDownload.addEventListener('click', () => downloadImage());
  if (dom.imageCopy) dom.imageCopy.addEventListener('click', () => copyImageToClipboard());
  for (const input of [dom.imageWidth, dom.imageDpi, dom.imagePadding]) {
    if (input) input.addEventListener('input', scheduleImageRender);
  }
  if (dom.imageModal) {
    dom.imageModal.addEventListener('mousedown', (event) => {
      if (event.target === dom.imageModal) closeImageExport();
    });
  }

  /* 拖动本地文件到窗口任意位置：显示投放遮罩，松开后自动打开该文件。 */
  dropOverlay = el('div', { class: 'editor-drop-overlay' }, i18n.t('editor.dropOpenHint'));
  document.body.appendChild(dropOverlay);
  const fileDrop = window.ShipsFileDrop;
  let dropDepth = 0;
  const setDropActive = (active) => document.body.classList.toggle('editor-drop-active', active);
  document.addEventListener('dragenter', (event) => {
    if (!fileDrop || !fileDrop.hasFiles(event)) return;
    event.preventDefault();
    dropDepth += 1;
    setDropActive(true);
  });
  document.addEventListener('dragover', (event) => {
    if (!fileDrop || !fileDrop.hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (event) => {
    if (!fileDrop || !fileDrop.hasFiles(event)) return;
    dropDepth = Math.max(0, dropDepth - 1);
    if (!dropDepth) setDropActive(false);
  });
  document.addEventListener('drop', (event) => {
    if (!fileDrop || !fileDrop.hasFiles(event)) return;
    event.preventDefault();
    dropDepth = 0;
    setDropActive(false);
    const paths = fileDrop.collectPaths(event.dataTransfer);
    if (paths.length) void openDroppedLocalFile(paths[0]);
  });
  window.addEventListener('blur', () => {
    dropDepth = 0;
    setDropActive(false);
  });

  window.addEventListener('keydown', (event) => {
    const mod = event.metaKey || event.ctrlKey;
    const key = String(event.key || '').toLowerCase();
    if (event.key === 'Escape' && contextMenuEl) {
      event.preventDefault();
      closeEditorContextMenu();
      return;
    }
    // Command + F：打开查找（已打开时聚焦并全选关键词）；Command + G / Shift + G：下一个 / 上一个。
    if (mod && key === 'f') {
      event.preventDefault();
      openFind(false);
      return;
    }
    if (mod && key === 'g') {
      event.preventDefault();
      findStep(event.shiftKey ? -1 : 1);
      return;
    }
    if (event.key === 'Escape' && dom.imageModal && !dom.imageModal.hidden) {
      event.preventDefault();
      closeImageExport();
      return;
    }
    if (event.key === 'Escape' && state.find.visible && dom.modal.hidden) {
      event.preventDefault();
      closeFind();
      return;
    }
    if (event.key === 'Escape' && dom.menu && !dom.menu.hidden) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (!mod) return;
    if (key === 's') {
      event.preventDefault();
      if (event.shiftKey) saveAs();
      else save();
      return;
    }
    // Hex 视图只读：编辑类命令不生效（查找 / 字号缩放仍可用）。
    if (state.hex.on && (key === 'l' || key === 'd' || key === 'k' || key === '/')) return;
    // 编辑器命令：转到行 / 复制行 / 删除行 / 切换注释 / 字号缩放
    if (key === 'l' && !event.shiftKey) {
      event.preventDefault();
      goToLine();
      return;
    }
    if (key === 'd' && !event.shiftKey) {
      event.preventDefault();
      duplicateLine();
      return;
    }
    if (key === 'k' && event.shiftKey) {
      event.preventDefault();
      deleteLine();
      return;
    }
    if (key === '/') {
      event.preventDefault();
      toggleComment();
      return;
    }
    if (key === '=' || key === '+') {
      event.preventDefault();
      zoomFont(1);
      return;
    }
    if (key === '-') {
      event.preventDefault();
      zoomFont(-1);
      return;
    }
    if (key === '0') {
      event.preventDefault();
      resetFontSize();
    }
  });

  // 退出确认由主进程负责（见 window-manager 的 close 处理），这里只维护恢复副本定时器。
  async function boot() {
    let settings = null;
    try {
      settings = await window.ships.getSettings();
    } catch (err) {
      settings = null;
    }
    i18n.setLocale((settings && settings.locale) || 'zh');
    window.ShipsTheme.set({ theme: 'light', accent: (settings && settings.accent) || '#2e6bfc' });
    applyLocale();
    // 读取编辑器用户配置（<数据目录>/editor-settings.json），创建编辑器前应用。
    try {
      const stored = await window.ships.fileEditor.getSettings();
      applySettings(stored && stored.ok ? stored.settings : DEFAULT_SETTINGS);
    } catch (err) {
      applySettings(DEFAULT_SETTINGS);
    }
    await loadFile();
    applyLocale();
    startBackupTimer();
    if (window.ships.fileEditor && typeof window.ships.fileEditor.onSettingsChanged === 'function') {
      window.ships.fileEditor.onSettingsChanged((next) => applySettings(next));
    }
    window.ships.onSettingsChanged((next) => {
      i18n.setLocale((next && next.locale) || 'zh');
      window.ShipsTheme.set({ theme: 'light', accent: (next && next.accent) || '#2e6bfc' });
      applyLocale();
    });
  }

  boot().catch((err) => {
    setStatus(i18n.t('editor.loadFailed', { error: err.message }), 'is-error');
  });
})();
