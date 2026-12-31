'use strict';

(function registerEncodeTool() {
  const { Icons, el, section, segmented, createSelect } = window.ShipsUI;
  const i18n = window.ShipsI18n;

  i18n.extend({
    zh: {
      tools: { encode: '文本处理' },
      toolDesc: { encode: '文本编解码转换、二维码 / Data Matrix、行处理、文本统计' },
      textTools: {
        section: '文本处理',
        hint: '在左侧「字符串」框输入后，点击左侧输入框或用编解码分段开关选择方向与类型即可输出到右侧（二维码 / Data Matrix 以图像显示）；行处理直接改写左侧文本。',
        codec: '编解码',
        modeEncode: '编码',
        modeDecode: '解码',
        codecBase64: 'Base64',
        codecHex: '十六进制',
        codecUrl: 'URL',
        codecAscii: 'ASCII 十进制',
        codecQr: '二维码',
        codecDataMatrix: 'Data Matrix',
        lines: '行处理',
        lineDedupe: '去重',
        lineSortAsc: '升序',
        lineSortDesc: '降序',
        lineReverse: '反转',
        lineDropBlank: '去空行',
        lineTrim: '去首尾空格',
        lineTrimAll: '去空白行与首尾空格',
        stats: '统计',
        statLines: '行数',
        statChars: '字符数',
        statWords: '单词数',
        statBytes: '字节数',
        statUnique: '去重行',
      },
      encode: {
        hint: '左侧输入文本，点击下方按钮转换，结果显示在右侧高亮编辑器',
        invalid: '无法解码',
        textPlaceholder: '字符串：输入文本…',
        resultPlaceholder: '结果：转换结果会显示在这里…',
        qrCopy: '复制',
        qrDownload: '下载到本地',
        qrCopied: '已复制',
        qrCopyFailed: '复制失败',
        qrSaveFailed: '保存失败：{error}',
        qrTooLong: '内容过长，无法生成二维码',
        qrEc: '纠错等级',
        qrSize: '尺寸',
        qrVersion: '版本',
        qrVersionAuto: '自动',
        qrMargin: '边框',
        qrCode: '二维码',
        dataMatrix: 'Data Matrix',
        dmFormat: '形状',
        dmSquare: '方形',
        dmRectangle: '矩形',
        dmTooLong: '内容过长或版本过小',
      },
    },
    en: {
      tools: { encode: 'Text tools' },
      toolDesc: { encode: 'Text codecs, QR / Data Matrix, line tools, text statistics' },
      textTools: {
        section: 'Text tools',
        hint: 'Type in the left “Text” box, then click the left input or pick direction and type with the codec segments to write the result to the right (QR Code / Data Matrix show as an image). Line tools rewrite the left text in place.',
        codec: 'Codec',
        modeEncode: 'Encode',
        modeDecode: 'Decode',
        codecBase64: 'Base64',
        codecHex: 'Hex',
        codecUrl: 'URL',
        codecAscii: 'ASCII decimal',
        codecQr: 'QR Code',
        codecDataMatrix: 'Data Matrix',
        lines: 'Lines',
        lineDedupe: 'Dedupe',
        lineSortAsc: 'Sort ↑',
        lineSortDesc: 'Sort ↓',
        lineReverse: 'Reverse',
        lineDropBlank: 'Drop blanks',
        lineTrim: 'Trim spaces',
        lineTrimAll: 'Trim all',
        stats: 'Stats',
        statLines: 'Lines',
        statChars: 'Characters',
        statWords: 'Words',
        statBytes: 'Bytes',
        statUnique: 'Unique lines',
      },
      encode: {
        hint: 'Type on the left, click a button to convert; the result appears in the highlighted editor on the right',
        invalid: 'Invalid input',
        textPlaceholder: 'Text: type text…',
        resultPlaceholder: 'Result: the converted result appears here…',
        qrCopy: 'Copy',
        qrDownload: 'Download',
        qrCopied: 'Copied',
        qrCopyFailed: 'Copy failed',
        qrSaveFailed: 'Save failed: {error}',
        qrTooLong: 'Content is too long to encode as a QR code',
        qrEc: 'Error correction',
        qrSize: 'Size',
        qrVersion: 'Version',
        qrVersionAuto: 'Auto',
        qrMargin: 'Border',
        qrCode: 'QR Code',
        dataMatrix: 'Data Matrix',
        dmFormat: 'Shape',
        dmSquare: 'Square',
        dmRectangle: 'Rectangle',
        dmTooLong: 'Content too long or version too small',
      },
    },
  });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: false });

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(text) {
    const cleaned = text.trim().replace(/\s+/g, '');
    if (!cleaned) return new Uint8Array(0);
    try {
      const binary = atob(cleaned);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    } catch (err) {
      return null;
    }
  }

  function bytesToHex(bytes) {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
  }

  function hexToBytes(text) {
    const cleaned = text.replace(/0x/gi, '').replace(/[\s,:;-]/g, '');
    if (!cleaned) return new Uint8Array(0);
    if (cleaned.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(cleaned)) return null;
    const bytes = new Uint8Array(cleaned.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }

  function bytesToAscii(bytes) {
    return Array.from(bytes).join(' ');
  }

  function asciiToBytes(text) {
    const cleaned = text.trim();
    if (!cleaned) return new Uint8Array(0);
    const parts = cleaned.split(/[\s,]+/);
    const bytes = new Uint8Array(parts.length);
    for (let i = 0; i < parts.length; i++) {
      if (!/^\d{1,3}$/.test(parts[i])) return null;
      const value = Number(parts[i]);
      if (value > 255) return null;
      bytes[i] = value;
    }
    return bytes;
  }

  /* URL 编码：保留 URL 结构字符（`://` `/` `?` `=` `&` `#` `;` `,` `@` `+` `$` 等，见 `encodeURI`）
     与 `%`，只编码其余字符（空格 / 中文等），便于直接得到各应用可识别的可读 URL。 */
  function encodeUrl(text) {
    return encodeURI(String(text == null ? '' : text)).replace(/%25/g, '%');
  }

  /* URL 反转义（容错）：还原 %xx（含中文等多字节 UTF-8），保留 URL 结构。
     遇到非法转义（孤立 % / 非十六进制）不报错，先把非法 % 转义成 %25 再尽量还原。 */
  function decodeUrl(text) {
    const value = String(text == null ? '' : text);
    try {
      return decodeURIComponent(value);
    } catch (err) {
      try {
        return decodeURIComponent(value.replace(/%(?![0-9a-fA-F]{2})/g, '%25'));
      } catch (err2) {
        return value;
      }
    }
  }

  /* 右侧结果编辑器（CodeMirror）高亮：编解码输出用对应 token 模式，
     解码得到文本时自动识别 JSON / XML / CSS，否则使用通用文本高亮。 */
  function registerResultModes() {
    const CM = window.CodeMirror;
    if (!CM) return;
    const tokenMode = (rules) => ({
      startState() {
        return {};
      },
      copyState(state) {
        return state;
      },
      token(stream) {
        if (stream.eatSpace()) return null;
        for (const [pattern, style] of rules) {
          if (stream.match(pattern)) return style;
        }
        stream.next();
        return null;
      },
    });
    const defineTokenMode = (name, rules) => CM.defineMode(name, () => tokenMode(rules));
    defineTokenMode('encode-text', [
      [/^"(?:\\.|[^"\\])*"|^'(?:\\.|[^'\\])*'/, 'string'],
      [/^https?:\/\/[^\s]+/, 'string'],
      [/^%[0-9A-Fa-f]{2}/, 'keyword'],
      [/^-?\d+(?:\.\d+)?/, 'number'],
      [/^[{}\[\]:,;]/, 'bracket'],
    ]);
    defineTokenMode('encode-base64', [
      [/^[A-Za-z0-9+/]{4,}/, 'string'],
      [/^=+/, 'keyword'],
      [/^[^\s]/, 'variable'],
    ]);
    defineTokenMode('encode-hex', [
      [/^0x[0-9a-fA-F]{2}/, 'keyword'],
      [/^[0-9a-fA-F]{2}(?=\s|$)/, 'number'],
      [/^[^\s]/, 'variable'],
    ]);
    defineTokenMode('encode-ascii', [
      [/^\d+/, 'number'],
      [/^[^\s]/, 'variable'],
    ]);
    defineTokenMode('encode-url', [
      [/^[a-z][a-z0-9+.-]*:\/\//i, 'string'],
      [/^%[0-9A-Fa-f]{2}/, 'keyword'],
      [/^[?&#=]/, 'bracket'],
      [/^\d+/, 'number'],
      [/^[^\s]/, 'variable'],
    ]);
  }

  function detectTextMode(text) {
    const CM = window.CodeMirror;
    if (!CM) return 'encode-text';
    const value = String(text == null ? '' : text).trim();
    if (!value) return 'encode-text';
    if (/^[\[{]/.test(value) && CM.modes && CM.modes.javascript) {
      try {
        JSON.parse(value);
        return { name: 'javascript', json: true };
      } catch (err) {
        /* fall through */
      }
    }
    if (/^<[!?a-zA-Z]/.test(value) && CM.modes && CM.modes.xml) return 'xml';
    if (/^[.#]?[A-Za-z][\w-]*\s*\{[^}]*\}/.test(value) && CM.modes && CM.modes.css) return 'css';
    return 'encode-text';
  }

  // 二维码：实时生成（矢量 SVG）；「尺寸」参数只决定导出 PNG 的边长。
  const QR_ERROR_CORRECTION = 'M';

  const DM_SQUARE_VERSIONS = [
    '10x10', '12x12', '14x14', '16x16', '18x18', '20x20', '22x22', '24x24', '26x26',
    '32x32', '36x36', '40x40', '44x44', '48x48', '52x52', '64x64', '72x72', '80x80',
    '88x88', '96x96', '104x104', '120x120', '132x132', '144x144',
  ];
  const DM_RECT_VERSIONS = ['8x18', '8x32', '12x26', '12x36', '16x36', '16x48'];

  function dmVersionOptions(format) {
    const list = format === 'rectangle' ? DM_RECT_VERSIONS : DM_SQUARE_VERSIONS;
    return [
      { value: '', label: i18n.t('encode.qrVersionAuto') },
      ...list.map((value) => ({ value, label: value.replace('x', '×') })),
    ];
  }

  function svgToPngDataUrl(svg, size) {
    return new Promise((resolve, reject) => {
      // 显示用的 SVG 是 scalable（只有 viewBox、没有 width/height），直接作为图片加载时
      // 尺寸不确定（可能 onerror / 0×0）。复制一份并写死 width/height 再用。
      const clone = svg.cloneNode(true);
      clone.setAttribute('width', String(size));
      clone.setAttribute('height', String(size));
      const source = new XMLSerializer().serializeToString(clone);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(image, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      };
      image.onerror = () => reject(new Error('svg load failed'));
      image.src = url;
    });
  }

  function mount(container) {
    container.classList.add('encode-root');
    registerResultModes();

    const textInput = el('textarea', {
      class: 'field font-mono',
      rows: '10',
      spellcheck: 'false',
      placeholder: i18n.t('encode.textPlaceholder'),
    });

    // 右侧结果：支持高亮 / 换行的 CodeMirror 编辑器（无行号；不可用时回退为普通文本框）。
    const resultHost = el('div', { class: 'encode-result-editor is-empty' });
    let resultEditor = null;
    const fallbackOutput = el('textarea', {
      class: 'field font-mono encode-result-fallback',
      rows: '10',
      spellcheck: 'false',
      readonly: 'readonly',
      placeholder: i18n.t('encode.resultPlaceholder'),
    });
    if (window.CodeMirror) {
      resultEditor = window.CodeMirror(resultHost, {
        value: '',
        mode: 'encode-text',
        lineNumbers: false,
        lineWrapping: true,
        tabSize: 2,
        indentUnit: 2,
        spellcheck: false,
        readOnly: true,
      });
      // 点击 / 聚焦结果编辑器时不滚动外层 #content，避免工具标题被带着收起。
      const cmInput = resultEditor.display && resultEditor.display.input;
      if (cmInput && typeof cmInput.getField === 'function') {
        cmInput.focus = function focusResultEditor() {
          const field = cmInput.getField();
          if (!field || typeof field.focus !== 'function') return;
          try {
            field.focus({ preventScroll: true });
          } catch (err) {
            field.focus();
          }
        };
      }
      resultHost.appendChild(el('div', { class: 'encode-result-placeholder' }, i18n.t('encode.resultPlaceholder')));
      const syncPlaceholder = () => resultHost.classList.toggle('is-empty', !resultEditor.getValue());
      resultEditor.on('change', syncPlaceholder);
      syncPlaceholder();
    } else {
      resultHost.classList.remove('is-empty');
      resultHost.appendChild(fallbackOutput);
    }

    function setOutput(text, mode) {
      const value = String(text == null ? '' : text);
      if (resultEditor) {
        resultEditor.setOption('mode', mode || detectTextMode(value));
        resultEditor.setValue(value);
        resultEditor.clearHistory();
        resultEditor.refresh();
      } else {
        fallbackOutput.value = value;
      }
    }

    function setInputInvalid(invalid) {
      textInput.classList.toggle('invalid', Boolean(invalid));
    }

    let updateStats = () => {};

    /* 右侧结果区两种形态：文本结果编辑器 / 图像结果面板（二维码、Data Matrix）。
       图像面板与右侧文本框同高，选项在图像上方，图像占下方剩余区域。 */
    const mediaHost = el('div', { class: 'encode-media hidden' });
    const rightPane = el('div', { class: 'encode-right-pane' });
    rightPane.append(resultHost, mediaHost);
    let qrPane = null;
    let dmPane = null;

    function showMedia(kind) {
      const isImage = kind === 'qrcode' || kind === 'datamatrix';
      mediaHost.classList.toggle('hidden', !isImage);
      resultHost.classList.toggle('hidden', isImage);
      if (qrPane) qrPane.classList.toggle('hidden', kind !== 'qrcode');
      if (dmPane) dmPane.classList.toggle('hidden', kind !== 'datamatrix');
    }

    // 二维码：选项在上方、图像在下方。数据源固定为左侧「字符串」框内容。
    const params = { ec: QR_ERROR_CORRECTION, size: 1024, version: 0, margin: 1 };
    const qrBox = el('div', { class: 'encode-media-image' });
    const qrNote = el('div', { class: 'qr-note' }, '');
    const qrCopyBtn = el('button', { class: 'btn shrink-0', type: 'button' });
    qrCopyBtn.append(el('span', { class: 'inline-flex' }, Icons.copy(14)), el('span', {}, i18n.t('encode.qrCopy')));
    const qrDownloadBtn = el('button', { class: 'btn shrink-0', type: 'button' });
    qrDownloadBtn.append(
      el('span', { class: 'inline-flex' }, Icons.download(14)),
      el('span', {}, i18n.t('encode.qrDownload'))
    );
    qrCopyBtn.disabled = true;
    qrDownloadBtn.disabled = true;
    let currentQrSvg = null;
    let qrCopiedTimer = null;
    let qrText = '';

    function paramRow(label, control) {
      const row = el('div', { class: 'encode-media-option' });
      row.appendChild(el('span', {}, label));
      row.appendChild(control);
      return row;
    }

    const ecControl = segmented(
      ['L', 'M', 'Q', 'H'].map((value) => ({ value, label: value })),
      params.ec,
      (value) => {
        params.ec = value;
        renderQr(qrText);
      },
      { className: 'segment-compact' }
    );
    // 「尺寸」= 导出（复制 / 下载）PNG 的边长；预览自适应可用区域，故无需重绘。
    const sizeControl = createSelect({
      options: [256, 512, 1024, 2048].map((value) => ({ value, label: `${value}px` })),
      value: params.size,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        params.size = Number(value);
      },
    });
    const versionControl = createSelect({
      options: [
        { value: 0, label: i18n.t('encode.qrVersionAuto') },
        ...Array.from({ length: 40 }, (_v, i) => ({ value: i + 1, label: String(i + 1) })),
      ],
      value: params.version,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        params.version = Number(value);
        renderQr(qrText);
      },
    });

    const marginControl = createSelect({
      options: [0, 1, 2, 3, 4, 6, 8].map((value) => ({ value, label: String(value) })),
      value: params.margin,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        params.margin = Number(value);
        renderQr(qrText);
      },
    });

    const qrActions = el('div', { class: 'encode-media-actions' });
    qrActions.append(qrCopyBtn, qrDownloadBtn);
    const qrParams = el('div', { class: 'encode-media-options' });
    qrParams.append(
      paramRow(i18n.t('encode.qrEc'), ecControl.root),
      paramRow(i18n.t('encode.qrSize'), sizeControl.el),
      paramRow(i18n.t('encode.qrVersion'), versionControl.el),
      paramRow(i18n.t('encode.qrMargin'), marginControl.el)
    );
    const qrPreview = el('div', { class: 'encode-media-preview' });
    qrPreview.append(qrBox, qrNote);
    qrPane = el('div', { class: 'encode-media-pane hidden' });
    qrPane.append(qrParams, qrPreview, qrActions);

    function renderQr(text) {
      qrText = text;
      qrBox.innerHTML = '';
      currentQrSvg = null;
      qrNote.textContent = '';
      qrNote.style.color = '';
      if (!text || typeof window.qrcode !== 'function') {
        qrCopyBtn.disabled = true;
        qrDownloadBtn.disabled = true;
        return;
      }
      try {
        // 库默认按 Latin-1 取字节，会让中文乱码；显式改用 UTF-8。
        if (window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs['UTF-8']) {
          window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
        }
        const qr = window.qrcode(params.version, params.ec);
        qr.addData(text);
        qr.make();
        qrBox.innerHTML = qr.createSvgTag({ scalable: true, cellSize: 1, margin: params.margin });
        currentQrSvg = qrBox.querySelector('svg');
        // 二维码库默认左上对齐（xMinYMin），预览区比图像宽时改回居中。
        if (currentQrSvg) currentQrSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        qrCopyBtn.disabled = false;
        qrDownloadBtn.disabled = false;
      } catch (err) {
        qrCopyBtn.disabled = true;
        qrDownloadBtn.disabled = true;
        qrNote.textContent = i18n.t('encode.qrTooLong');
        qrNote.style.color = 'var(--color-danger)';
      }
    }

    async function copyQr() {
      if (!currentQrSvg) return;
      const label = qrCopyBtn.lastChild;
      try {
        const dataUrl = await svgToPngDataUrl(currentQrSvg, params.size);
        const res = await window.ships.copyImage(dataUrl);
        if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      } catch (err) {
        qrNote.textContent = i18n.t('encode.qrCopyFailed');
        qrNote.style.color = 'var(--color-danger)';
        return;
      }
      qrCopyBtn.classList.add('btn-accent');
      if (label) label.textContent = i18n.t('encode.qrCopied');
      clearTimeout(qrCopiedTimer);
      qrCopiedTimer = setTimeout(() => {
        qrCopyBtn.classList.remove('btn-accent');
        if (label) label.textContent = i18n.t('encode.qrCopy');
      }, 1200);
    }

    async function downloadQr() {
      if (!currentQrSvg) return;
      try {
        const dataUrl = await svgToPngDataUrl(currentQrSvg, params.size);
        const res = await window.ships.saveImage({ dataUrl, name: 'qrcode.png' });
        if (res && res.canceled) return;
        if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      } catch (err) {
        qrNote.textContent = i18n.t('encode.qrSaveFailed', { error: (err && err.message) || 'error' });
        qrNote.style.color = 'var(--color-danger)';
      }
    }

    qrCopyBtn.addEventListener('click', copyQr);
    qrDownloadBtn.addEventListener('click', downloadQr);

    const body = section();
    const pair = el('div', { class: 'encode-pair' });
    pair.append(textInput, rightPane);
    body.appendChild(pair);
    textInput.addEventListener('input', () => {
      setInputInvalid(false);
      renderActiveMedia(textInput.value);
      updateStats();
    });
    // 点击左侧输入框也按当前编解码开关执行一次转换。
    textInput.addEventListener('click', () => runCodec());

    /* ------------------------------ 文本处理 ------------------------------
       编解码开关 / 点击左侧输入框读取左侧并输出到右侧高亮编辑器；行处理直接改写左侧内容；统计随左侧更新。 */
    const TEXT = window.ShipsTextTransforms;
    const textToolsSection = section(i18n.t('textTools.section'));
    textToolsSection.classList.add('text-tools-compact');

    function applyText(transform) {
      const current = textInput.value;
      const next = transform(current);
      if (next === current) return;
      textInput.value = next;
      setInputInvalid(false);
      renderActiveMedia(next);
      updateStats();
    }

    // 编解码分段开关：方向（编码 / 解码）+ 类型（编码含 Base64 / URL / 十六进制 / ASCII 十进制 / 二维码 / Data Matrix）。
    let codecMode = 'encode';
    let codecKind = 'base64';

    function renderActiveMedia(text) {
      if (codecMode !== 'encode') return;
      if (codecKind === 'qrcode') renderQr(text);
      else if (codecKind === 'datamatrix') renderDm(text);
    }

    function runCodec() {
      const source = textInput.value;
      const isEncode = codecMode === 'encode';
      if (isEncode && (codecKind === 'qrcode' || codecKind === 'datamatrix')) {
        setInputInvalid(false);
        showMedia(codecKind);
        renderActiveMedia(source);
        return;
      }
      showMedia('');
      let output;
      let mode;
      try {
        if (codecKind === 'base64') {
          if (isEncode) {
            output = bytesToBase64(encoder.encode(source));
            mode = 'encode-base64';
          } else {
            const bytes = base64ToBytes(source);
            if (bytes == null) return setInputInvalid(true);
            output = decoder.decode(bytes);
            mode = detectTextMode(output);
          }
        } else if (codecKind === 'hex') {
          if (isEncode) {
            output = bytesToHex(encoder.encode(source));
            mode = 'encode-hex';
          } else {
            const bytes = hexToBytes(source);
            if (bytes == null) return setInputInvalid(true);
            output = decoder.decode(bytes);
            mode = detectTextMode(output);
          }
        } else if (codecKind === 'url') {
          if (isEncode) {
            output = encodeUrl(source);
            mode = 'encode-url';
          } else {
            output = decodeUrl(source);
            mode = detectTextMode(output);
          }
        } else if (codecKind === 'ascii') {
          if (isEncode) {
            output = bytesToAscii(encoder.encode(source));
            mode = 'encode-ascii';
          } else {
            const bytes = asciiToBytes(source);
            if (bytes == null) return setInputInvalid(true);
            output = decoder.decode(bytes);
            mode = detectTextMode(output);
          }
        } else {
          return;
        }
      } catch (err) {
        return setInputInvalid(true);
      }
      setInputInvalid(false);
      setOutput(output, mode);
    }

    /* 紧凑的一行：分组标题与分段开关同排，不单独占一行。 */
    function textSegmentRow(labelKey, controls) {
      const row = el('div', { class: 'text-tools-row' });
      row.appendChild(el('span', { class: 'text-tools-row-label' }, i18n.t(labelKey)));
      for (const control of controls) row.appendChild(control);
      return row;
    }

    if (TEXT) {
      let lineControl = null;
      const clearLineSelection = () => {
        if (lineControl) lineControl.set('');
      };
      const CODEC_TYPES = [
        { value: 'base64', labelKey: 'textTools.codecBase64' },
        { value: 'url', labelKey: 'textTools.codecUrl' },
        { value: 'hex', labelKey: 'textTools.codecHex' },
        { value: 'ascii', labelKey: 'textTools.codecAscii' },
      ];
      const ENCODE_MEDIA_TYPES = [
        { value: 'qrcode', labelKey: 'textTools.codecQr' },
        { value: 'datamatrix', labelKey: 'textTools.codecDataMatrix' },
      ];
      const isMediaKind = (value) => value === 'qrcode' || value === 'datamatrix';
      const codecTypeOptions = (mode) => {
        const list = mode === 'encode' ? CODEC_TYPES.concat(ENCODE_MEDIA_TYPES) : CODEC_TYPES;
        return list.map((item) => ({ value: item.value, label: i18n.t(item.labelKey) }));
      };
      let codecKindControl = null;
      const codecModeControl = segmented(
        [
          { value: 'encode', label: i18n.t('textTools.modeEncode') },
          { value: 'decode', label: i18n.t('textTools.modeDecode') },
        ],
        codecMode,
        (value) => {
          codecMode = value;
          // 解码模式只保留文本编解码类型；从二维码 / Data Matrix 切过来时回到 Base64。
          if (codecMode === 'decode' && isMediaKind(codecKind)) codecKind = 'base64';
          if (codecKindControl) {
            codecKindControl.setOptions(codecTypeOptions(codecMode));
            codecKindControl.set(codecKind);
          }
          clearLineSelection();
          runCodec();
        }
      );
      codecKindControl = segmented(
        codecTypeOptions('encode'),
        codecKind,
        (value) => {
          codecKind = value;
          clearLineSelection();
          runCodec();
        }
      );
      textToolsSection.appendChild(
        textSegmentRow('textTools.codec', [codecModeControl.root, codecKindControl.root])
      );

      lineControl = segmented(
        [
          { value: 'dedupe', label: i18n.t('textTools.lineDedupe') },
          { value: 'sortAsc', label: i18n.t('textTools.lineSortAsc') },
          { value: 'sortDesc', label: i18n.t('textTools.lineSortDesc') },
          { value: 'reverse', label: i18n.t('textTools.lineReverse') },
          { value: 'dropBlank', label: i18n.t('textTools.lineDropBlank') },
          { value: 'trim', label: i18n.t('textTools.lineTrim') },
          { value: 'trimAll', label: i18n.t('textTools.lineTrimAll') },
        ],
        '',
        (value) => applyText(TEXT.LINE_TRANSFORMS[value])
      );
      textToolsSection.appendChild(textSegmentRow('textTools.lines', [lineControl.root]));

      const statDefs = [
        { key: 'lines', labelKey: 'textTools.statLines' },
        { key: 'chars', labelKey: 'textTools.statChars' },
        { key: 'words', labelKey: 'textTools.statWords' },
        { key: 'bytes', labelKey: 'textTools.statBytes' },
        { key: 'unique', labelKey: 'textTools.statUnique' },
      ];
      const statValues = {};
      const statRow = el('div', { class: 'text-tools-row' });
      statRow.appendChild(el('span', { class: 'text-tools-row-label' }, i18n.t('textTools.stats')));
      for (const def of statDefs) {
        const chip = el('span', { class: 'text-tools-stat' });
        chip.appendChild(el('span', { class: 'text-tools-stat-label' }, i18n.t(def.labelKey)));
        const value = el('span', { class: 'text-tools-stat-value' }, '0');
        chip.appendChild(value);
        statValues[def.key] = value;
        statRow.appendChild(chip);
      }
      textToolsSection.appendChild(statRow);

      updateStats = () => {
        const result = TEXT.stats(textInput.value);
        for (const key of Object.keys(statValues)) statValues[key].textContent = String(result[key]);
      };
      updateStats();
    }

    // Data Matrix：与二维码相同的「选项在上方、图像在下方」面板，参数为形状 / 尺寸 / 版本 / 边框。
    const dmParams = { format: 'square', size: 1024, version: '', margin: 1 };
    const dmBox = el('div', { class: 'encode-media-image' });
    const dmNote = el('div', { class: 'qr-note' }, '');
    const dmCopyBtn = el('button', { class: 'btn shrink-0', type: 'button' });
    dmCopyBtn.append(el('span', { class: 'inline-flex' }, Icons.copy(14)), el('span', {}, i18n.t('encode.qrCopy')));
    const dmDownloadBtn = el('button', { class: 'btn shrink-0', type: 'button' });
    dmDownloadBtn.append(
      el('span', { class: 'inline-flex' }, Icons.download(14)),
      el('span', {}, i18n.t('encode.qrDownload'))
    );
    dmCopyBtn.disabled = true;
    dmDownloadBtn.disabled = true;
    let currentDmSvg = null;
    let dmCopiedTimer = null;
    let dmText = '';

    const dmFormatControl = segmented(
      [
        { value: 'square', label: i18n.t('encode.dmSquare') },
        { value: 'rectangle', label: i18n.t('encode.dmRectangle') },
      ],
      dmParams.format,
      (value) => {
        dmParams.format = value;
        dmParams.version = '';
        dmVersionControl.setOptions(dmVersionOptions(value));
        dmVersionControl.setValue('');
        renderDm(dmText);
      },
      { className: 'segment-compact' }
    );

    const dmSizeControl = createSelect({
      options: [256, 512, 1024, 2048].map((value) => ({ value, label: `${value}px` })),
      value: dmParams.size,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        dmParams.size = Number(value);
      },
    });

    const dmVersionControl = createSelect({
      options: dmVersionOptions(dmParams.format),
      value: dmParams.version,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        dmParams.version = String(value);
        renderDm(dmText);
      },
    });

    const dmMarginControl = createSelect({
      options: [0, 1, 2, 3, 4, 6, 8].map((value) => ({ value, label: String(value) })),
      value: dmParams.margin,
      align: 'right',
      className: 'shrink-0',
      onChange: (value) => {
        dmParams.margin = Number(value);
        renderDm(dmText);
      },
    });

    const dmActions = el('div', { class: 'encode-media-actions' });
    dmActions.append(dmCopyBtn, dmDownloadBtn);
    const dmParamsBox = el('div', { class: 'encode-media-options' });
    dmParamsBox.append(
      paramRow(i18n.t('encode.dmFormat'), dmFormatControl.root),
      paramRow(i18n.t('encode.qrSize'), dmSizeControl.el),
      paramRow(i18n.t('encode.qrVersion'), dmVersionControl.el),
      paramRow(i18n.t('encode.qrMargin'), dmMarginControl.el)
    );
    const dmPreview = el('div', { class: 'encode-media-preview' });
    dmPreview.append(dmBox, dmNote);
    dmPane = el('div', { class: 'encode-media-pane hidden' });
    dmPane.append(dmParamsBox, dmPreview, dmActions);
    mediaHost.append(qrPane, dmPane);

    function renderDm(text) {
      dmText = text;
      dmBox.innerHTML = '';
      currentDmSvg = null;
      dmNote.textContent = '';
      dmNote.style.color = '';
      if (!text || !window.bwipjs || typeof window.bwipjs.toSVG !== 'function') {
        dmCopyBtn.disabled = true;
        dmDownloadBtn.disabled = true;
        return;
      }
      try {
        const svg = window.bwipjs.toSVG({
          bcid: 'datamatrix',
          text,
          format: dmParams.format,
          scale: 1,
          padding: dmParams.margin,
          ...(dmParams.version ? { version: dmParams.version } : {}),
        });
        dmBox.innerHTML = svg;
        currentDmSvg = dmBox.querySelector('svg');
        dmCopyBtn.disabled = false;
        dmDownloadBtn.disabled = false;
      } catch (err) {
        dmCopyBtn.disabled = true;
        dmDownloadBtn.disabled = true;
        dmNote.textContent = i18n.t('encode.dmTooLong');
        dmNote.style.color = 'var(--color-danger)';
      }
    }

    async function copyDm() {
      if (!currentDmSvg) return;
      const label = dmCopyBtn.lastChild;
      try {
        const dataUrl = await svgToPngDataUrl(currentDmSvg, dmParams.size);
        const res = await window.ships.copyImage(dataUrl);
        if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      } catch (err) {
        dmNote.textContent = i18n.t('encode.qrCopyFailed');
        dmNote.style.color = 'var(--color-danger)';
        return;
      }
      dmCopyBtn.classList.add('btn-accent');
      if (label) label.textContent = i18n.t('encode.qrCopied');
      clearTimeout(dmCopiedTimer);
      dmCopiedTimer = setTimeout(() => {
        dmCopyBtn.classList.remove('btn-accent');
        if (label) label.textContent = i18n.t('encode.qrCopy');
      }, 1200);
    }

    async function downloadDm() {
      if (!currentDmSvg) return;
      try {
        const dataUrl = await svgToPngDataUrl(currentDmSvg, dmParams.size);
        const res = await window.ships.saveImage({ dataUrl, name: 'datamatrix.png' });
        if (res && res.canceled) return;
        if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      } catch (err) {
        dmNote.textContent = i18n.t('encode.qrSaveFailed', { error: (err && err.message) || 'error' });
        dmNote.style.color = 'var(--color-danger)';
      }
    }

    dmCopyBtn.addEventListener('click', copyDm);
    dmDownloadBtn.addEventListener('click', downloadDm);

    container.append(body, textToolsSection);
    showMedia('');

    return () => {
      clearTimeout(qrCopiedTimer);
      clearTimeout(dmCopiedTimer);
    };
  }

  window.ShipsToolRegistry.register({ id: 'encode', icon: 'swap', mount, defaultCompactHeader: true, fill: true });
})();
