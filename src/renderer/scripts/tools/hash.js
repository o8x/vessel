'use strict';

(function registerHashTool() {
  const { el, section, resultRow, segmented, debounce, Icons } = window.ShipsUI;
  const i18n = window.ShipsI18n;

  i18n.extend({
    zh: {
      hash: {
        hint: '计算文本或文件的哈希值',
        modeString: '字符串',
        modeFile: '文件',
        placeholder: '输入要计算哈希的文本…',
        chooseFile: '选择文件',
        changeFile: '重新选择',
        noFile: '未选择文件',
        hashing: '计算中…',
        failed: '计算失败',
      },
    },
    en: {
      hash: {
        hint: 'Compute hashes of text or a file',
        modeString: 'Text',
        modeFile: 'File',
        placeholder: 'Type text to hash…',
        chooseFile: 'Choose file',
        changeFile: 'Choose another',
        noFile: 'No file selected',
        hashing: 'Computing…',
        failed: 'Failed',
      },
    },
  });

  function formatSize(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }

  /* 算法清单缓存（主进程下发，避免每次切换 TAB 都取一次）。 */
  let algorithmCache = null;

  function mount(container) {
    // String panel：单行文本框（支持直接拖入文件，自动切到文件模式并计算）。
    const textInput = el('input', {
      class: 'field h-[34px] py-0 font-mono',
      type: 'text',
      spellcheck: 'false',
      autocomplete: 'off',
      placeholder: i18n.t('hash.placeholder'),
    });
    const stringPanel = el('div', { class: 'hash-source' });
    stringPanel.appendChild(textInput);

    // File panel：单行文件选择按钮，与单行输入框等高。
    const filePanel = el('div', { class: 'hash-source hidden' });
    const chooseLabel = el('span', { class: 'choose-label min-w-0 truncate' }, i18n.t('hash.chooseFile'));
    const chooseHint = el('span', { class: 'hidden shrink-0 text-[11px] text-fg-muted' }, i18n.t('hash.changeFile'));
    const chooseBtn = el('button', {
      class:
        'flex h-[34px] w-full items-center justify-center gap-2 rounded-control border border-dashed border-border bg-control px-3 text-[12px] text-fg transition-colors hover:border-accent-line hover:text-accent',
      type: 'button',
    });
    chooseBtn.append(
      el('span', { class: 'inline-flex shrink-0' }, Icons.folder(14)),
      chooseLabel,
      chooseHint
    );
    filePanel.appendChild(chooseBtn);

    function applyMode(value, options) {
      const keepFile = Boolean(options && options.keepFile);
      modeSegment.set(value);
      stringPanel.classList.toggle('hidden', value !== 'string');
      filePanel.classList.toggle('hidden', value !== 'file');
      setHashes(null);
      if (value === 'string') {
        if (textInput.value) computeText();
      } else if (!keepFile) {
        chooseLabel.textContent = i18n.t('hash.chooseFile');
        chooseHint.classList.add('hidden');
        chooseBtn.removeAttribute('data-tip');
      }
    }

    const modeSegment = segmented(
      [
        { value: 'string', label: i18n.t('hash.modeString') },
        { value: 'file', label: i18n.t('hash.modeFile') },
      ],
      'string',
      (value) => applyMode(value)
    );

    // 结果行：按主进程下发的算法清单生成（MD5 / SHA1 / SHA256 / SHA384 / SHA512 /
    // CRC32 / FNV-1a 32 / FNV-1a 64 / XXH64 / CityHash64）。
    // 清单走 IPC 获取并缓存，避免渲染层再写一份算法列表。
    const rows = new Map();
    const outSection = section();
    let lastHashes = null;

    function renderRows(list) {
      outSection.innerHTML = '';
      rows.clear();
      for (const algorithm of list) {
        const row = resultRow(algorithm.label || algorithm.id);
        rows.set(algorithm.id, row);
        outSection.appendChild(row.root);
      }
      setHashes(lastHashes);
    }

    function setHashes(hashes) {
      lastHashes = hashes || null;
      for (const [id, row] of rows) row.set(hashes ? hashes[id] : null);
    }

    if (algorithmCache) {
      renderRows(algorithmCache);
    } else {
      outSection.appendChild(el('div', { class: 'text-[12px] text-fg-muted' }, i18n.t('hash.loading')));
      Promise.resolve(window.ships.hashAlgorithms())
        .then((list) => {
          algorithmCache = Array.isArray(list) ? list : [];
          renderRows(algorithmCache);
        })
        .catch(() => {
          outSection.innerHTML = '';
          outSection.appendChild(el('div', { class: 'text-[12px] text-danger' }, i18n.t('hash.failed')));
        });
    }

    const computeText = debounce(async () => {
      const text = textInput.value;
      if (!text) {
        setHashes(null);
        return;
      }
      try {
        setHashes(await window.ships.hashText(text));
      } catch (err) {
        setHashes(null);
      }
    }, 200);

    async function runFileHash(filePath, knownInfo) {
      if (!filePath) return;
      chooseHint.classList.remove('hidden');
      chooseBtn.setAttribute('data-tip', i18n.t('hash.changeFile'));
      setHashes(null);
      const name =
        (knownInfo && knownInfo.name) ||
        String(filePath).split(/[\\/]/).pop() ||
        String(filePath);
      const size = knownInfo && Number.isFinite(knownInfo.size) ? formatSize(knownInfo.size) : '';
      chooseLabel.textContent = `${name}${size ? ` · ${size}` : ''} · ${i18n.t('hash.hashing')}`;
      let result = null;
      try {
        result = await window.ships.hashFile(filePath);
      } catch (err) {
        result = { ok: false, error: err.message };
      }
      if (result && result.ok) {
        chooseLabel.textContent = `${result.info.name} · ${formatSize(result.info.size)}`;
        setHashes(result.hashes);
      } else {
        chooseLabel.textContent = `${name} · ${i18n.t('hash.failed')}`;
        setHashes(null);
      }
    }

    async function chooseFile() {
      const info = await window.ships.openFile();
      if (!info) return;
      await runFileHash(info.path, info);
    }

    textInput.addEventListener('input', computeText);
    chooseBtn.addEventListener('click', chooseFile);

    const modeSection = section();
    modeSection.appendChild(modeSegment.root);

    // 结果行在宽主界面里两列排布，减少纵向滚动。
    outSection.classList.add('hash-results-grid');
    container.append(modeSection, stringPanel, filePanel, outSection);

    /* 拖入本地文件：切到「文件」模式并计算哈希（支持拖到输入框或结果区域）。 */
    const fileDrop = window.ShipsFileDrop;
    let dropDepth = 0;
    const setDropActive = (active) => container.classList.toggle('hash-drop-target', active);
    container.addEventListener('dragenter', (event) => {
      if (!fileDrop || !fileDrop.hasFiles(event)) return;
      event.preventDefault();
      dropDepth += 1;
      setDropActive(true);
    });
    container.addEventListener('dragover', (event) => {
      if (!fileDrop || !fileDrop.hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    });
    container.addEventListener('dragleave', (event) => {
      if (!fileDrop || !fileDrop.hasFiles(event)) return;
      dropDepth = Math.max(0, dropDepth - 1);
      if (!dropDepth) setDropActive(false);
    });
    container.addEventListener('drop', (event) => {
      if (!fileDrop || !fileDrop.hasFiles(event)) return;
      event.preventDefault();
      dropDepth = 0;
      setDropActive(false);
      const paths = fileDrop.collectPaths(event.dataTransfer);
      if (!paths.length) return;
      applyMode('file', { keepFile: true });
      void runFileHash(paths[0]);
    });
    window.addEventListener('blur', () => {
      dropDepth = 0;
      setDropActive(false);
    });
  }

  window.ShipsToolRegistry.register({ id: 'hash', icon: 'fingerprint', mount });
})();
