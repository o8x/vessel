'use strict';

/* Always-on-top terminal window: a real PTY session (default login shell) rendered by
   xterm.js, with iTerm handoff and buffer export in the header. The right-click menu can
   split the window into at most two panes, each with its own xterm + PTY session. */

(function bootstrapTerminalWindow() {
  const { Icons, el } = window.ShipsUI;
  const i18n = window.ShipsI18n;

  i18n.extend({
    zh: {
      terminalWin: {
        sshPlaceholder: '连接到服务器',
        sshFailed: '连接失败：{error}',
        ungrouped: '未分组',
        linesOn: '隐藏行号',
        linesOff: '显示行号',
        fileWindow: '文件管理窗口',
        newWindow: '新建窗口',
        pinBallOn: '取消固定（失焦会缩成悬浮球）',
        pinBallOff: '固定：本窗口失焦不缩成悬浮球',
        failed: '无法启动终端会话：{error}',
        restarting: '正在重建终端会话…',
        noTerminal: 'xterm 未能加载，无法显示终端',
        menuShowMain: '显示主界面',
        menuSelectAll: '全选',
        menuNewTerminal: '新建终端',
        menuWindow: '窗口',
        menuDuplicateSession: '复制会话',
        duplicateFailed: '复制会话失败：{error}',
        splitHorizontal: '水平分割',
        splitVertical: '垂直分割',
        splitClose: '关闭副终端',
        splitToggleLayout: '切换分割布局',
        splitToggleVertical: '左右分割',
        splitToggleHorizontal: '切换为上下分割',
        splitToggleClose: '关闭副终端',
        menuCopy: '复制',
        menuPaste: '粘贴',
        menuFind: '查找',
        searchPlaceholder: '查找…',
        searchNext: '下一个',
        searchPrev: '上一个',
        searchNoResults: '0 个结果',
        searchMultiline: '匹配换行',
        searchCaseSensitive: '区分大小写',
        searchWholeWord: '完整单词',
        searchClose: '关闭',
        menuQuickConnect: '快速连接',
        menuIterm: '从 iTerm 打开',
        menuConnect: '连接到服务器',
        menuNoHosts: '无可用主机',
        menuFiles: '切换文件管理器',
        menuTransferPanel: '切换文件传输',
        menuOpenFiles: '打开文件管理器',
        menuOpenTransfer: '打开文件传输',
        menuUpload: '上传文件到此处',
        quickUser: '用户名',
        quickAddress: '地址',
        quickPort: '端口',
        quickPassword: '密码',
        quickConfirm: '确认',
        quickConnecting: '连接中…',
        quickAddressRequired: '请填写 IP 地址',
        quickFailed: '连接失败：{error}',
        quickKeyHint: '留空密码则使用 ~/.ssh/id_ed25519 密钥连接',
        quickTip: '在当前终端快速连接',
      },
    },
    en: {
      terminalWin: {
        sshPlaceholder: 'Connect to server',
        sshFailed: 'Connect failed: {error}',
        ungrouped: 'Ungrouped',
        linesOn: 'Hide line numbers',
        linesOff: 'Show line numbers',
        fileWindow: 'File manager window',
        newWindow: 'New window',
        pinBallOn: 'Unpin (shrink to a ball when unfocused)',
        pinBallOff: 'Pin: keep this window open when it loses focus',
        failed: 'Cannot start the terminal session: {error}',
        restarting: 'Restarting terminal session…',
        noTerminal: 'xterm failed to load',
        menuShowMain: 'Show main window',
        menuSelectAll: 'Select all',
        menuNewTerminal: 'New terminal',
        menuWindow: 'Window',
        menuDuplicateSession: 'Duplicate session',
        duplicateFailed: 'Duplicate session failed: {error}',
        splitHorizontal: 'Split horizontally',
        splitVertical: 'Split vertically',
        splitClose: 'Close split terminal',
        splitToggleLayout: 'Toggle split layout',
        splitToggleVertical: 'Split left/right',
        splitToggleHorizontal: 'Switch to top/bottom split',
        splitToggleClose: 'Close split terminal',
        menuCopy: 'Copy',
        menuPaste: 'Paste',
        menuFind: 'Find',
        searchPlaceholder: 'Find…',
        searchNext: 'Next',
        searchPrev: 'Previous',
        searchNoResults: '0 results',
        searchMultiline: 'Match line breaks',
        searchCaseSensitive: 'Match case',
        searchWholeWord: 'Whole word',
        searchClose: 'Close',
        menuQuickConnect: 'Quick connect',
        menuIterm: 'Open in iTerm',
        menuConnect: 'Connect to server',
        menuNoHosts: 'No hosts available',
        menuFiles: 'Toggle file manager',
        menuTransferPanel: 'Toggle file transfer',
        menuOpenFiles: 'Open file manager',
        menuOpenTransfer: 'Open file transfer',
        menuUpload: 'Upload files here',
        quickUser: 'Username',
        quickAddress: 'Address',
        quickPort: 'Port',
        quickPassword: 'Password',
        quickConfirm: 'Connect',
        quickConnecting: 'Connecting…',
        quickAddressRequired: 'IP address is required',
        quickFailed: 'Connect failed: {error}',
        quickKeyHint: 'Leave password empty to use the ~/.ssh/id_ed25519 key',
        quickTip: 'Quick connect in this terminal',
      },
    },
  });

  const ANSI = { meta: '\u001b[90m', error: '\u001b[31m', reset: '\u001b[0m' };

  const C = window.ShipsConstants || {};
  // 事件日志的事件类型（与 src/shared/constants.js 的 EVENT_KINDS 一致）。
  const EVENT_SSH_DISCONNECT = (C.EVENT_KINDS && C.EVENT_KINDS.SSH_DISCONNECT) || 'ssh.disconnect';
  const FONT_DEFAULT = C.TERMINAL_FONT_DEFAULT || 14;
  const FONT_MIN = C.TERMINAL_FONT_MIN || 8;
  const FONT_MAX = C.TERMINAL_FONT_MAX || 64;
  const ZOOM_MINI_FONT_SIZE = C.TERMINAL_ZOOM_MINI_FONT_SIZE || 12;
  const HEADER_HEIGHT_RATIO = C.TERMINAL_HEADER_HEIGHT_RATIO || 1.6;
  const HEADER_HEIGHT_MIN = C.TERMINAL_HEADER_HEIGHT_MIN || 16;
  const FONT_SIZE_EVENT = C.FONT_SIZE_EVENT || 'vessel:font-size';
  // 聚焦 / 失焦切换底色透明度时的淡入淡出时长（毫秒）。
  const OPACITY_FADE_MS = C.TERMINAL_OPACITY_FADE_MS || 150;

  /* xterm 挂在 #term-fit（无内边距）里，留白由外层 #term-host（上下 5px、左右 0）提供：FitAddon 用
     「父元素的 border box 高度」算行数，父元素带内边距会把可用高度多算一份内边距，
     于是一行被挤出可视区 —— 最后一行只露大半行，页面还会多出几像素可滚动高度
     （滚轮时标题跟着上下动）。父元素无内边距时测量值即真实可用区。 */
  let host = document.getElementById('term-fit');
  const hostBox = document.getElementById('term-host');
  const panesWrap = document.getElementById('term-panes');
  const gutterEl = document.getElementById('term-gutter');
  const linesBtn = document.getElementById('btn-lines');
  const fileWindowBtn = document.getElementById('btn-file-window');
  const filesBtn = document.getElementById('btn-files');
  const itermBtn = document.getElementById('btn-iterm');
  const splitBtn = document.getElementById('btn-split');
  const splitToggleBtn = document.getElementById('btn-split-toggle');
  const lightClose = document.getElementById('light-close');
  const lightMinimize = document.getElementById('light-minimize');
  const lightZoom = document.getElementById('light-zoom');
  const sizeEl = document.getElementById('term-size');
  const titleEl = document.getElementById('term-title');
  const shellEl = document.getElementById('term-shell');
  const ballEl = document.getElementById('term-ball');
  const ballIconEl = document.getElementById('term-ball-icon');
  const ballTrashEl = document.getElementById('term-ball-trash');
  const ballTimerHmEl = document.getElementById('term-ball-timer-hm');
  const ballTimerSEl = document.getElementById('term-ball-timer-s');
  const pinBtn = document.getElementById('term-pin');

  let term = null;
  let fit = null;
  let observer = null;
  let sessionId = '';
  let resizeTimer = null;
  let lastHostKey = '';
  let lastCols = 0;
  let lastRows = 0;
  // 分屏：每块终端一个记录（主终端 + 至多一块副终端）；全局 term / fit / host / sessionId
  // 等始终指向「当前聚焦」的那块，切换焦点时在记录与全局之间同步。
  const paneRecords = [];
  let activeRecord = null;
  let splitDividerEl = null;
  let splitOrientation = '';
  let fontSize = FONT_DEFAULT;
  let settingsFontSize = FONT_DEFAULT;
  // 双击标题栏缩到最小窗口期间的临时显示状态（仅当前窗口、不写设置）：
  // 字体临时 12px + 隐藏内嵌文件管理，再次双击（或手动改尺寸退出该状态）时恢复。
  let miniZoomActive = false;
  let miniZoomPrevFilesOpen = false;
  // 双击缩小 / 恢复后等窗口动画停稳再执行一次整行 / 整列适配（允许在最小化临时态下放行）。
  let zoomSnapPending = false;
  let settingsFontFamily = '';
  let fontBadge = null;
  let showLines = false; // 左侧行号（默认关闭）
  let shellPath = '';
  let sshPicker = null;
  // ~/.ssh/config 主机缓存（头部下拉与右键菜单共用，随 ssh-config:changed 刷新）。
  let sshHosts = [];
  // 「上次使用」的主机别名（主进程记录，越新越靠前）：在列表里排成最前的一个分组。
  let sshRecent = [];
  let sizeBadgeTimer = null;
  let metricsTimer = null;
  let lastMetricsKey = '';
  // 主进程标记「正在拖动窗口」：期间一律不发对齐请求（中途改尺寸会打乱 macOS 拖拽跟踪）
  let dragSuspected = false;
  // 当前会话检测到的 SSH 原始目标（主进程每秒扫进程树得出）；空串 = 未连接 SSH。
  // 只用于启用文件按钮与连接文件面板，不在头栏显示（需求：隐藏头栏 ssh 信息）。
  let sshTarget = '';
  // 底部文件面板（SFTP）控制器
  let filesApi = null;
  // 内嵌文件传输（穿梭框）面板控制器：与文件管理互斥，共用底部面板槽位。
  let transferApi = null;

  /* 当前 SSH 目标同步给两个底部面板（文件管理 / 文件传输）。 */
  function setPanelsSshTarget(value) {
    if (filesApi) filesApi.setSshTarget(value);
    if (transferApi) transferApi.setSshTarget(value);
  }
  // 悬浮球模式（失去焦点缩成圆形小窗；期间不 fit、不把尺寸同步给 PTY）
  let ballMode = false;
  // 「固定」：开启后本窗口失焦不缩成悬浮球（仅当前窗口，**默认开**，不持久）
  let ballPinned = true;
  // 终端窗口底色透明度（0 = 不透明，100 = 完全透明）：聚焦用聚焦值，失焦自动切到失焦值。
  let terminalOpacityValue = 0;
  let terminalBlurOpacityValue = 0;
  // 实际生效的透明度（%）：淡入淡出期间逐帧变化；淡入淡出的 rAF 句柄。
  // （必须在这里声明：syncWindowFocus() 在脚本加载阶段就会调用，会读到这两个变量。）
  let appliedTransparency = 0;
  let opacityFadeRaf = null;

  /* ------------------------------- 分屏状态 -------------------------------
     全局的 term / fit / host / sessionId / sshTarget / lastCols / lastRows / typedLine
     始终代表「当前聚焦」的终端；切换焦点时用 captureGlobals / applyGlobals 在记录与全局之间同步。
     每块终端各有自己的 xterm、FitAddon、PTY 会话与 SSH 目标。 */
  function makePaneRecord(hostEl) {
    return {
      host: hostEl,
      term: null,
      fit: null,
      sessionId: '',
      sshTarget: '',
      lastCols: 0,
      lastRows: 0,
      lastHostKey: '',
      typedLine: '',
      cursorEl: null,
      search: null,
      // 内联命令（\v / \vessel）的输入状态：idle / slash / word / capture。
      meta: metaNewState(),
    };
  }

  function captureGlobals(rec) {
    if (!rec) return;
    rec.term = term;
    rec.fit = fit;
    rec.host = host;
    rec.sessionId = sessionId;
    rec.sshTarget = sshTarget;
    rec.lastCols = lastCols;
    rec.lastRows = lastRows;
    rec.lastHostKey = lastHostKey;
    rec.typedLine = typedLine;
  }

  function applyGlobals(rec) {
    if (!rec) return;
    activeRecord = rec;
    term = rec.term;
    fit = rec.fit;
    host = rec.host;
    sessionId = rec.sessionId;
    sshTarget = rec.sshTarget;
    lastCols = rec.lastCols;
    lastRows = rec.lastRows;
    lastHostKey = rec.lastHostKey;
    typedLine = rec.typedLine;
    setPanelsSshTarget(sshTarget);
    renderHeaderTitle();
  }

  function splitActive() {
    return paneRecords.length > 1;
  }

  function updatePaneStyles() {
    for (const rec of paneRecords) {
      if (!rec.host) continue;
      rec.host.classList.toggle('term-pane-active', rec === activeRecord);
    }
  }

  /* --------------------------- 光标行高亮（iTerm 风格） ---------------------------
     只给「当前激活」的终端整行铺一层淡淡的背景色（分屏时另一块不显示），随光标移动 / 滚动更新。
     用自定义背景层（放在 .xterm 之前、位于文字下方），不依赖 xterm 的 decoration 渲染。 */
  function hideCursorLine(rec) {
    if (rec && rec.cursorEl) rec.cursorEl.style.display = 'none';
  }

  function updateCursorLine(rec) {
    if (!rec || !rec.term || !rec.cursorEl) return;
    // 只高亮当前激活的终端；其余（含分屏后的副终端）保持无高亮。
    if (rec !== activeRecord || ballMode) {
      hideCursorLine(rec);
      return;
    }
    const t = rec.term;
    const buffer = t.buffer && t.buffer.active;
    if (!buffer) {
      hideCursorLine(rec);
      return;
    }
    // cursorY 是相对视口的行号：滚出视口时不显示（与 iTerm 一致）。
    const row = buffer.cursorY;
    if (row < 0 || row >= t.rows) {
      hideCursorLine(rec);
      return;
    }
    const { width: cellWidth, height: cellHeight } = readCellSize(t, rec.host);
    if (!cellHeight) {
      hideCursorLine(rec);
      return;
    }
    const el = rec.cursorEl;
    el.style.display = 'block';
    el.style.left = '0';
    el.style.top = `${Math.round(row * cellHeight)}px`;
    el.style.height = `${Math.round(cellHeight)}px`;
    el.style.width = `${Math.round(t.cols * (cellWidth || 0))}px`;
  }

  function refreshCursorLineHighlights() {
    for (const rec of paneRecords) updateCursorLine(rec);
  }

  /* 切换焦点：保存旧块的全局状态，载入新块的，并把「活动会话」告诉主进程
     （SSH 注入等操作据此落到当前这块终端）。 */
  function setActiveRecord(rec) {
    if (!rec || rec === activeRecord) return;
    captureGlobals(activeRecord);
    applyGlobals(rec);
    updatePaneStyles();
    refreshCursorLineHighlights();
    if (rec.sessionId) window.ships.terminal.setActiveSession(rec.sessionId);
    scheduleGutter();
    // 查找面板开着时切换分屏：在新聚焦的终端上重新执行同一个查找。
    if (searchPanelEl && searchQuery) {
      if (searchCountEl) searchCountEl.textContent = '';
      doSearch('next');
    }
  }

  function findRecordBySession(id) {
    if (!id) return null;
    return paneRecords.find((rec) => rec.sessionId === id) || null;
  }

  function themeColors() {
    // macOS-like overlay scrollbar (only a safety net: the scrollbar is hidden below)
    // 终端暗色模式开启时该窗口整体强制暗色（constants.css 覆盖主题变量），故这里也要算作 dark。
    const root = document.documentElement;
    const dark = root.dataset.terminalDark === 'on' || root.dataset.theme === 'dark';

    const css = getComputedStyle(document.documentElement);
    const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    return {
      // 背景由 #term-shell 绘制（见 tailwind.css），这样透明度只影响底色、不影响文字。
      background: 'rgba(0, 0, 0, 0)',
      foreground: read('--color-fg', '#1d1d1f'),
      cursor: read('--color-accent', '#2e6bfc'),
      selectionBackground: read('--color-fg-muted', '#8a8a8f'),
      scrollbarSliderBackground: dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)',
      scrollbarSliderHoverBackground: dark ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.32)',
      scrollbarSliderActiveBackground: dark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.42)',
    };
  }

  /* 按住 Command 时才识别终端里的 http(s) URL 与文件路径：显示下划线 / 手形；
     Cmd + 点击（非 macOS 为 Ctrl）URL 用默认浏览器打开，路径在 Finder 中定位。
     松开 Command 后不再提供链接（不显示下划线、不显示手形）。 */
  let metaHeld = false;
  let linkKeysBound = false;

  /* 每块终端各有一个链接提供器（provider 里捕获自己的 xterm，而不是全局 term）。 */
  function refreshLinkProviderFor(t) {
    if (!t || typeof t.registerLinkProvider !== 'function' || !t.__linkProvider) return;
    try {
      if (t.__linkProviderDisposable) t.__linkProviderDisposable.dispose();
    } catch (err) {
      /* ignore */
    }
    t.__linkProviderDisposable = t.registerLinkProvider(t.__linkProvider);
    try {
      t.refresh(0, t.rows - 1);
    } catch (err) {
      /* ignore */
    }
  }

  function refreshLinkProvider() {
    for (const rec of paneRecords) refreshLinkProviderFor(rec.term);
  }

  function bindLinkModifierKeys() {
    if (linkKeysBound) return;
    linkKeysBound = true;
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Meta' || metaHeld) return;
      metaHeld = true;
      refreshLinkProvider();
    });
    window.addEventListener('keyup', (event) => {
      if (event.key !== 'Meta' || !metaHeld) return;
      metaHeld = false;
      refreshLinkProvider();
    });
    window.addEventListener('blur', () => {
      if (!metaHeld) return;
      metaHeld = false;
      refreshLinkProvider();
    });
  }

  function registerUrlLinks(targetTerm) {
    const t = targetTerm || term;
    if (!t || typeof t.registerLinkProvider !== 'function' || t.__linkProvider) return;
    t.__linkProvider = {
      provideLinks(bufferLineNumber, callback) {
        if (!metaHeld) {
          callback(undefined);
          return;
        }
        const line = t.buffer.active.getLine(bufferLineNumber - 1);
        if (!line) {
          callback(undefined);
          return;
        }
        const text = line.translateToString(true);
        const links = [];
        const urlRanges = [];

        const addLink = (startIndex, raw, kind) => {
          const value = raw.replace(/[.,;:!?)\]}'"]+$/, '');
          if (!value) return;
          const start = startIndex + 1;
          links.push({
            range: {
              start: { x: start, y: bufferLineNumber },
              end: { x: start + value.length - 1, y: bufferLineNumber },
            },
            text: value,
            decorations: { pointerCursor: true, underline: true },
            activate(event) {
              if (!(event.metaKey || event.ctrlKey)) return;
              if (kind === 'url') window.ships.openExternal(value);
              else window.ships.openPath(value);
            },
          });
        };

        const urlRe = /https?:\/\/[^\s"'<>]+/gi;
        let match;
        while ((match = urlRe.exec(text))) {
          const raw = match[0].replace(/[.,;:!?)\]}'"]+$/, '');
          if (!raw) continue;
          urlRanges.push([match.index, match.index + raw.length - 1]);
          addLink(match.index, raw, 'url');
        }

        // 绝对路径 / ~ 路径；排除 URL 内部、以及 "and/or" 这类非路径片段。
        const pathRe = /(?:~\/|\/(?!\/))[^\s"'<>|:]+/g;
        while ((match = pathRe.exec(text))) {
          const startIndex = match.index;
          if (urlRanges.some(([s, e]) => startIndex >= s && startIndex <= e)) continue;
          const prev = startIndex > 0 ? text[startIndex - 1] : '';
          if (prev && !/[\s("'`\[{:=<]/.test(prev)) continue;
          const raw = match[0].replace(/[.,;:!?)\]}'"]+$/, '');
          if (!raw || raw === '/' || raw === '~/') continue;
          addLink(startIndex, raw, 'path');
        }

        callback(links.length ? links : undefined);
      },
    };
    bindLinkModifierKeys();
    refreshLinkProvider();
  }

  function write(text, rec) {
    const target = (rec && rec.term) || term;
    if (target) target.write(text);
    scheduleGutter();
  }

  /* 左侧行号（默认关闭）：给可见的每一行编号（两位，不足补 0），随滚动 / 重绘更新。 */
  let gutterRaf = null;
  function renderGutter() {
    if (!gutterEl) return;
    // 行号栏始终贴在窗口最左侧，只给主终端（分屏后位于最左 / 最上）编号；
    // 副终端不加行号，避免在右侧重复显示。
    const primary = paneRecords[0];
    const targetTerm = (primary && primary.term) || term;
    if (!showLines || !targetTerm) {
      gutterEl.textContent = '';
      gutterEl.classList.add('hidden');
      return;
    }
    gutterEl.classList.remove('hidden');
    // 按「当前窗口」编号：第一行永远是 1（不随滚动变化）。
    gutterEl.textContent = '';
    for (let i = 0; i < targetTerm.rows; i += 1) {
      const number = String(i + 1).padStart(2, '0');
      gutterEl.appendChild(el('div', { class: 'term-gutter-line' }, number));
    }
  }

  function scheduleGutter() {
    if (gutterRaf) return;
    gutterRaf = requestAnimationFrame(() => {
      gutterRaf = null;
      renderGutter();
    });
  }

  /* 文件夹按钮随文件面板的状态变化：无 ssh 目标时禁用、连接中变暗、展开时高亮。 */
  function applyFilesState(state) {
    if (!filesBtn) return;
    filesBtn.disabled = !state.enabled;
    filesBtn.style.opacity = state.enabled ? '' : '0.4';
    filesBtn.style.color = state.open ? 'var(--color-accent)' : '';
    filesBtn.classList.toggle('loading', Boolean(state.connecting));
  }

  /* 在终端会话里执行 `cd <path>`（文件面板目录树右键「进入该目录」/ cd 历史共用）。 */
  function shellQuote(value) {
    const text = String(value || '');
    if (/^[A-Za-z0-9_@%+=:,./~-]+$/.test(text)) return text;
    return `'${text.replace(/'/g, `'\\''`)}'`;
  }

  function cdInTerminal(path) {
    if (!sessionId || !path) return;
    window.ships.terminal.input(sessionId, `cd ${shellQuote(path)}\r`);
    if (term) term.focus();
  }

  /* 跟踪用户在终端里输入的命令行：提交的命令若是纯 `cd …`，且文件面板已展开，
     就让它跟随到该目录（路径不存在时静默不变）。 */
  let typedLine = '';
  /* 读取 xterm 当前行「光标之前」的文本：既包含 shell 回显 / Tab 补全后的真实命令，
     又排除光标之后的自动建议（zsh autosuggestion 之类的灰色提示）。 */
  function currentLineText(targetTerm) {
    const t = targetTerm || term;
    if (!t) return '';
    const buffer = t.buffer.active;
    const line = buffer.getLine(buffer.baseY + buffer.cursorY);
    if (!line) return '';
    return line.translateToString(false, 0, buffer.cursorX);
  }

  /* 去掉提示符，取出提示符之后的命令部分（最后一个 # / $ / % / > 之后）。 */
  function commandFromRendered(rendered) {
    const text = String(rendered || '');
    let index = -1;
    for (const marker of ['# ', '$ ', '% ', '> ']) {
      const at = text.lastIndexOf(marker);
      if (at > index) index = at;
    }
    return (index >= 0 ? text.slice(index + 2) : text).trim();
  }

  function submitLine(line, rec) {
    // 以终端当前行（回显后的真实内容，含 Tab 补全）为准；解析不出再退回键入跟踪。
    const target = rec || activeRecord;
    const rendered = commandFromRendered(currentLineText(target && target.term));
    const candidate = /^\s*cd(?:\s|$)/.test(rendered) ? rendered : line;
    const match = /^\s*cd(?:\s+(.*))?\s*$/.exec(candidate || '');
    if (!match || !filesApi || target !== activeRecord) return;
    filesApi.followCd(match[1] == null ? '' : match[1]);
    if (transferApi) transferApi.followCd(match[1] == null ? '' : match[1]);
  }
  function trackLine(data, rec) {
    const target = rec || activeRecord;
    if (!target) return;
    // 跳过 ANSI 转义序列（箭头 / 括号粘贴 \x1b[200~ 等），否则会污染命令行。
    for (let i = 0; i < data.length; i += 1) {
      const ch = data[i];
      if (ch === '\u001b') {
        i += 1;
        while (i < data.length && !/[A-Za-z~]/.test(data[i])) i += 1;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        submitLine(target.typedLine, target);
        target.typedLine = '';
      } else if (ch === '\u007f' || ch === '\b') {
        target.typedLine = target.typedLine.slice(0, -1);
      } else if (ch === '\u0003' || ch === '\u0015') {
        target.typedLine = '';
      } else if (ch >= ' ') {
        target.typedLine += ch;
      }
    }
  }

  /* --------------------- 内联命令（\v / \vessel） ---------------------
     行首输入 `\` 时先暂存不发：紧跟 `v` / `vessel` 则进入内联命令模式，由客户端
     本地回显并执行，全程不经过 pty-bridge；否则把暂存字符原样转发给 shell。
     仅在普通缓冲区（非 vim / less 等全屏程序）且提示符后为空时触发。 */
  const META_TRIGGER_PREFIXES = new Set(['v', 've', 'ves', 'vess', 'vesse', 'vessel']);
  const META_SHORT = {
    '-t': 'trans',
    "--trans": "trans",
    '-s': 'sftp',
    "--sftp": "sftp",
    '-u': 'upload',
    "--upload": "upload",
    '-i': 'iterm',
    "--iterm": "iterm",
    '-p': 'split',
    "--split": "split",
    '-o': 'open',
    "--open": "open",
    '-w': 'save',
    "--save": "save",
    '-x': 'exit',
    "--exit": "exit",
    '-c': 'ssh',
    "--ssh": "ssh",
    '-e': 'edit',
    "--edit": "edit",
  };

  function metaNewState() {
    return { mode: 'idle', word: '', buffer: '', echo: 0 };
  }

  /* 擦除本地回显（不发 PTY）：退格 + 空格 + 退格，光标回到原位置。 */
  function metaEraseEcho(rec) {
    const count = rec && rec.meta ? rec.meta.echo : 0;
    if (!count) return;
    write('\b \b'.repeat(count), rec);
    rec.meta.echo = 0;
  }

  function metaCanStart(rec) {
    if (!rec || !rec.term || !rec.sessionId || ballMode) return false;
    const buffer = rec.term.buffer && rec.term.buffer.active;
    if (buffer && buffer.type !== 'normal') return false; // 全屏程序中不拦截
    return commandFromRendered(currentLineText(rec.term)) === '';
  }

  function forwardInput(data, rec) {
    if (!data) return;
    trackLine(data, rec);
    if (rec.sessionId) window.ships.terminal.input(rec.sessionId, data);
    else startSessionFor(rec);
  }

  /* 输出正文：行首换行（接在刚输入的命令行之后），**结尾不留空行** ——
     末尾的换行由随后发给 shell 的空回车补上，提示符正好落在最后一行下面。 */
  function metaPrint(rec, text) {
    const body = Array.isArray(text) ? text.join('\r\n') : String(text || '');
    write(`\r\n${body}`, rec)
  }

  /* 内联命令结束后让 shell 重新打印提示符（发送空回车，不产生 ^C）。 */
  function metaReprintPrompt(rec) {
    if (rec && rec.sessionId) window.ships.terminal.input(rec.sessionId, '\r');
  }

  /* usage 排版参照 curl --help：Usage 行 + 子命令列表（命令名 + 短选项对齐）+ 示例 + 结尾提示。 */
  function metaUsage() {
    const commands = [
      ["-t, trans", "Open File Transfer; connect and start in the current directory"],
      ["-s, sftp", "Open the embedded file manager in the current directory"],
      ["-u, upload", "Upload files to the current directory"],
      ["-i, iterm", "Open the current SSH session in iTerm and close this terminal"],
      ["-p, split", "Split vertically; add \"h\" to split horizontally"],
      ["-o, open", "Open a new terminal window"],
      ["-w, save", "Save the terminal buffer to the data folder and open it"],
      ["-x, exit", "Destroy this terminal"],
      ["-e, edit", "Create a new local file in the download folder and open it"],
      ["-c, ssh", "Quick-connect in a new terminal; <user@host> [password]"],
    ];
    const width = Math.max(...commands.map((row) => row[0].length))
    const lines = [
      "Usage: \\v <command> [args] or \\v -<flag> [args]",
      "",
      "Commands:",
    ]
    for (const [name, desc] of commands) {
      lines.push(` ${name.padEnd(width)}  ${desc}`)
    }
    lines.push("")
    lines.push("Examples:")
    lines.push(" \\v trans")
    lines.push(" \\v split h")
    lines.push(" \\v ssh root@10.0.0.5 \"secret\"")
    lines.push("")
    lines.push("Each command has a short flag, e.g. \\v trans is \\v -t.")
    lines.push("Use \"\\v <command>\" to run a command.")
    return lines;
  }

  function metaTokenize(text) {
    const tokens = [];
    let current = '';
    let quote = '';
    let started = false;
    for (const ch of String(text || '')) {
      if (quote) {
        if (ch === quote) quote = '';
        else current += ch;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        started = true;
      } else if (ch === ' ' || ch === '\t') {
        if (started || current) {
          tokens.push(current);
          current = '';
          started = false;
        }
      } else {
        current += ch;
        started = true;
      }
    }
    if (started || current) tokens.push(current);
    return tokens;
  }

  function metaCommandName(token) {
    const value = String(token || '');
    return META_SHORT[value] || value.toLowerCase();
  }

  function metaFullBufferText(target) {
    const t = target || term;
    if (!t) return '';
    const buffer = t.buffer.active;
    const lines = [];
    for (let i = 0; i < buffer.length; i += 1) {
      const line = buffer.getLine(i);
      lines.push(line ? line.translateToString(true) : '');
    }
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    return lines.join('\n');
  }

  function metaSshParts(value) {
    let user = '';
    let rest = String(value || '');
    const at = rest.lastIndexOf('@');
    if (at >= 0) {
      user = rest.slice(0, at);
      rest = rest.slice(at + 1);
    }
    let host = rest;
    let port = 22;
    const bracketed = /^\[(.+)\](?::(\d+))?$/.exec(rest);
    if (bracketed) {
      host = bracketed[1];
      port = Number(bracketed[2]) || 22;
    } else if (rest.indexOf(':') === rest.lastIndexOf(':') && rest.includes(':')) {
      const index = rest.lastIndexOf(':');
      const tail = rest.slice(index + 1);
      if (/^\d+$/.test(tail)) {
        host = rest.slice(0, index);
        port = Number(tail) || 22;
      }
    }
    return { user, host, port };
  }

  function metaNeedSsh(rec) {
    metaPrint(rec, 'No SSH connection is active.');
    metaReprintPrompt(rec);
  }

  async function runMetaCommand(rec, line) {
    const tokens = metaTokenize(line);
    if (!tokens.length) {
      metaPrint(rec, metaUsage());
      metaReprintPrompt(rec);
      return;
    }
    const command = metaCommandName(tokens[0]);
    const arg = tokens[1] || '';

    if (command === 'trans') {
      if (!sshTarget) return metaNeedSsh(rec);
      // 默认打开**内嵌**的文件传输面板（穿梭框）；没有内嵌面板时退回独立窗口。
      if (transferApi) {
        transferApi.setSshTarget(sshTarget);
        await transferApi.show();
        metaPrint(rec, 'File transfer panel opened.');
      } else {
        const dir = filesApi && filesApi.getCwd ? filesApi.getCwd() : '';
        if (window.ships.transferWindow) {
          await window.ships.transferWindow.open({ target: String(sshTarget || ''), path: dir || '' });
        }
        metaPrint(rec, 'File Transfer opened.');
      }
      metaReprintPrompt(rec);
      return;
    }

    if (command === 'sftp' || command === 'upload') {
      // 未连接 SSH：直接打开**独立文件管理窗口**（窗口内可选择主机再连接）。
      if (!sshTarget) {
        if (window.ships.fileWindow) window.ships.fileWindow.open('', '');
        metaPrint(rec, 'No SSH connection is active; opened the File Manager window.');
        metaReprintPrompt(rec);
        return;
      }
      if (command === 'sftp') {
        if (filesApi && !(typeof filesApi.isOpen === 'function' && filesApi.isOpen())) filesApi.toggle();
        metaPrint(rec, 'File manager opened.');
      } else {
        if (filesApi && typeof filesApi.uploadHere === 'function') filesApi.uploadHere();
        metaPrint(rec, 'Select files to upload.');
      }
      metaReprintPrompt(rec);
      return;
    }

    if (command === 'iterm') {
      if (!sshTarget || !window.ships.ssh || typeof window.ships.ssh.openIterm !== 'function') {
        const result = await window.ships.terminal.openIterm();
        if (result && result.ok === false) {
          metaPrint(rec, `iTerm handoff failed: ${result.error || 'error'}`);
          metaReprintPrompt(rec);
        }
        return;
      }
      const dir = filesApi && filesApi.getCwd ? filesApi.getCwd() : '';
      const result = await window.ships.ssh.openIterm({ alias: sshTarget, path: dir || '' });
      if (result && result.ok === false) {
        metaPrint(rec, `iTerm handoff failed: ${result.error || 'error'}`);
        metaReprintPrompt(rec);
      }
      return;
    }

    if (command === 'split') {
      if (splitActive()) {
        metaPrint(rec, 'The terminal is already split.');
        metaReprintPrompt(rec);
        return;
      }
      const horizontal = arg === 'h' || arg === 'horizontal';
      metaPrint(rec, horizontal ? 'Horizontal split.' : 'Vertical split.');
      metaReprintPrompt(rec);
      splitTerminal(horizontal ? 'horizontal' : 'vertical');
      return;
    }

    if (command === 'open') {
      openTerminalWithNewBall();
      metaPrint(rec, 'New terminal window opened.');
      metaReprintPrompt(rec);
      return;
    }

    if (command === 'save') {
      const text = metaFullBufferText(rec.term);
      const result = await window.ships.terminal.saveBuffer(text)
      if (result && result.ok) metaPrint(rec, `Saved to ${result.path}`)
      else metaPrint(rec, `Save failed: ${(result && result.error) || 'error'}`);
      metaReprintPrompt(rec);
      return;
    }

    if (command === 'exit') {
      window.ships.terminal.destroy();
      return;
    }

    if (command === 'edit') {
      if (!window.ships.fileEditor || typeof window.ships.fileEditor.newLocal !== 'function') {
        metaPrint(rec, 'Editor is unavailable.');
        metaReprintPrompt(rec);
        return;
      }
      const result = await window.ships.fileEditor.newLocal();
      if (result && result.ok) metaPrint(rec, `Opened a new file: ${result.path}`)
      else metaPrint(rec, `Cannot create file: ${(result && result.error) || 'error'}`);
      metaReprintPrompt(rec);
      return;
    }

    if (command === 'ssh') {
      if (!arg) {
        metaPrint(rec, ['Usage: \\v ssh <user@host> [password]']);
        metaReprintPrompt(rec);
        return;
      }
      const parts = metaSshParts(arg);
      if (!parts.host) {
        metaPrint(rec, ['Usage: \\v ssh <user@host> [password]']);
        metaReprintPrompt(rec);
        return;
      }
      const result = await window.ships.ssh.quickConnect({
        user: parts.user,
        hostName: parts.host,
        port: parts.port,
        password: tokens[2] || '',
        inCurrentTerminal: false,
      });
      if (result && result.ok) metaPrint(rec, `Connecting to ${result.alias} in a new terminal…`);
      else metaPrint(rec, `Quick connect failed: ${(result && result.error) || 'error'}`);
      metaReprintPrompt(rec);
      return;
    }

    metaPrint(rec, [`Unknown command: ${tokens[0]}`, '', ...metaUsage()]);
    metaReprintPrompt(rec);
  }

  /* 返回 true 表示输入已被内联命令接管（不再发给 PTY）。 */
  function handleMetaInput(data, rec) {
    if (!data || !rec || !rec.meta) return false;
    const state = rec.meta;

    if (state.mode === 'idle') {
      if (data === '\\' && metaCanStart(rec)) {
        state.mode = 'slash';
        return true;
      }
      return false;
    }

    if (state.mode === 'slash') {
      const first = data[0];
      if (first === 'v') {
        state.mode = 'word';
        state.word = 'v';
        state.echo = 2;
        write('\\v', rec);
        if (data.length > 1) handleMetaInput(data.slice(1), rec);
        return true;
      }
      if (first === '\u007f' || first === '\b') {
        metaEraseEcho(rec);
        state.mode = 'idle';
        return true;
      }
      state.mode = 'idle';
      forwardInput(`\\${data}`, rec);
      return true;
    }

    if (state.mode === 'word') {
      for (let i = 0; i < data.length; i += 1) {
        const ch = data[i];
        if (ch === ' ' || ch === '\t') {
          if (state.word === 'v' || state.word === 'vessel') {
            state.mode = 'capture';
            state.buffer = '';
            write(' ', rec);
            state.echo += 1;
            if (data.length > i + 1) handleMetaInput(data.slice(i + 1), rec);
            return true;
          }
          const held = `\\${state.word}`;
          metaEraseEcho(rec);
          state.mode = 'idle';
          forwardInput(held + data.slice(i), rec);
          return true;
        }
        if (ch === '\r' || ch === '\n') {
          if (state.word === 'v' || state.word === 'vessel') {
            state.mode = 'idle';
            state.echo = 0;
            metaPrint(rec, metaUsage());
            metaReprintPrompt(rec);
            return true;
          }
          metaEraseEcho(rec);
          state.mode = 'idle';
          forwardInput(`\\${state.word}${data.slice(i)}`, rec);
          return true;
        }
        if (ch === '\u007f' || ch === '\b') {
          state.word = state.word.slice(0, -1);
          if (state.echo > 0) {
            write('\b \b', rec);
            state.echo -= 1;
          }
          if (!state.word) state.mode = 'slash';
          continue;
        }
        if (ch === '\u001b') {
          metaEraseEcho(rec);
          state.mode = 'idle';
          return true;
        }
        state.word += ch;
        if (!META_TRIGGER_PREFIXES.has(state.word)) {
          metaEraseEcho(rec);
          state.mode = 'idle';
          forwardInput(`\\${state.word}${data.slice(i + 1)}`, rec);
          return true;
        }
        write(ch, rec);
        state.echo += 1;
      }
      return true;
    }

    if (state.mode === 'capture') {
      for (let i = 0; i < data.length; i += 1) {
        const ch = data[i];
        if (ch === '\r' || ch === '\n') {
          const line = state.buffer;
          state.mode = 'idle';
          state.buffer = '';
          state.echo = 0;
          void runMetaCommand(rec, line);
          return true;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (state.buffer) {
            state.buffer = state.buffer.slice(0, -1);
            write('\b \b', rec);
            state.echo = Math.max(0, state.echo - 1);
          }
          continue;
        }
        if (ch === '\u001b') {
          metaEraseEcho(rec);
          state.mode = 'idle';
          return true;
        }
        if (ch === '\u0003') {
          metaEraseEcho(rec);
          state.mode = 'idle';
          forwardInput('\u0003', rec);
          return true;
        }
        if (ch >= ' ') {
          state.buffer += ch;
          write(ch, rec);
          state.echo += 1;
        }
      }
      return true;
    }

    return false;
  }

  /* Only tell the PTY about a real size change: a redundant resize makes the shell
     redraw and looks like the view jumping while scrolling. */
  function syncPtySizeFor(rec) {
    if (!rec || !rec.term || !rec.sessionId) return;
    if (rec.term.cols === rec.lastCols && rec.term.rows === rec.lastRows) return;
    rec.lastCols = rec.term.cols;
    rec.lastRows = rec.term.rows;
    window.ships.terminal.resize(rec.sessionId, rec.term.cols, rec.term.rows);
    if (rec === activeRecord) {
      lastCols = rec.lastCols;
      lastRows = rec.lastRows;
    }
  }

  function syncPtySize() {
    syncPtySizeFor(activeRecord);
  }

  /* 对单块终端执行 fit（每块终端的可用区域不同，分屏时必须分别处理）。
     记录自己的 host 尺寸键，避免无变化的重复 fit（重复 resize 会让 shell 重绘）。 */
  function fitRecord(rec, force) {
    if (!rec || !rec.fit || !rec.term || !rec.host || ballMode) return;
    const rect = rec.host.getBoundingClientRect();
    const key = `${Math.round(rect.width)}x${Math.round(rect.height)}`;
    if (!force && key === rec.lastHostKey) return;
    rec.lastHostKey = key;
    rec.fit.fit();
    fitColumnsFor(rec);
    syncPtySizeFor(rec);
  }

  function fitIfNeeded(force, snapOptions) {
    if (ballMode) return;
    for (const rec of paneRecords) fitRecord(rec, force);
    const opts = snapOptions || {};
    // 分屏时窗口内容由两块终端组成，整窗「按整格收缩」的 chrome 计算不再成立，跳过。
    if (!splitActive() && !opts.skipSnap) snapExactSize(Boolean(opts.allowCustomZoom));
    updateRowHeightVar();
    scheduleGutter();
    if (sizeEl && !sizeEl.classList.contains('hidden')) showSizeBadge();
  }

  /* 行号栏每行的高度 = 终端实测单元格高度（写 CSS 变量 --term-row-h）。 */
  function updateRowHeightVar() {
    // 行号栏只服务主终端：行高始终取主终端的实测值（分屏时也不会跟副终端走）。
    const primary = paneRecords[0];
    const { height } = readCellSize(primary && primary.term, primary && primary.host);
    if (height) document.documentElement.style.setProperty('--term-row-h', `${height}px`);
  }

  /* 按实测余量对齐窗口高度：终端网格取整后底部会剩 leftover（0 ~ 行高-1）。
     拖动过程中不干预（下边框严格跟手），停手 150ms 后由这里把差额补掉，
     让最后一行紧贴窗口下边缘。余量 < 1px 时不动。 */
  /* 单元格尺寸：优先用 xterm 的渲染尺寸（css.cell，稳定、不随列数变化）；
     退化时才用「屏幕宽 / 列数」——后者会随列数取整而抖动，导致窗口反复微调。
     返回 CSS px 的 { width, height }。 */
  function readCellSize(targetTerm, targetHost) {
    const t = targetTerm || term;
    const el = targetHost || host;
    if (!t || !el) return { width: 0, height: 0 };
    const dims = t._core && t._core._renderService && t._core._renderService.dimensions;
    let width = dims && dims.css && dims.css.cell ? dims.css.cell.width : 0;
    let height = dims && dims.css && dims.css.cell ? dims.css.cell.height : 0;
    const rowsEl = el.querySelector('.xterm-rows');
    const firstRow = rowsEl && rowsEl.firstElementChild;
    if (!height && firstRow) height = firstRow.getBoundingClientRect().height;
    if (!width) {
      const screenEl = el.querySelector('.xterm-screen');
      width = screenEl && t.cols ? screenEl.getBoundingClientRect().width / t.cols : 0;
    }
    return { width, height };
  }

  /* FitAddon 只要 scrollback > 0 就固定预留 14px（给 overview ruler），会把终端挤得比
     窗口窄、右侧空出一条白边（我们本来就隐藏滚动条）。这里按真实可用宽度自己算列数。 */
  function fitColumnsFor(rec) {
    if (!rec || !rec.term || !rec.term.cols || !rec.host) return;
    const { width: cellWidth } = readCellSize(rec.term, rec.host);
    if (!cellWidth) return;
    const cols = Math.max(2, Math.floor(rec.host.clientWidth / cellWidth));
    if (cols !== rec.term.cols) rec.term.resize(cols, rec.term.rows);
  }

  function fitColumns() {
    fitColumnsFor(activeRecord);
  }

  /* 把窗口内容尺寸对齐到「终端区 = 列宽×列数 / 行高×行数 + chrome」：
     - 余量为正（底部 / 右侧剩一条带）→ 收窗口；
     - 余量为负（最后一行 / 列被裁掉一点）→ 放窗口。
     chrome = 窗口内容尺寸 − 终端区尺寸（头栏 / 分隔线 / 文件面板 / 状态栏等固定部分）。 */
  function snapExactSize(allowCustomZoom) {
    if (!term || !term.rows || !term.cols || !host) return;
    if (dragSuspected) return; // 拖动中：等松手（主进程会发 recalibrate）后再对齐
    const { width: cellWidth, height: cellHeight } = readCellSize();
    if (!cellHeight || !cellWidth) return;
    const chromeHeight = window.innerHeight - host.clientHeight;
    const chromeWidth = window.innerWidth - host.clientWidth;
    // 四舍五入到最近的整行 / 整列：余量超过半格就补一行 / 一列，否则收掉余量。
    const rowsTarget = Math.max(1, Math.round(host.clientHeight / cellHeight));
    const colsTarget = Math.max(1, Math.round(host.clientWidth / cellWidth));
    const targetHeight = Math.round(chromeHeight + rowsTarget * cellHeight);
    const targetWidth = Math.round(chromeWidth + colsTarget * cellWidth);
    const payload = {};
    // 变化需 ≥2px 才动，避免 1px 的取整抖动（cell 尺寸稳定后本不该抖，加个死区更保险）。
    if (Math.abs(targetHeight - window.innerHeight) >= 2) payload.height = targetHeight;
    if (Math.abs(targetWidth - window.innerWidth) >= 2) payload.width = targetWidth;
    if (!Object.keys(payload).length) return;
    // 双击最小化临时态下平时禁止整格对齐以保持动画目标精确；
    // 进入 / 恢复临时态完成后的那一次显式适配允许放行（见 zoomSnapPending）。
    if (allowCustomZoom) payload.allowCustomZoom = true;
    const snap = window.ships && window.ships.terminal && window.ships.terminal.snapSize;
    if (typeof snap === 'function') snap(payload);
  }

  /* iTerm 式：拖动 / 缩放期间在头栏中间显示「列 × 行」，停手 700ms 后隐藏。
     刚调过字号时同时带上字号（Cmd +/- 的反馈）。 */
  function showBadge(text) {
    if (!sizeEl || !term) return;
    sizeEl.textContent = text;
    sizeEl.classList.remove('hidden');
    clearTimeout(sizeBadgeTimer);
    sizeBadgeTimer = setTimeout(() => sizeEl.classList.add('hidden'), 700);
  }

  function showSizeBadge() {
    if (!sizeEl || !term) return;
    const suffix = fontBadge && Date.now() < fontBadge.until ? ` · ${fontBadge.text}` : '';
    showBadge(`${term.cols}×${term.rows}${suffix}`);
  }

  function showFontBadge(value) {
    fontBadge = { text: `${value}px`, until: Date.now() + 900 };
    showBadge(fontBadge.text);
  }

  /* 当前实际生效的字号：最小窗口临时态下固定 12px，其余时候取设置同步来的 fontSize。
     fontSize 始终保持为「底层字号」；临时 12px 不写回设置，退出临时态即恢复。 */
  function effectiveFontSize() {
    return miniZoomActive ? ZOOM_MINI_FONT_SIZE : fontSize;
  }

  function applyFontSize(value, snapOptions) {
    if (!term) return;
    for (const rec of paneRecords) {
      if (rec.term) rec.term.options.fontSize = value;
    }
    applyHeaderFontSize(value);
    fitIfNeeded(true, snapOptions);
    syncPtySize();
  }

  /* 头栏字号 = 终端字号（完全一致，不再夹取 10–20px）；高度按字号线性映射（×1.6），
     仅保留下限。内嵌文件管理 / 文件传输面板共用同一个 --file-font-size（= 终端字号），
     因此面板文字始终与终端同号；面板内所有固定 px 尺寸按 --fm-unit 等比换算
     （见 styles/constants.css 的 --fm-unit），放大字号时整体等比放大、比例不变。
     --fm-scale 是纯数字的缩放系数（终端字号 ÷ 基准字号），供「用户可拖动的 px 布局值」
     （目录树宽 / 各列列宽 / 目录树缩进）换算。 */
  function applyHeaderFontSize(value) {
    const size = Math.max(FONT_MIN, Math.min(FONT_MAX, Number(value) || FONT_DEFAULT));
    const headerHeight = Math.max(HEADER_HEIGHT_MIN, Math.round(size * HEADER_HEIGHT_RATIO));
    const base = C.FILE_PANEL_BASE_FONT_SIZE || 12;
    document.documentElement.style.setProperty('--term-header-font-size', `${size}px`);
    document.documentElement.style.setProperty('--term-header-height', `${headerHeight}px`);
    document.documentElement.style.setProperty('--file-font-size', `${size}px`);
    document.documentElement.style.setProperty('--fm-scale', (size / base).toFixed(4));
    positionSearchPanel();
    // 通知内嵌面板：字号变了，面板最小高度要跟着重算（见 scripts/terminal-files.js）。
    document.documentElement.dispatchEvent(
      new CustomEvent(FONT_SIZE_EVENT, { detail: { fontSize: size } })
    );
  }

  function fontFamilyValue(family) {
    const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace';
    const name = String(family || '').trim();
    return name ? `"${name.replace(/"/g, '\\"')}", ${mono}` : mono;
  }

  function applyFontFamily(family) {
    if (!term) return;
    const value = fontFamilyValue(family);
    for (const rec of paneRecords) {
      if (rec.term) rec.term.options.fontFamily = value;
    }
    document.documentElement.style.setProperty('--term-font-family', value);
    fitIfNeeded(true);
    syncPtySize();
  }

  /* 字号 / 字体来源是设置 → 终端（Cmd +/- 也写回设置，这里跟随）。
     只有设置里的值真的变化时才覆盖当前值，免得别的设置变更把临时缩放顶掉。 */
  function syncFontSizeSetting(next) {
    const wanted = Math.max(FONT_MIN, Math.min(FONT_MAX, (next && next.terminalFontSize) || FONT_DEFAULT));
    if (wanted !== settingsFontSize) {
      settingsFontSize = wanted;
      fontSize = wanted;
      applyFontSize(effectiveFontSize());
    }
    const wantedFamily = String((next && next.terminalFontFamily) || '');
    if (wantedFamily !== settingsFontFamily) {
      settingsFontFamily = wantedFamily;
      applyFontFamily(settingsFontFamily);
    }
  }

  /* Cmd +/+/-（menu.js / zoom-changed 路由到这里）：直接修改**设置里的字号**（写回 settings，
     持久化，重开终端也生效），不改页面缩放因子 —— 页面缩放固定为 1；头栏/图标随字号缩放。
     同时在头栏中间显示新字号。 */
  function zoomFont(direction) {
    let value;
    if (direction === 'reset') value = FONT_DEFAULT;
    else value = fontSize + (direction === 'in' ? 1 : -1);
    value = Math.max(FONT_MIN, Math.min(FONT_MAX, value));
    if (value === fontSize) return;
    showFontBadge(value);
    window.ships.setSettings({ terminalFontSize: value });
  }

  function scheduleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitIfNeeded, 150);
  }

  /* 上报用户事件（写入事件日志 vessel-events.log，与主日志分离）。 */
  function reportEvent(kind, message, fields) {
    try {
      if (!window.ships || typeof window.ships.event !== 'function') return;
      window.ships.event(kind, message, fields);
    } catch (err) {
      /* ignore */
    }
  }

  /* 窗口尺寸变化时把「字体大小 / 行高 / 窗口大小」写到控制台与 vessel.log（节流 250ms）。 */
  function logWindowMetrics() {
    if (!term || !host) return;
    const { width: cellWidth, height: cellHeight } = readCellSize();
    const lineHeight = Math.round(cellHeight * 100) / 100;
    const colWidth = Math.round(cellWidth * 100) / 100;
    const message =
      `[term-metrics] font=${term.options.fontSize}px lineHeight=${lineHeight}px colWidth=${colWidth}px ` +
      `window=${window.outerWidth}x${window.outerHeight} content=${window.innerWidth}x${window.innerHeight} ` +
      `cols=${term.cols} rows=${term.rows}`;
    if (window.ships && typeof window.ships.log === 'function') window.ships.log(message);
  }

  /* 窗口尺寸变化：立刻标记「正在调整」抑制对齐，等停顿 300ms（= 松手）后重新 fit 并按
     「终端区 = 行高×行数 / 列宽×列数 + chrome」对齐，同时打印度量日志。
     不再依赖 will-resize / recalibrate（不同平台/版本不一定触发）。 */
  function onWindowResize() {
    if (ballMode) return;
    dragSuspected = true;
    clearTimeout(metricsTimer);
    metricsTimer = setTimeout(() => {
      dragSuspected = false;
      // 双击最小化 / 恢复动画结束后做一次显式的行高适配（临时态下也放行），
      // 确保终端铺满、不留下半行空白。
      const opts = zoomSnapPending ? { allowCustomZoom: true } : null;
      zoomSnapPending = false;
      fitIfNeeded(true, opts);
      logWindowMetrics();
    }, 120);
  }

  async function startSessionFor(rec) {
    if (!rec || !rec.term || rec.sessionId || rec.starting) return;
    rec.starting = true;
    let result = null;
    try {
      result = await window.ships.terminal.start(rec.term.cols, rec.term.rows, shellPath);
    } finally {
      rec.starting = false;
    }
    if (!result || !result.ok) {
      write(
        `\r\n${ANSI.error}${i18n.t('terminalWin.failed', { error: (result && result.error) || 'error' })}${ANSI.reset}\r\n`,
        rec
      );
      return;
    }
    rec.sessionId = result.id;
    // the PTY was created with the current size: remember it so we do not resize again
    rec.lastCols = rec.term.cols;
    rec.lastRows = rec.term.rows;
    rec.sshTarget = '';
    if (rec === activeRecord) {
      sessionId = rec.sessionId;
      lastCols = rec.lastCols;
      lastRows = rec.lastRows;
      sshTarget = '';
      setPanelsSshTarget('');
      renderHeaderTitle();
      window.ships.terminal.setActiveSession(rec.sessionId);
    }
    ballElapsedAccum = 0;
    ballTaskEnded = false;
    syncBallClock();
  }

  function startSession() {
    return startSessionFor(activeRecord);
  }

  /* 切换 SSH 前重建 shell：仅当当前已经处在 SSH 会话里（sshTarget 非空）时销毁当前
     PTY / shell 并重新创建一个登录 shell；仍停留在系统 shell 时保留原会话直接注入命令。 */
  async function restartSessionForSsh() {
    const rec = activeRecord;
    if (!rec || !rec.term) return false;
    const oldId = rec.sessionId;
    rec.sessionId = '';
    rec.sshTarget = '';
    sessionId = '';
    sshTarget = '';
    setPanelsSshTarget('');
    renderHeaderTitle();
    if (oldId) {
      try {
        await window.ships.terminal.kill(oldId);
      } catch (err) {
        /* ignore */
      }
    }
    // 不清屏：保留原有输出，只提示一行灰色的重建信息。
    write(`\r\n${ANSI.meta}${i18n.t('terminalWin.restarting')}${ANSI.reset}\r\n`);
    await startSessionFor(rec);
    return Boolean(rec.sessionId);
  }

  /* 行号开关（头栏 eye 按钮与右键菜单共用）：切换后重新 fit + 整格对齐。 */
  function toggleLineNumbers() {
    showLines = !showLines;
    document.body.classList.toggle('show-lines', showLines);
    renderHeader();
    fitIfNeeded(true);
  }

  function renderHeader() {
    linesBtn.innerHTML = (showLines ? Icons.eyeOff : Icons.eye)(15);
    linesBtn.style.color = showLines ? 'var(--color-accent)' : '';
    linesBtn.setAttribute('data-tip', i18n.t(showLines ? 'terminalWin.linesOn' : 'terminalWin.linesOff'));
    filesBtn.innerHTML = Icons.folder(15);
    if (fileWindowBtn) {
      fileWindowBtn.innerHTML = Icons.folder(15);
      fileWindowBtn.setAttribute('data-tip', i18n.t('terminalWin.fileWindow'));
    }
    itermBtn.innerHTML = Icons.terminal(15);
    splitBtn.innerHTML = Icons.newWindow(15);
    splitBtn.setAttribute('data-tip', i18n.t('terminalWin.newWindow'));
    if (splitToggleBtn) {
      // 图标反映当前布局：默认 / 左右分割用 split-vertical，上下分割用 split-horizontal；
      // 下一次点击的含义见 data-tip（分割 → 切换布局 → 关闭副终端）。
      const horizontal = splitActive() && splitOrientation === 'horizontal';
      splitToggleBtn.innerHTML = horizontal ? Icons.splitHorizontal(15) : Icons.splitVertical(15);
      const tip = !splitActive()
        ? 'terminalWin.splitToggleVertical'
        : horizontal
          ? 'terminalWin.splitToggleClose'
          : 'terminalWin.splitToggleHorizontal';
      splitToggleBtn.setAttribute('data-tip', i18n.t(tip));
    }
    if (pinBtn) {
      pinBtn.innerHTML = (ballPinned ? Icons.pin : Icons.pinOff)(15);
      pinBtn.style.color = ballPinned ? 'var(--color-accent)' : '';
      pinBtn.setAttribute('data-tip', i18n.t(ballPinned ? 'terminalWin.pinBallOn' : 'terminalWin.pinBallOff'));
    }
    // 自绘小红绿灯的符号（尺寸交给 CSS，见 #term-lights svg）
    lightClose.innerHTML = Icons.trafficClose(6);
    lightMinimize.innerHTML = Icons.trafficMinimize(6);
    lightZoom.innerHTML = Icons.trafficZoom(6);
  }

  /* 窗口失焦时红绿灯变灰（与系统观感一致）；同时切换底色透明度（聚焦 / 失焦两档）。
     聚焦状态由 focus / blur 事件显式维护（不依赖事件里 document.hasFocus() 的时序）。 */
  let windowFocused = document.hasFocus();
  function syncWindowFocus(focused) {
    windowFocused = typeof focused === 'boolean' ? focused : document.hasFocus();
    document.documentElement.dataset.windowFocus = windowFocused ? 'on' : 'off';
    applyTerminalOpacity(false);
  }

  /* ---------------------------- 头部 SSH 下拉 ----------------------------
     右侧图标区最左边：列出 ~/.ssh/config 的主机（用户名@主机地址），选中就在**当前终端**
     里执行 `ssh …`（注入到正在运行的 shell，不会重建终端 / 不新开窗口）。可以重复选同一台
     主机来重连 —— 每次选择都会重新执行。 */
  function setupSshPicker() {
    const actions = document.getElementById('term-actions');
    if (!actions) return null;

    const picker = window.ShipsUI.createSelect({
      options: [],
      value: '',
      placeholder: i18n.t('terminalWin.sshPlaceholder'),
      align: 'right',
      className: 'select-compact shrink-0',
      matchTrigger: true,
      onChange: (alias) => {
        void connectSshHost(alias);
      },
    });
    picker.el.classList.add('term-ssh-picker');
    actions.insertBefore(picker.el, actions.firstChild);
    return picker;
  }

  async function connectSshHost(alias) {
    if (!alias) return;
    // 已在 SSH 会话中切换主机：先销毁当前 shell 并重建（旧 ssh 会话不残留、不会嵌套），
    // 新 shell 就绪后再执行 ssh。仍在系统 shell 时直接注入，不重建。
    if (sshTarget) {
      // startSession() 失败时已在终端里显示具体原因；此时不再执行 ssh。
      const ready = await restartSessionForSsh();
      if (!ready) return;
    }
    if (term) term.focus();
    const result = await window.ships.ssh.connect({ alias, inTerminal: true });
    if (!result || !result.ok) {
      write(`\r\n${ANSI.error}${i18n.t('terminalWin.sshFailed', { error: (result && result.error) || 'error' })}${ANSI.reset}\r\n`);
    } else {
      if (sshPicker && typeof sshPicker.setValue === 'function') {
        // 与头栏 SSH 下拉联动：从右键菜单连接成功后同步选中项。
        sshPicker.setValue(alias);
      }
      // 该主机已进入「上次使用」：刷新列表顺序（该分组排到最前）。
      refreshSshPicker();
    }
    if (term) term.focus();
  }

  /* 把 ~/.ssh/config 主机按 group 排序：**「上次使用」分组排在最前**（最近连接过的主机，
     越新越靠前；config 里名为「上次使用」的分组同样提到最前），其余有分组的主机在前
     （按分组在配置中出现的顺序）、未分组的主机排最后；存在多个分组时显示分组小标题。
     头部下拉与右键菜单共用（分组规则见 scripts/ssh-hosts.js）。 */
  function groupSshHosts(hosts) {
    const grouped = [];
    const ungrouped = [];
    const recent = [];
    const helper = window.ShipsSshHosts;
    if (helper) {
      for (const section of helper.sections(hosts, sshRecent)) {
        if (section.key === helper.RECENT_KEY) {
          recent.push(...section.hosts);
          continue;
        }
        if (!section.key) {
          ungrouped.push(...section.hosts);
          continue;
        }
        grouped.push({ name: section.label, hosts: section.hosts });
      }
    } else {
      // 兜底（分组脚本未加载）：仅按 config 分组。
      const byGroup = new Map();
      for (const host of hosts) {
        const group = host.group || '';
        if (!group) {
          ungrouped.push(host);
          continue;
        }
        const key = group.toLowerCase();
        if (!byGroup.has(key)) {
          byGroup.set(key, { name: group, hosts: [] });
          grouped.push(byGroup.get(key));
        }
        byGroup.get(key).hosts.push(host);
      }
    }
    const count = grouped.length + (ungrouped.length ? 1 : 0) + (recent.length ? 1 : 0);
    return { grouped, ungrouped, recent, showHeaders: count > 1 };
  }

  /* 主机显示名（归一化）：`用户名@地址` —— 别名里内嵌的 user@ 会被拆出来，
     `User` / `HostName` 字段优先，两者都没有时用别名本身。与托盘菜单一致。 */
  function sshHostLabel(host) {
    const alias = String((host && host.alias) || '');
    const fields = (host && host.fields) || {};
    let user = String(fields.user || host.user || '').trim();
    let address = String(fields.hostname || host.hostName || '').trim();
    if (!address) address = alias;
    if (address.includes('@')) {
      const at = address.lastIndexOf('@');
      if (!user) user = address.slice(0, at);
      address = address.slice(at + 1);
    } else if (!user && alias.includes('@')) {
      user = alias.slice(0, alias.lastIndexOf('@'));
    }
    if (!address) address = alias;
    return user ? `${user}@${address}` : address;
  }

  /* 当前 SSH 连接的展示文本：优先用 ~/.ssh/config 里的 `用户名@主机地址`，
     未命中（如快速连接的 `user@host:port`）时原样显示目标；空串 = 未连接。 */
  function currentSshLabel() {
    const target = String(sshTarget || '').trim();
    if (!target) return '';
    const host = sshHosts.find((item) => item.alias === target);
    return host ? sshHostLabel(host) : target;
  }

  /* 头栏居中标题：只在有 SSH 目标时显示（CSS 对空文本隐藏）。 */
  function renderHeaderTitle() {
    if (!titleEl) return;
    const label = currentSshLabel();
    titleEl.textContent = label;
    titleEl.title = label;
  }

  async function refreshSshPicker() {
    if (!sshPicker) return;
    if (typeof sshPicker.setPlaceholder === 'function') {
      sshPicker.setPlaceholder(i18n.t('terminalWin.sshPlaceholder'));
    }
    let hosts = [];
    let recent = [];
    try {
      const result = await window.ships.ssh.list();
      hosts = (result && result.hosts) || [];
      recent = (result && result.recent) || [];
    } catch (err) {
      hosts = [];
      recent = [];
    }
    sshHosts = hosts;
    sshRecent = recent;
    // 占位「SSH」不再作为可选项出现（仅未选择时显示在触发器上）。
    // 顺序：**「上次使用」分组在最前**，其余有分组的主机（按分组出现顺序）在前，未分组的主机排最后。
    const { grouped, ungrouped, recent: recentHosts, showHeaders } = groupSshHosts(hosts);
    const options = [];
    const pushHost = (host) => {
      options.push({ value: host.alias, label: sshHostLabel(host) });
    };
    if (recentHosts.length) {
      options.push({ header: true, label: i18n.t('common.recentUsed') });
      for (const host of recentHosts) pushHost(host);
    }
    for (const section of grouped) {
      if (showHeaders) options.push({ header: true, label: section.name });
      for (const host of section.hosts) pushHost(host);
    }
    if (ungrouped.length) {
      if (showHeaders) options.push({ header: true, label: i18n.t('terminalWin.ungrouped') });
      for (const host of ungrouped) pushHost(host);
    }
    sshPicker.setOptions(options);
    if (!hosts.some((host) => host.alias === sshPicker.getValue())) sshPicker.setValue('');
    sshPicker.el.disabled = hosts.length === 0;
    sshPicker.el.style.opacity = hosts.length === 0 ? '0.5' : '';
    // 主机列表就绪后，标题才能把别名映射成 `用户名@主机地址`。
    renderHeaderTitle();
  }

  function initTerminal(options, targetRec) {
    const opts = options || {};
    let rec = targetRec;
    if (!rec) {
      rec = activeRecord || makePaneRecord(host);
      if (!paneRecords.includes(rec)) paneRecords.push(rec);
      if (!activeRecord) {
        activeRecord = rec;
        applyGlobals(rec);
      }
    }
    if (!window.Terminal) {
      rec.host.appendChild(el('div', { class: 'p-3 text-[12px] text-fg-muted' }, i18n.t('terminalWin.noTerminal')));
      return;
    }
    const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim();
    const t = new window.Terminal({
      convertEol: true,
      cursorBlink: true,
      // 查找用到的 decoration / marker 属 xterm 的 proposed API，必须显式开启。
      allowProposedApi: true,
      scrollback: opts.scrollback || 10000,
      fontSize: opts.fontSize || FONT_DEFAULT,
      fontFamily: opts.fontFamily || mono || 'monospace',
      theme: themeColors(),
    });
    rec.term = t;
    if (rec === activeRecord) term = t;
    t.open(rec.host);
    // 光标行背景层：放在 xterm 容器之前，位于文字下方（xterm 背景透明，能透出这一层）。
    const cursorEl = el('div', { class: 'term-cursor-line' });
    rec.host.insertBefore(cursorEl, rec.host.firstChild);
    rec.cursorEl = cursorEl;
    registerUrlLinks(t);
    requestAnimationFrame(() => {
      if (rec.term) rec.term.focus();
    });
    if (window.FitAddon && window.FitAddon.FitAddon) {
      const addon = new window.FitAddon.FitAddon();
      rec.fit = addon;
      if (rec === activeRecord) fit = addon;
      t.loadAddon(addon);
      fitRecord(rec, true);
    }
    // 查找：每块终端一个 SearchAddon（命中高亮 + 总数 / 当前序号）。
    if (window.SearchAddon && window.SearchAddon.SearchAddon) {
      const searchAddon = new window.SearchAddon.SearchAddon();
      rec.search = searchAddon;
      t.loadAddon(searchAddon);
      searchAddon.onDidChangeResults((event) => {
        if (rec === activeRecord) updateSearchCount(event.resultIndex, event.resultCount);
      });
    }
    if (!observer) {
      observer = new ResizeObserver(() => {
        if (ballMode) return; // 悬浮球缩放动画期间不重绘 / 不显示尺寸徽标
        showSizeBadge();
        scheduleResize();
      });
      observer.observe(hostBox || rec.host);
    }
    t.onData((data) => {
      if (handleMetaInput(data, rec)) return;
      forwardInput(data, rec);
    });
    if (typeof t.onFocus === 'function') t.onFocus(() => setActiveRecord(rec));
    rec.host.addEventListener('mousedown', () => setActiveRecord(rec), true);
    rec.host.addEventListener('focusin', () => setActiveRecord(rec));
    // 行号 / 光标行高亮随滚动 / 重绘更新（光标行只画在当前激活的终端上）。
    t.onScroll(() => {
      scheduleGutter();
      if (rec === activeRecord) updateCursorLine(rec);
    });
    if (typeof t.onRender === 'function') {
      t.onRender(() => {
        scheduleGutter();
        if (rec === activeRecord) updateCursorLine(rec);
      });
    }
    startSessionFor(rec);
    refreshCursorLineHighlights();
    setTimeout(() => {
      if (rec.term) rec.term.focus();
    }, 0);
  }

  const offData = window.ships.terminal.onData((message) => {
    if (!message || message.type !== 'data') return;
    const rec = findRecordBySession(message.id);
    if (!rec) return;
    let data = message.data;
    // ssh 进程退出：PTY 桥接检测到前台进程组回到 shell 后输出一个不可见的 OSC 标记
    // → 清空目标并断开内嵌文件面板。
    const sshExitMarker = C.SSH_EXIT_MARKER;
    if (sshExitMarker && data.includes(sshExitMarker)) {
      data = data.split(sshExitMarker).join('');
      // ssh 断开 = 用户事件（写入事件日志 vessel-events.log）。
      reportEvent(EVENT_SSH_DISCONNECT, 'ssh disconnected', { target: rec.sshTarget || '-' });
      rec.sshTarget = '';
      if (rec === activeRecord) {
        sshTarget = '';
        setPanelsSshTarget('');
        renderHeaderTitle();
      }
    }
    if (!data) return;
    write(data, rec);
    pulseBall();
  });
  const offSession = window.ships.terminal.onSession((message) => {
    if (!message) return;
    const rec = findRecordBySession(message.id);
    if (!rec) return;
    rec.sshTarget = message.target || '';
    if (rec === activeRecord) {
      sshTarget = rec.sshTarget;
      setPanelsSshTarget(sshTarget);
      renderHeaderTitle();
    }
  });
  const offExit = window.ships.terminal.onExit((message) => {
    if (!message) return;
    const rec = findRecordBySession(message.id);
    if (!rec) return;
    rec.sessionId = '';
    rec.sshTarget = '';
    ballElapsedAccum = 0;
    ballTaskEnded = false;
    syncBallClock();
    if (rec === activeRecord) {
      sessionId = '';
      sshTarget = '';
      setPanelsSshTarget('');
      renderHeaderTitle();
    }
    if (message.type === 'error') {
      // 启动失败：留在窗口里显示原因（否则用户看不到是为什么）。
      write(`\r\n${ANSI.error}${i18n.t('terminalWin.failed', { error: message.message })}${ANSI.reset}\r\n`, rec);
      return;
    }
    // 副终端的 shell 结束：只关闭副终端，保留主终端继续工作。
    if (rec !== paneRecords[0]) {
      closeSecondaryPane();
      return;
    }
    // 主终端 shell 结束（输入 exit / Ctrl-D 等）：直接销毁窗口（即使设置了「关闭按钮=隐藏」，
    // 已结束的会话也不该留在后台），不留「会话已结束」这类提示。
    const destroy = window.ships && window.ships.terminal && window.ships.terminal.destroy;
    if (typeof destroy === 'function') destroy();
    else window.close();
  });

  const offZoom = window.ships.terminal.onZoom((direction) => zoomFont(direction));
  // 主进程因手动改尺寸退出双击最小化态时，同步退出临时字号 / 面板显隐。
  const offZoomState =
    typeof window.ships.terminal.onZoomState === 'function'
      ? window.ships.terminal.onZoomState((payload) => {
          if (payload && payload.zoomed === false) exitMiniZoom();
        })
      : null;
  const offFocusInput = window.ships.terminal.onFocusInput(() => {
    if (term && !ballMode) term.focus();
  });
  // 拖动结束后主进程请我们重新测量一次（拖动期间不允许改窗口尺寸）→ 重新 fit 并按实测余量对齐
  // 拖动结束（主进程在拖拽空闲后发）：清除「拖动中」标记再重新测量 + 按整格对齐，
  // 这样即便鼠标不再移动、行数也没变化，松手后也会收回到 lineHeight×rows（宽度同理）。
  const offRecalibrate = window.ships.terminal.onRecalibrate(() => {
    dragSuspected = false;
    fitIfNeeded(true);
  });
  const offDragActive =
    typeof window.ships.terminal.onDragActive === 'function'
      ? window.ships.terminal.onDragActive(() => {
          dragSuspected = true;
        })
      : null;
  // 拖动中渲染层收不到鼠标事件；一旦鼠标又出现在内容区，说明已经松手 → 这时再重新 fit + 对齐
  window.addEventListener(
    'mousemove',
    () => {
      if (!dragSuspected) return;
      dragSuspected = false;
      fitIfNeeded(true);
    },
    true
  );

  /* ---------------------------- 右键菜单 ----------------------------
     终端内容区右键弹出菜单（复用文件管理器的 .fm-menu 外观）。菜单项都走已有的入口：
     新建窗口 / iTerm 交接 / SSH 连接 / 文件面板等，不重复实现功能。
     SSH 主机子菜单按 ~/.ssh/config 的分组显示；选择后由 connectSshHost() 先销毁当前
     SSH 会话再重建并连接（与头部下拉行为一致）。 */
  let menuEl = null;
  let submenuEl = null;
  let submenuParent = null;
  let submenuTimer = null;

  function hideSubmenu() {
    clearTimeout(submenuTimer);
    submenuTimer = null;
    if (submenuEl) submenuEl.remove();
    submenuEl = null;
    if (submenuParent) submenuParent.classList.remove('active');
    submenuParent = null;
  }

  function scheduleHideSubmenu() {
    clearTimeout(submenuTimer);
    submenuTimer = setTimeout(hideSubmenu, 140);
  }

  function onMenuDocDown(event) {
    const insideMenu = menuEl && menuEl.contains(event.target);
    const insideSub = submenuEl && submenuEl.contains(event.target);
    if (!insideMenu && !insideSub) closeMenu();
  }

  function onMenuKeyDown(event) {
    if (event.key === 'Escape') closeMenu();
  }

  function closeMenu() {
    hideSubmenu();
    if (!menuEl) return;
    document.removeEventListener('mousedown', onMenuDocDown, true);
    document.removeEventListener('keydown', onMenuKeyDown, true);
    window.removeEventListener('blur', closeMenu);
    window.removeEventListener('resize', closeMenu);
    menuEl.remove();
    menuEl = null;
  }

  function showSubmenu(btn, sub) {
    clearTimeout(submenuTimer);
    if (submenuParent === btn && submenuEl) return;
    hideSubmenu();
    submenuParent = btn;
    btn.classList.add('active');
    menuEl && menuEl.addEventListener('scroll', hideSubmenu);
    sub.classList.add('term-submenu');
    document.body.appendChild(sub);
    submenuEl = sub;
    const rect = btn.getBoundingClientRect();
    const subWidth = sub.offsetWidth;
    const subHeight = sub.offsetHeight;
    const m = C.TERMINAL_MENU_EDGE_MARGIN || 10;
    const left =
      rect.right + m + subWidth <= window.innerWidth - m
        ? rect.right + m
        : Math.max(m, rect.left - m - subWidth);
    const top = Math.max(m, Math.min(rect.top, window.innerHeight - subHeight - m));
    sub.style.left = `${left}px`;
    sub.style.top = `${top}px`;
  }

  function menuItem(item) {
    if (item.header) return el('div', { class: 'fm-menu-title' }, item.label);
    const btn = el('button', { class: 'fm-menu-item term-menu-item', type: 'button' });
    const icon = el('span', { class: 'term-menu-icon' });
    if (item.icon && Icons[item.icon]) icon.innerHTML = Icons[item.icon](13);
    btn.appendChild(icon);
    btn.appendChild(el('span', { class: 'term-menu-label' }, item.label));
    if (item.submenu) {
      btn.classList.add('has-submenu');
      const caret = el('span', { class: 'term-menu-caret' });
      caret.innerHTML = Icons.caretRight(11);
      btn.appendChild(caret);
      const sub = buildMenu(item.submenu);
      sub.addEventListener('pointerenter', () => clearTimeout(submenuTimer));
      sub.addEventListener('pointerleave', scheduleHideSubmenu);
      const openSub = () => showSubmenu(btn, sub);
      btn.addEventListener('pointerenter', openSub);
      btn.addEventListener('pointerleave', scheduleHideSubmenu);
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        openSub();
      });
    } else if (item.disabled) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
    } else {
      btn.addEventListener('click', () => {
        const run = item.run;
        closeMenu();
        if (typeof run === 'function') run();
      });
    }
    return btn;
  }

  function buildMenu(items) {
    const menu = el('div', { class: 'fm-menu term-menu' });
    for (const item of items) menu.appendChild(menuItem(item));
    return menu;
  }

  function openContextMenu(x, y, items) {
    closeMenu();
    const menu = buildMenu(items);
    document.body.appendChild(menu);
    // 用 offsetWidth/offsetHeight：菜单有入场 scale 动画，getBoundingClientRect 会拿到
    // 动画中的缩放尺寸，导致按偏小的尺寸定位、动画结束后底部贴边。
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const m = C.TERMINAL_MENU_EDGE_MARGIN || 10;
    menu.style.left = `${Math.max(m, Math.min(x, window.innerWidth - width - m))}px`;
    menu.style.top = `${Math.max(m, Math.min(y, window.innerHeight - height - m))}px`;
    menuEl = menu;
    document.addEventListener('mousedown', onMenuDocDown, true);
    document.addEventListener('keydown', onMenuKeyDown, true);
    window.addEventListener('blur', closeMenu);
    window.addEventListener('resize', closeMenu);
  }

  /* ---------------------------- 查找 ----------------------------
     Command + F 或右键「查找」弹出查找条：输入字符串后延迟 100ms 自动搜索并定位到命中项，
     所有命中用 decoration 高亮；「上一个 / 下一个」在命中之间跳转，右侧显示「当前/总数」。
     每块终端各有一个 SearchAddon，面板作用于当前聚焦的终端。 */
  let searchPanelEl = null;
  let searchInput = null;
  let searchCountEl = null;
  let searchQuery = '';
  // 查找选项：多行（允许换行）、大小写敏感、完整单词。
  let searchMultiline = false;
  let searchCaseSensitive = false;
  let searchWholeWord = false;
  // 多行查找（关键词含换行）由本地扫描 buffer 实现；单行仍走 @xterm/addon-search。
  let mlMatches = [];
  let mlActive = -1;
  let mlDecorations = [];
  let mlMarkers = [];
  // 上次查找关键词：关闭 / 重启后再次打开时回填并自动重新搜索。
  let lastSearchQuery = '';
  let searchPersistTimer = 0;
  let searchTimer = 0;

  function persistSearchQuery(value) {
    if (searchPersistTimer) {
      clearTimeout(searchPersistTimer);
      searchPersistTimer = 0;
    }
    window.ships.setSettings({ terminalSearchQuery: value });
  }

  function schedulePersistSearchQuery(value) {
    lastSearchQuery = value;
    if (searchPersistTimer) clearTimeout(searchPersistTimer);
    const delay = C.TERMINAL_SEARCH_PERSIST_MS || 400;
    searchPersistTimer = setTimeout(() => {
      searchPersistTimer = 0;
      window.ships.setSettings({ terminalSearchQuery: value });
    }, delay);
  }

  function activeSearchAddon() {
    return activeRecord && activeRecord.search ? activeRecord.search : null;
  }

  function updateSearchCount(resultIndex, resultCount) {
    if (!searchCountEl) return;
    if (!searchQuery || !resultCount) {
      searchCountEl.textContent = i18n.t('terminalWin.searchNoResults');
      return;
    }
    const current = resultIndex >= 0 ? resultIndex + 1 : '-';
    searchCountEl.textContent = `${current} / ${resultCount}`;
  }

  function clearAddonSearchDecorations() {
    for (const rec of paneRecords) {
      if (!rec.search) continue;
      try {
        rec.search.clearDecorations();
      } catch (err) {
        /* ignore */
      }
    }
  }

  function clearSearchDecorations() {
    clearAddonSearchDecorations();
    resetMultilineSearch();
  }

  function disposeMultilineDecorations() {
    for (const deco of mlDecorations) {
      try {
        deco.dispose();
      } catch (err) {
        /* ignore */
      }
    }
    for (const marker of mlMarkers) {
      try {
        marker.dispose();
      } catch (err) {
        /* ignore */
      }
    }
    mlDecorations = [];
    mlMarkers = [];
  }

  function resetMultilineSearch() {
    disposeMultilineDecorations();
    mlMatches = [];
    mlActive = -1;
  }

  /* 查找高亮配色：取当前主题强调色（--color-accent）并压深，作为命中 / 当前命中的背景。 */
  function accentHex() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#2e6bfc';
  }

  function darkenHex(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const factor = 1 - Math.max(0, Math.min(1, amount));
    const r = Math.round(((n >> 16) & 0xff) * factor);
    const g = Math.round(((n >> 8) & 0xff) * factor);
    const b = Math.round((n & 0xff) * factor);
    return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  }

  function searchDecorations() {
    const accent = accentHex();
    const match = darkenHex(accent, C.TERMINAL_SEARCH_MATCH_DARKEN || 0.45);
    const active = darkenHex(accent, C.TERMINAL_SEARCH_ACTIVE_DARKEN || 0.25);
    return {
      matchBackground: match,
      matchBorder: darkenHex(accent, C.TERMINAL_SEARCH_BORDER_DARKEN || 0.6),
      matchOverviewRuler: match,
      activeMatchBackground: active,
      activeMatchBorder: accent,
      activeMatchColorOverviewRuler: active,
    };
  }

  /* 多行查找：把 buffer 各行拼成带 \n 的文本按全局偏移匹配，再拆回每行的片段做 decoration。
     仅当关键词包含换行时启用（@xterm/addon-search 只支持单行匹配）。 */
  function isWordChar(ch) {
    return /[\p{L}\p{N}]/u.test(ch || '');
  }

  function buildBufferTextIndex(term) {
    const buf = term.buffer.active;
    const rows = [];
    let text = '';
    for (let row = 0; row < buf.length; row++) {
      const line = buf.getLine(row);
      const str = line ? String(line.translateToString(true)) : '';
      const wrapped = Boolean(line && line.isWrapped && row > 0);
      if (!wrapped && row > 0 && text.length) text += '\n';
      rows.push({ row, start: text.length, text: str });
      text += str;
    }
    return { text, rows, buf };
  }

  function matchToSegments(rows, start, end) {
    const segments = [];
    for (const r of rows) {
      const rowStart = r.start;
      const rowEnd = rowStart + r.text.length;
      if (rowEnd <= start) continue;
      if (rowStart >= end) break;
      const s = Math.max(start, rowStart);
      const e = Math.min(end, rowEnd);
      if (e > s) segments.push({ row: r.row, col: s - rowStart, width: e - s });
    }
    return segments;
  }

  function findMultilineMatches(query) {
    const term = activeRecord && activeRecord.term;
    if (!term) return null;
    const index = buildBufferTextIndex(term);
    const limit = C.TERMINAL_SEARCH_HIGHLIGHT_LIMIT || 1000;
    const haystack = searchCaseSensitive ? index.text : index.text.toLowerCase();
    const needle = searchCaseSensitive ? query : query.toLowerCase();
    const matches = [];
    let from = 0;
    while (matches.length < limit) {
      const at = haystack.indexOf(needle, from);
      if (at === -1) break;
      const end = at + needle.length;
      const before = at > 0 ? index.text[at - 1] : '';
      const after = end < index.text.length ? index.text[end] : '';
      if (!searchWholeWord || (!isWordChar(before) && !isWordChar(after))) {
        const segments = matchToSegments(index.rows, at, end);
        if (segments.length) matches.push({ segments });
      }
      from = at + Math.max(1, needle.length);
    }
    return matches;
  }

  function renderMultilineDecorations(activeIndex) {
    const term = activeRecord && activeRecord.term;
    if (!term) return;
    disposeMultilineDecorations();
    const colors = searchDecorations();
    const buf = term.buffer.active;
    const cursorAbs = buf.baseY + buf.cursorY;
    const total = mlMatches.length;
    for (let m = 0; m < total; m++) {
      const color = m === activeIndex ? colors.activeMatchBackground : colors.matchBackground;
      for (const seg of mlMatches[m].segments) {
        try {
          const marker = term.registerMarker(seg.row - cursorAbs);
          if (!marker) continue;
          const deco = term.registerDecoration({
            marker,
            x: seg.col,
            width: seg.width,
            backgroundColor: color,
            layer: 'top',
          });
          mlMarkers.push(marker);
          if (deco) mlDecorations.push(deco);
        } catch (err) {
          /* ignore individual decoration failures */
        }
      }
    }
  }

  function runMultilineSearch(query, direction, fresh) {
    mlMatches = findMultilineMatches(query) || [];
    if (!mlMatches.length) {
      mlActive = -1;
      renderMultilineDecorations(-1);
      updateSearchCount(-1, 0);
      return;
    }
    const total = mlMatches.length;
    if (fresh || mlActive < 0) mlActive = 0;
    else if (direction === 'prev') mlActive = (mlActive - 1 + total) % total;
    else mlActive = (mlActive + 1) % total;
    renderMultilineDecorations(mlActive);
    updateSearchCount(mlActive, total);
    const first = mlMatches[mlActive].segments[0];
    if (first && activeRecord.term) activeRecord.term.scrollToLine(first.row);
  }

  function doSearch(direction) {
    if (!searchInput) return;
    const query = searchInput.value;
    if (!query) {
      searchQuery = '';
      clearSearchDecorations();
      updateSearchCount(0, 0);
      return;
    }
    const prevQuery = searchQuery;
    searchQuery = query;
    // 换行匹配或「完整单词」都走本地扫描：完整单词按「相邻字符非字母 / 数字 / 下划线」
    // 判定边界，比 addon 的固定符号白名单更通用（/ - . : 等都可作为边界）。
    if ((searchMultiline && query.indexOf('\n') !== -1) || searchWholeWord) {
      clearAddonSearchDecorations();
      runMultilineSearch(query, direction, prevQuery !== query);
      return;
    }
    // 单行：先清掉可能残留的多行高亮，再交给 addon。
    resetMultilineSearch();
    const addon = activeSearchAddon();
    if (!addon) return;
    const options = {
      decorations: searchDecorations(),
      incremental: false,
      caseSensitive: searchCaseSensitive,
      wholeWord: searchWholeWord,
    };
    if (direction === 'prev') addon.findPrevious(query, options);
    else addon.findNext(query, options);
  }

  function onSearchKeyDown(event) {
    if (!searchPanelEl) return;
    // Esc 关闭搜索浮层（并把焦点交回终端输入）；吞掉按键避免落到终端上。
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSearchPanel(true);
      return;
    }
    if (event.key === 'Enter' && event.target === searchInput) {
      // 多行模式下 Enter 用于换行，交给输入框默认行为。
      if (searchMultiline) return;
      event.preventDefault();
      doSearch('next');
    }
  }

  function positionSearchPanel() {
    if (!searchPanelEl) return;
    const headerEl = document.getElementById('term-header');
    const top = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
    // 悬浮在标题栏下方右上角，与编辑器查找面板一致留 8px 顶部边距。
    searchPanelEl.style.top = `${Math.max(0, top + 8)}px`;
  }

  function closeSearchPanel(restoreFocus) {
    if (!searchPanelEl) return;
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = 0;
    }
    if (searchInput) persistSearchQuery(searchInput.value);
    searchQuery = '';
    clearSearchDecorations();
    document.removeEventListener('keydown', onSearchKeyDown, true);
    window.removeEventListener('resize', positionSearchPanel);
    searchPanelEl.remove();
    searchPanelEl = null;
    searchInput = null;
    searchCountEl = null;
    searchQuery = '';
    if (restoreFocus && document.hasFocus() && term && !ballMode) term.focus();
  }

  function openSearchPanel() {
    if (ballMode) return;
    if (searchPanelEl) {
      searchInput.focus();
      searchInput.select();
      return;
    }
    const pop = el('div', { class: 'term-search' });

    const input = el('textarea', {
      class: 'field term-search-input',
      rows: '1',
      placeholder: i18n.t('terminalWin.searchPlaceholder'),
      spellcheck: 'false',
      autocomplete: 'off',
    });
    const count = el('span', { class: 'term-search-count' }, i18n.t('terminalWin.searchNoResults'));

    const makeOpt = (icon, tip, pressed) => {
      const btn = el('button', {
        class: 'term-search-opt',
        type: 'button',
        'data-tip': tip,
        'aria-pressed': pressed ? 'true' : 'false',
      });
      btn.innerHTML = icon;
      return btn;
    };
    const multilineBtn = makeOpt(Icons.enter(14), i18n.t('terminalWin.searchMultiline'), searchMultiline);
    const caseBtn = makeOpt(Icons.caseSensitive(14), i18n.t('terminalWin.searchCaseSensitive'), searchCaseSensitive);
    const wholeWordBtn = makeOpt(Icons.wholeWord(14), i18n.t('terminalWin.searchWholeWord'), searchWholeWord);

    const prevBtn = el('button', {
      class: 'term-search-btn',
      type: 'button',
      'data-tip': i18n.t('terminalWin.searchPrev'),
    });
    prevBtn.innerHTML = Icons.chevronUp(14);
    const nextBtn = el('button', {
      class: 'term-search-btn',
      type: 'button',
      'data-tip': i18n.t('terminalWin.searchNext'),
    });
    nextBtn.innerHTML = Icons.chevronDown(14);
    const closeBtn = el('button', {
      class: 'icon-btn term-search-close',
      type: 'button',
      'data-tip': i18n.t('terminalWin.searchClose'),
    });
    closeBtn.innerHTML = Icons.x(14);

    const actions = el('div', { class: 'term-search-actions' });
    actions.append(multilineBtn, caseBtn, wholeWordBtn, prevBtn, nextBtn, closeBtn);
    pop.append(input, count, actions);

    const syncInputMode = () => {
      input.classList.toggle('term-search-input--multiline', searchMultiline);
      if (!searchMultiline) input.style.height = '';
      autoGrowSearchInput();
    };
    const autoGrowSearchInput = () => {
      if (!searchMultiline) return;
      input.style.height = '22px';
      const max = 22 * 4;
      input.style.height = `${Math.min(max, Math.max(22, input.scrollHeight))}px`;
    };
    const toggleOpt = (btn) => {
      if (btn === multilineBtn) {
        searchMultiline = !searchMultiline;
        btn.setAttribute('aria-pressed', searchMultiline ? 'true' : 'false');
        syncInputMode();
      } else if (btn === caseBtn) {
        searchCaseSensitive = !searchCaseSensitive;
        btn.setAttribute('aria-pressed', searchCaseSensitive ? 'true' : 'false');
      } else {
        searchWholeWord = !searchWholeWord;
        btn.setAttribute('aria-pressed', searchWholeWord ? 'true' : 'false');
      }
      if (input.value) {
        // 选项变化后强制重算：addon 会先把新选项写入 lastSearchOptions，同关键词下
        // 无法自动感知选项变化；先 clearDecorations 清掉缓存词与结果再搜。
        clearAddonSearchDecorations();
        resetMultilineSearch();
        searchQuery = '';
        doSearch('next');
      }
      input.focus();
    };

    multilineBtn.addEventListener('click', () => toggleOpt(multilineBtn));
    caseBtn.addEventListener('click', () => toggleOpt(caseBtn));
    wholeWordBtn.addEventListener('click', () => toggleOpt(wholeWordBtn));
    prevBtn.addEventListener('click', () => doSearch('prev'));
    nextBtn.addEventListener('click', () => doSearch('next'));
    closeBtn.addEventListener('click', () => closeSearchPanel(true));
    input.addEventListener('input', () => {
      schedulePersistSearchQuery(input.value);
      autoGrowSearchInput();
      // 输入后延迟自动查找（防抖），不再需要单独的「查找」按钮。
      if (searchTimer) clearTimeout(searchTimer);
      const delay = C.TERMINAL_SEARCH_DEBOUNCE_MS || 100;
      searchTimer = setTimeout(() => {
        searchTimer = 0;
        doSearch('next');
      }, delay);
    });

    // 有单行选区时预填选区内容（并记住）；否则回填上一次查找的关键词。
    const selection = term && typeof term.getSelection === 'function' ? term.getSelection() : '';
    if (selection) {
      input.value = selection;
      schedulePersistSearchQuery(selection);
    } else if (lastSearchQuery) {
      input.value = lastSearchQuery;
    }
    // 回填含换行的关键词时自动进入多行模式。
    if (input.value.indexOf('\n') !== -1) {
      searchMultiline = true;
      multilineBtn.setAttribute('aria-pressed', 'true');
    }

    document.body.appendChild(pop);
    searchPanelEl = pop;
    searchInput = input;
    searchCountEl = count;
    searchQuery = '';
    syncInputMode();
    positionSearchPanel();
    window.addEventListener('resize', positionSearchPanel);
    document.addEventListener('keydown', onSearchKeyDown, true);
    setTimeout(() => {
      if (!searchInput) return;
      searchInput.focus();
      searchInput.select();
    }, 0);
  }

  // Command + F：打开查找条；已打开时再按一次关闭并清除查找结果。
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.defaultPrevented) return;
      const isMac = /Mac/i.test(navigator.platform || '');
      const modifier = isMac ? event.metaKey : event.ctrlKey;
      if (!modifier || event.altKey || event.shiftKey) return;
      if (String(event.key).toLowerCase() !== 'f') return;
      if (ballMode) return;
      event.preventDefault();
      event.stopPropagation();
      if (searchPanelEl) closeSearchPanel(true);
      else openSearchPanel();
    },
    true
  );

  /* 粘贴：读取系统剪贴板并注入当前 shell（遵循 bracketed paste 与 \n → \r 转换）。 */
  function pasteFromClipboard() {
    window.ships.terminal.pasteText().then((result) => {
      if (result && result.ok && result.text && term) {
        term.paste(result.text);
        term.focus();
      }
    });
  }

  /* ----------------------- 在当前终端快速连接 -----------------------
     终端右键菜单「快速连接」：弹出与 SSH 工具相同的固定尺寸表单，确认后
     由主进程把 ssh 命令注入**当前这个终端窗口**（不新开窗口）。 */
  let quickConnectEl = null;

  function positionQuickConnect() {
    if (!quickConnectEl) return;
    const width = quickConnectEl.offsetWidth;
    const height = quickConnectEl.offsetHeight;
    quickConnectEl.style.left = `${Math.max(8, (window.innerWidth - width) / 2)}px`;
    quickConnectEl.style.top = `${Math.max(8, (window.innerHeight - height) / 2)}px`;
  }

  function onQuickDocDown(event) {
    if (!quickConnectEl || quickConnectEl.contains(event.target)) return;
    closeQuickConnect();
  }

  function onQuickKeyDown(event) {
    if (event.key === 'Escape') closeQuickConnect();
  }

  function closeQuickConnect() {
    if (!quickConnectEl) return;
    quickConnectEl.remove();
    quickConnectEl = null;
    document.removeEventListener('mousedown', onQuickDocDown, true);
    document.removeEventListener('keydown', onQuickKeyDown, true);
    window.removeEventListener('resize', positionQuickConnect);
    // 弹窗关闭：恢复失焦缩球行为（弹窗打开期间临时抑制）。
    window.ships.terminal.setBallSuppress(false);
  }

  function openQuickConnect() {
    if (quickConnectEl) {
      closeQuickConnect();
      return;
    }
    const pop = el('div', { class: 'ssh-quick-pop' });

    const row1 = el('div', { class: 'ssh-quick-row' });
    const chips = {};
    for (const name of ['root', 'ubuntu']) {
      const chip = el('button', { class: 'ssh-quick-chip', type: 'button' }, name);
      chip.addEventListener('click', () => {
        userInput.value = name;
        syncChips();
        userInput.focus();
      });
      chips[name] = chip;
      row1.appendChild(chip);
    }
    const userInput = el('input', {
      class: 'field ssh-quick-user',
      type: 'text',
      placeholder: i18n.t('terminalWin.quickUser'),
      value: 'root',
      spellcheck: 'false',
      autocomplete: 'off',
    });
    row1.appendChild(userInput);

    const row2 = el('div', { class: 'ssh-quick-row' });
    const addressInput = el('input', {
      class: 'field ssh-quick-addr',
      type: 'text',
      placeholder: i18n.t('terminalWin.quickAddress'),
      spellcheck: 'false',
      autocomplete: 'off',
    });
    const portInput = el('input', {
      class: 'field ssh-quick-port',
      type: 'text',
      inputmode: 'numeric',
      value: '22',
      spellcheck: 'false',
      autocomplete: 'off',
    });
    row2.append(addressInput, portInput);

    const row3 = el('div', { class: 'ssh-quick-row' });
    const passwordInput = el('input', {
      class: 'field ssh-quick-pass',
      type: 'password',
      placeholder: i18n.t('terminalWin.quickPassword'),
      autocomplete: 'off',
    });
    const confirmBtn = el(
      'button',
      { class: 'btn btn-accent ssh-quick-confirm', type: 'button' },
      i18n.t('terminalWin.quickConfirm')
    );
    row3.append(passwordInput, confirmBtn);

    const hint = el('div', { class: 'ssh-quick-hint' }, i18n.t('terminalWin.quickKeyHint'));
    pop.append(row1, row2, row3, hint);

    /* 报错用红色边框闪烁表示（不额外占一行文字）。 */
    function flashError(input) {
      if (!input) return;
      input.classList.remove('field-flash-error');
      void input.offsetWidth;
      input.classList.add('field-flash-error');
      input.addEventListener(
        'animationend',
        () => input.classList.remove('field-flash-error'),
        { once: true }
      );
      input.focus();
    }

    function syncChips() {
      const value = userInput.value.trim();
      for (const name of Object.keys(chips)) {
        chips[name].classList.toggle('active', value === name);
      }
    }
    userInput.addEventListener('input', syncChips);
    syncChips();

    async function submit() {
      const hostName = addressInput.value.trim();
      if (!hostName) {
        flashError(addressInput);
        return;
      }
      const user = userInput.value.trim();
      const port = Number(portInput.value.trim()) || 22;
      confirmBtn.disabled = true;
      const original = confirmBtn.textContent;
      confirmBtn.textContent = i18n.t('terminalWin.quickConnecting');
      try {
        const result = await window.ships.ssh.quickConnect({
          user,
          hostName,
          port,
          password: passwordInput.value,
          inCurrentTerminal: true,
        });
        if (result && result.ok) {
          closeQuickConnect();
          if (term) term.focus();
        } else {
          flashError(addressInput);
        }
      } catch (err) {
        flashError(addressInput);
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = original;
      }
    }

    confirmBtn.addEventListener('click', submit);
    pop.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      }
    });

    pop.classList.add('open');
    document.body.appendChild(pop);
    quickConnectEl = pop;
    positionQuickConnect();
    setTimeout(() => addressInput.focus(), 0);
    document.addEventListener('mousedown', onQuickDocDown, true);
    document.addEventListener('keydown', onQuickKeyDown, true);
    window.addEventListener('resize', positionQuickConnect);
    // 弹窗打开期间：失焦不关闭弹窗，也不把终端缩成悬浮球。
    window.ships.terminal.setBallSuppress(true);
  }

  /* 拖放本地文件 / 文件夹到终端：取绝对路径（必要时 shell 转义）后插入光标处。
     Electron 44 已移除 File.path，改由 preload 的 webUtils.getPathForFile 获取。 */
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

  function collectLocalPaths(dataTransfer) {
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
      push(window.ships.getPathForFile ? window.ships.getPathForFile(file) : file.path);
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

  function insertDroppedPaths(dataTransfer) {
    if (!term || ballMode) return false;
    const paths = collectLocalPaths(dataTransfer);
    if (!paths.length) return false;
    term.paste(paths.map(shellQuote).join(' '));
    term.focus();
    return true;
  }

  /* 拖拽文件 / 文件夹到窗口任意位置 → 插入路径；同时加一圈强调色描边反馈。 */
  let dropDepth = 0;
  const hasFileDrag = (event) =>
    Boolean(event.dataTransfer && Array.from(event.dataTransfer.types || []).includes('Files'));
  document.addEventListener('dragenter', (event) => {
    if (!hasFileDrag(event)) return;
    event.preventDefault();
    dropDepth += 1;
    if (shellEl && !ballMode) shellEl.classList.add('term-drop-target');
  });
  document.addEventListener('dragover', (event) => {
    if (!hasFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (event) => {
    if (!hasFileDrag(event)) return;
    dropDepth = Math.max(0, dropDepth - 1);
    if (!dropDepth && shellEl) shellEl.classList.remove('term-drop-target');
  });
  document.addEventListener('drop', (event) => {
    if (!hasFileDrag(event)) return;
    event.preventDefault();
    dropDepth = 0;
    if (shellEl) shellEl.classList.remove('term-drop-target');
    insertDroppedPaths(event.dataTransfer);
  });

  function sshMenuItems() {
    if (!sshHosts.length) {
      return [{ label: i18n.t('terminalWin.menuNoHosts'), icon: 'server', disabled: true }];
    }
    const { grouped, ungrouped, recent, showHeaders } = groupSshHosts(sshHosts);
    const items = [];
    const pushHost = (host) => {
      items.push({
        label: sshHostLabel(host),
        icon: 'server',
        run: () => void connectSshHost(host.alias),
      });
    };
    // 「上次使用」分组排在最前。
    if (recent.length) {
      items.push({ header: true, label: i18n.t('common.recentUsed') });
      for (const host of recent) pushHost(host);
    }
    for (const section of grouped) {
      if (showHeaders) items.push({ header: true, label: section.name });
      for (const host of section.hosts) pushHost(host);
    }
    if (ungrouped.length) {
      if (showHeaders) items.push({ header: true, label: i18n.t('terminalWin.ungrouped') });
      for (const host of ungrouped) pushHost(host);
    }
    return items;
  }

  /* 新建终端时随机换一个与当前窗口不同的悬浮球图标（由主进程从 assets/icons/ball 挑选，
     仅通过 URL 参数传给新窗口，不写设置）。 */
  function openTerminalWithNewBall() {
    window.ships.openTerminal({ randomBallIcon: true, excludeBallIcon: ballIconName });
  }

  /* 复制终端：新开一扇终端窗口，自动连接当前 SSH（同一别名）并进入当前目录。
     当前目录取内嵌文件面板跟踪的目录（面板隐藏时也一直在跟随终端里的 cd）。 */
  async function duplicateTerminal() {
    const alias = String(sshTarget || '').trim();
    if (!alias) return;
    const dir = filesApi && filesApi.getCwd ? filesApi.getCwd() : '';
    const result = await window.ships.terminal.duplicate({
      alias,
      path: dir,
      randomBallIcon: true,
      excludeBallIcon: ballIconName,
    });
    if (result && !result.ok) {
      write(`\r\n${ANSI.error}${i18n.t('terminalWin.duplicateFailed', { error: result.error || 'error' })}${ANSI.reset}\r\n`);
    }
  }

  /* ------------------------------- 分屏 -------------------------------
     同一窗口内最多两块终端：主终端 + 一块副终端（分割后不能再分割）。
     两块之间是可见、可拖动的分隔条：水平分割上下排列（拖动改高度），垂直分割左右排列（拖动改宽度）。 */
  function setupSplitDivider(divider) {
    let raf = 0;
    // 待请求的窗口高度（上下分割拖动时按行高倍数计算）。
    let pendingSnapHeight = 0;
    /* 上下分割（水平分隔线）拖动时：把上下两块都取整到「终端行高」的倍数，
       并同步把**窗口高度**调整到 (上块行数 + 下块行数) × 行高 + 窗口边框，
       使两块终端都保持整数行（不会拖出半行）。 */
    function dragHorizontal(event) {
      const primary = paneRecords[0];
      const secondary = paneRecords[1];
      if (!primary || !secondary || !primary.host || !secondary.host) return false;
      const cell = readCellSize(primary.term, primary.host);
      const rowHeight = cell.height;
      if (!rowHeight) return false;
      const rect = panesWrap.getBoundingClientRect();
      const dividerHeight = divider.getBoundingClientRect().height || 6;
      const wanted = event.clientY - rect.top;
      const topRows = Math.max(1, Math.round(wanted / rowHeight));
      const topHeight = Math.round(topRows * rowHeight);
      const bottomRoom = rect.height - topHeight - dividerHeight;
      const bottomRows = Math.max(1, Math.round(bottomRoom / rowHeight));
      primary.host.style.flex = `0 0 ${topHeight}px`;
      secondary.host.style.flex = '1 1 auto';
      // 目标窗口高度 = 窗口边框 + 两块终端的整数行高之和（每帧最多请求一次）。
      const chromeHeight = window.innerHeight - panesWrap.getBoundingClientRect().height;
      pendingSnapHeight = Math.round(chromeHeight + topHeight + bottomRows * rowHeight + dividerHeight);
      return true;
    }
    const onMove = (event) => {
      const primary = paneRecords[0];
      if (splitOrientation === 'horizontal') {
        // 上下分割：按行高取整并同步窗口高度（失败时退回比例模式）。
        if (!dragHorizontal(event)) {
          const rect = panesWrap.getBoundingClientRect();
          const ratio = Math.max(0.15, Math.min(0.85, (event.clientY - rect.top) / rect.height));
          if (primary && primary.host) primary.host.style.flex = `0 0 ${ratio * 100}%`;
        }
      } else {
        const rect = panesWrap.getBoundingClientRect();
        const ratio = Math.max(0.15, Math.min(0.85, (event.clientX - rect.left) / rect.width));
        if (primary && primary.host) primary.host.style.flex = `0 0 ${ratio * 100}%`;
      }
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          fitIfNeeded(true);
          // 窗口高度按行高倍数调整（每帧最多一次）。
          if (pendingSnapHeight) {
            const height = pendingSnapHeight;
            pendingSnapHeight = 0;
            const current = window.innerHeight;
            if (Math.abs(height - current) >= 2) {
              const snap = window.ships && window.ships.terminal && window.ships.terminal.snapSize;
              if (typeof snap === 'function') snap({ height });
            }
          }
        });
      }
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      divider.classList.remove('dragging');
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      // 抬手时做最后一次高度对齐。
      if (pendingSnapHeight) {
        const height = pendingSnapHeight;
        pendingSnapHeight = 0;
        const current = window.innerHeight;
        if (Math.abs(height - current) >= 2) {
          const snap = window.ships && window.ships.terminal && window.ships.terminal.snapSize;
          if (typeof snap === 'function') snap({ height });
        }
      }
      fitIfNeeded(true);
    };
    divider.addEventListener('mousedown', (event) => {
      event.preventDefault();
      divider.classList.add('dragging');
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp, { once: true });
    });
  }

  /* 只切换布局方向（左右 ↔ 上下），不重建终端 / 不重开会话。 */
  function setSplitOrientation(orientation) {
    if (!splitActive()) return;
    if (orientation !== 'horizontal' && orientation !== 'vertical') return;
    if (splitOrientation === orientation) return;
    splitOrientation = orientation;
    panesWrap.classList.remove('split-horizontal', 'split-vertical');
    panesWrap.classList.add(orientation === 'horizontal' ? 'split-horizontal' : 'split-vertical');
    // 切换方向时恢复 50 / 50（清除拖动留下的大小）。
    const primary = paneRecords[0];
    if (primary && primary.host) primary.host.style.flex = '';
    fitIfNeeded(true);
    renderHeader();
  }

  /* 头栏分屏按钮：未分割 → 左右分割；已左右分割 → 切换为上下分割；已上下分割 → 关闭副终端。 */
  function toggleSplitFromHeader() {
    if (splitActive()) {
      if (splitOrientation === 'horizontal') closeSecondaryPane();
      else setSplitOrientation('horizontal');
      return;
    }
    splitTerminal('vertical');
  }

  function splitTerminal(orientation) {
    if (splitActive() || ballMode || !term) return; // 分割后不能再分割
    captureGlobals(activeRecord);
    const secondaryHost = el('div', { class: 'term-pane' });
    const divider = el('div', { class: 'term-split-divider' });
    panesWrap.classList.remove('split-horizontal', 'split-vertical');
    panesWrap.classList.add(orientation === 'horizontal' ? 'split-horizontal' : 'split-vertical');
    // 主终端 → 分隔条 → 副终端
    panesWrap.appendChild(divider);
    panesWrap.appendChild(secondaryHost);
    splitDividerEl = divider;
    splitOrientation = orientation;
    const rec = makePaneRecord(secondaryHost);
    paneRecords.push(rec);
    setupSplitDivider(divider);
    // 沿用当前终端的字体 / 回滚设置（在切换焦点前读取）。
    const paneOpts = {
      scrollback: term ? term.options.scrollback : 10000,
      fontSize: term ? term.options.fontSize : fontSize,
      fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--term-font-family').trim(),
    };
    // 新副终端成为当前焦点。
    applyGlobals(rec);
    updatePaneStyles();
    initTerminal(paneOpts, rec);
    requestAnimationFrame(() => fitIfNeeded(true));
    renderHeader();
  }

  function closeSecondaryPane() {
    if (!splitActive()) return;
    const primary = paneRecords[0];
    const secondary = paneRecords[1];
    if (activeRecord === secondary) {
      captureGlobals(secondary);
      applyGlobals(primary);
    } else {
      captureGlobals(activeRecord);
    }
    if (secondary.sessionId) {
      try {
        window.ships.terminal.kill(secondary.sessionId);
      } catch (err) {
        /* ignore */
      }
    }
    try {
      if (secondary.term) secondary.term.dispose();
    } catch (err) {
      /* ignore */
    }
    if (splitDividerEl) splitDividerEl.remove();
    if (secondary.host) secondary.host.remove();
    splitDividerEl = null;
    splitOrientation = '';
    panesWrap.classList.remove('split-horizontal', 'split-vertical');
    if (primary && primary.host) primary.host.style.flex = '';
    paneRecords.pop();
    updatePaneStyles();
    refreshCursorLineHighlights();
    if (sessionId) window.ships.terminal.setActiveSession(sessionId);
    requestAnimationFrame(() => fitIfNeeded(true));
    renderHeader();
  }

  function contextMenuItems() {
    const selection = term ? term.getSelection() : '';
    const sshReady = Boolean(sshTarget);
    return [
      {
        label: i18n.t('terminalWin.menuWindow'),
        icon: 'newWindow',
        submenu: [
          {
            label: i18n.t('terminalWin.menuNewTerminal'),
            icon: 'plus',
            run: openTerminalWithNewBall,
          },
          {
            label: i18n.t('terminalWin.menuDuplicateSession'),
            icon: 'copy',
            // 复制当前会话：自动连接当前 SSH 并进入当前目录，因此必须已连接 SSH。
            disabled: !sshReady,
            run: duplicateTerminal,
          },
          {
            label: i18n.t('terminalWin.splitHorizontal'),
            icon: 'splitHorizontal',
            disabled: splitActive(),
            run: () => splitTerminal('horizontal'),
          },
          {
            label: i18n.t('terminalWin.splitVertical'),
            icon: 'splitVertical',
            disabled: splitActive(),
            run: () => splitTerminal('vertical'),
          },
          {
            label: i18n.t('terminalWin.splitToggleLayout'),
            icon: 'swap',
            disabled: !splitActive(),
            run: () => setSplitOrientation(splitOrientation === 'horizontal' ? 'vertical' : 'horizontal'),
          },
          {
            label: i18n.t('terminalWin.splitClose'),
            icon: 'x',
            disabled: !splitActive(),
            run: closeSecondaryPane,
          },
        ],
      },
      {
        label: i18n.t('terminalWin.menuConnect'),
        icon: 'server',
        submenu: sshMenuItems(),
      },
      {
        label: i18n.t('terminalWin.menuShowMain'),
        icon: 'monitor',
        run: () => window.ships.showMainWindow(),
      },
      {
        label: i18n.t('terminalWin.menuSelectAll'),
        icon: 'check',
        run: () => {
          if (!term) return;
          term.selectAll();
          term.focus();
        },
      },
      {
        label: i18n.t('terminalWin.menuCopy'),
        icon: 'copy',
        disabled: !selection,
        run: () => {
          if (selection) window.ships.terminal.copyText(selection);
        },
      },
      {
        label: i18n.t('terminalWin.menuPaste'),
        icon: 'clipboard',
        run: pasteFromClipboard,
      },
      {
        label: i18n.t('terminalWin.menuFind'),
        icon: 'search',
        run: openSearchPanel,
      },
      {
        label: i18n.t('terminalWin.menuQuickConnect'),
        icon: 'plug',
        run: openQuickConnect,
      },
      {
        label: sshReady ? i18n.t('terminalWin.menuFiles') : i18n.t('terminalWin.menuOpenFiles'),
        icon: 'folder',
        // 已连接 SSH：展开 / 收起内嵌文件管理面板；未连接：打开独立的文件管理窗口。
        disabled: sshReady ? !filesApi : !window.ships.fileWindow,
        run: () => {
          if (sshReady) {
            if (filesApi) filesApi.toggle();
            return;
          }
          if (window.ships.fileWindow) window.ships.fileWindow.open('', '');
        },
      },
      {
        label: sshReady
          ? i18n.t('terminalWin.menuTransferPanel')
          : i18n.t('terminalWin.menuOpenTransfer'),
        icon: 'transfer',
        // 已连接 SSH：展开 / 收起内嵌文件传输面板；未连接：打开独立的文件传输窗口。
        disabled: sshReady ? !transferApi : !window.ships.transferWindow,
        run: () => {
          if (sshReady) {
            if (transferApi) transferApi.toggle();
            return;
          }
          if (window.ships.transferWindow) window.ships.transferWindow.open({});
        },
      },
      {
        label: i18n.t('terminalWin.menuUpload'),
        icon: 'arrowUp',
        disabled: !sshReady || !filesApi,
        run: () => {
          if (filesApi) filesApi.uploadHere();
        },
      },
      {
        label: i18n.t('terminalWin.menuIterm'),
        icon: 'terminal',
        run: () => window.ships.terminal.openIterm(),
      },
    ];
  }

  panesWrap.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    // 双击标题栏缩到最小尺寸期间禁用终端右键菜单。
    if (miniZoomActive) return;
    // 右键落在哪块终端上就把焦点切到哪块（右键菜单的操作都作用于当前终端）。
    const paneEl = event.target.closest && event.target.closest('.term-pane');
    const rec = paneRecords.find((item) => item.host === paneEl);
    if (rec) setActiveRecord(rec);
    if (!term) return;
    openContextMenu(event.clientX, event.clientY, contextMenuItems());
  });

  /* 文件面板：头部文件夹按钮显隐底部面板；SFTP 连接跟随当前 ssh 目标。 */
  if (filesBtn) {
    filesBtn.disabled = true;
    filesBtn.style.opacity = '0.4';
    filesBtn.setAttribute('data-tip', i18n.t('terminalFiles.button'));
    filesBtn.addEventListener('click', () => {
      if (filesApi) filesApi.toggle();
    });
  }
  filesApi =
    window.ShipsTerminalFiles && filesBtn
      ? window.ShipsTerminalFiles.mount({
          onStateChange: applyFilesState,
          onCd: cdInTerminal,
          // 展开文件管理时收起内嵌的文件传输（两者互斥，共用同一个底部槽位）。
          onShow: () => {
            if (transferApi) transferApi.hide();
          },
        })
      : null;
  // 内嵌文件传输（穿梭框）：与文件管理互斥，共用底部面板与分隔条。
  transferApi = window.ShipsTerminalTransfer
    ? window.ShipsTerminalTransfer.mount({
        onShow: () => {
          if (filesApi) filesApi.hide();
        },
        // 内嵌传输面板左栏右键「进入该目录」→ 在当前 shell 里 cd 过去（与文件管理器一致）。
        onCd: cdInTerminal,
      })
    : null;

  itermBtn.addEventListener('click', () => window.ships.terminal.openIterm());
  lightClose.addEventListener('click', () => window.ships.windowControl('close'));
  // 终端窗口禁用「最小化」（关闭按钮在「隐藏」配置下已改为缩成悬浮球）。
  lightMinimize.classList.add('traffic-disabled');
  lightMinimize.setAttribute('aria-disabled', 'true');
  lightZoom.addEventListener('click', () => window.ships.windowControl('fullscreen'));

  /* 自定义标题栏拖动 + 双击缩放：无边框窗口不再使用 -webkit-app-region: drag（否则收不到双击）。
     拖动由主进程按屏幕光标位移移动窗口；双击在「最小尺寸 ↔ 之前几何」之间切换。 */
  const headerEl = document.getElementById('term-header');
  let headerDown = null;
  let headerDragging = false;
  let suppressHeaderDblUntil = 0;
  const isHeaderInteractive = (target) =>
    Boolean(target && target.closest && target.closest('#term-actions, #term-lights, #term-pin, #term-size'));
  const resetHeaderDrag = () => {
    headerDown = null;
    headerDragging = false;
  };
  if (headerEl) {
    headerEl.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || headerDown) return;
      if (isHeaderInteractive(event.target)) return;
      headerDown = {
        id: event.pointerId,
        screenX: event.screenX,
        screenY: event.screenY,
      };
      try {
        headerEl.setPointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
    });
    // 超过 3px 才算拖动：普通单击 / 双击（可能轻微抖动）不会移动窗口。
    headerEl.addEventListener('pointermove', (event) => {
      if (!headerDown || event.pointerId !== headerDown.id || headerDragging) return;
      if (Math.hypot(event.screenX - headerDown.screenX, event.screenY - headerDown.screenY) <= 3) return;
      headerDragging = true;
      window.ships.terminal.dragStart();
    });
    const stopHeaderDrag = (event) => {
      if (!headerDown) return;
      if (event && event.pointerId !== undefined && event.pointerId !== headerDown.id) return;
      if (headerDragging) {
        // 拖动过就不当作双击（避免拖完紧接着的一次点击误触发放大）。
        suppressHeaderDblUntil = Date.now() + 400;
        window.ships.terminal.dragStop();
      }
      resetHeaderDrag();
    };
    headerEl.addEventListener('pointerup', stopHeaderDrag);
    headerEl.addEventListener('pointercancel', stopHeaderDrag);
    window.addEventListener('blur', () => {
      if (headerDragging) window.ships.terminal.dragStop();
      resetHeaderDrag();
    });
    headerEl.addEventListener('dblclick', (event) => {
      if (isHeaderInteractive(event.target)) return;
      if (Date.now() < suppressHeaderDblUntil) return;
      void handleZoomToggle();
    });
  }

  /* 进入最小窗口临时态：隐藏内嵌文件管理，终端字号临时切到 12px（仅本地显示，
     不写 settings / 窗口几何；关闭窗口也不会保存成永久值）。 */
  function enterMiniZoom() {
    if (miniZoomActive) return;
    miniZoomActive = true;
    zoomSnapPending = true;
    closeMenu();
    miniZoomPrevFilesOpen = Boolean(filesApi && typeof filesApi.isOpen === 'function' && filesApi.isOpen());
    if (filesApi && typeof filesApi.hide === 'function') filesApi.hide();
    // 先切字号并 fit 网格；窗口动画停稳后再由 onWindowResize 做一次整行 / 整列适配。
    if (term) applyFontSize(effectiveFontSize(), { skipSnap: true });
  }

  /* 退出最小窗口临时态：恢复底层字号；缩小时原本展开的内嵌文件管理重新展开。 */
  function exitMiniZoom() {
    if (!miniZoomActive) return;
    miniZoomActive = false;
    zoomSnapPending = true;
    if (term) applyFontSize(effectiveFontSize(), { skipSnap: true });
    const reopenFiles = miniZoomPrevFilesOpen;
    miniZoomPrevFilesOpen = false;
    if (reopenFiles && sshTarget && filesApi && typeof filesApi.show === 'function') filesApi.show();
  }

  async function handleZoomToggle() {
    const result = await window.ships.terminal.toggleZoom();
    if (!result || !result.ok || result.skipped) return;
    if (result.zoomed) enterMiniZoom();
    else exitMiniZoom();
  }
  window.addEventListener('focus', () => {
    syncWindowFocus(true);
    if (term && !ballMode) term.focus();
  });
  window.addEventListener('blur', () => syncWindowFocus(false));
  window.addEventListener('resize', onWindowResize);
  syncWindowFocus();
  if (fileWindowBtn) {
    // 独立文件管理窗口：带上当前 SSH 目标，未连接时留空（窗口内自行选择主机）。
    fileWindowBtn.addEventListener('click', () => {
      window.ships.fileWindow.open(sshTarget || '', '');
    });
  }
  if (linesBtn) {
    linesBtn.addEventListener('click', toggleLineNumbers);
  }
  if (splitBtn) {
    // 新开一扇终端窗口，并随机换一个与当前窗口不同的悬浮球图标（右键「新建终端」同款）。
    splitBtn.addEventListener('click', openTerminalWithNewBall);
  }
  if (splitToggleBtn) {
    // 左右分割 → 上下分割（只换布局、不重建终端）→ 关闭副终端。
    splitToggleBtn.addEventListener('click', toggleSplitFromHeader);
  }
  if (pinBtn) {
    // 固定：开启后本窗口失焦不缩成悬浮球（仅当前窗口）。
    pinBtn.addEventListener('click', () => {
      ballPinned = !ballPinned;
      renderHeader();
      window.ships.terminal.setBallPin(ballPinned);
    });
  }

  /* 悬浮球：失去焦点后主进程把窗口缩成圆形（用 CSS transform 把终端缩到右上角球大小），
     点球放大回来。拖动由指针事件 → 主进程按光标移动窗口；「按下到松开没怎么移动」= 点击。 */
  function applyBallShellScale(scaleX, scaleY, durationMs) {
    if (!shellEl) return;
    shellEl.style.transformOrigin = 'top right';
    if (durationMs) {
      shellEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    } else {
      shellEl.style.transition = 'none';
    }
    shellEl.style.transform = `scale(${scaleX}, ${scaleY})`;
  }
  function resetBallShellScale() {
    if (!shellEl) return;
    shellEl.style.transition = 'none';
    shellEl.style.transform = 'none';
  }

  /* 悬浮球图标：来自设置 settings.terminalBallIcon（assets/icons/ball/ 下的文件名），可实时切换。
     新建终端时可通过 URL 查询参数传一个本次专用的图标（不写入设置，仅该窗口有效）。 */
  const BALL_ICON_OVERRIDE = new URLSearchParams(window.location.search).get('ballIcon') || '';
  let ballIconName = 'ball-11.svg';
  function applyBallIcon(name) {
    ballIconName = name || 'ball-11.svg';
    if (!ballIconEl) return;
    const data = window.shipsBallIcons || { icons: {} };
    const svg = data.icons[ballIconName] || data.icons['ball-11.svg'] || (Icons.ships ? Icons.ships(46) : '');
    ballIconEl.innerHTML = svg;
  }
  applyBallIcon(ballIconName);
  // 终端暗色模式：开启 = 终端窗口（含 xterm 与悬浮球）始终暗色；关闭 = 跟随全局主题。
  // 置 data-terminal-dark：constants.css 覆盖该窗口的主题变量、tailwind.css 决定悬浮球底色。
  function applyTerminalDark(forceDark) {
    document.documentElement.dataset.terminalDark = forceDark ? 'on' : 'auto';
  }
  // 悬浮球透明背景：开启后无底色 / 边框，拖动时由 CSS 显示淡背景。
  function applyBallTransparent(enabled) {
    document.documentElement.dataset.ballTransparent = enabled ? 'on' : 'off';
  }
  // 终端窗口背景透明度（0 = 不透明，100 = 完全透明）：只改 #term-shell 底色的 alpha，
  // 文字 / 图标保持不透明；xterm 背景透明后由 #term-shell 透出。
  // 两档：聚焦用 terminalOpacityValue，失焦（窗口失去焦点）自动切到 terminalBlurOpacityValue；
  // 由 syncWindowFocus 在焦点变化时刷新。
  function normalizeTransparency(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
  }
  // 实际生效的透明度（%）：淡入淡出期间逐帧变化。
  function setTerminalTransparency(value) {
    appliedTransparency = value;
    document.documentElement.style.setProperty('--term-bg-alpha', `${100 - value}%`);
  }
  function stopOpacityFade() {
    if (opacityFadeRaf == null) return;
    cancelAnimationFrame(opacityFadeRaf);
    opacityFadeRaf = null;
  }
  // 聚焦 / 失焦时平滑过渡到目标透明度：逐帧写 CSS 变量（不用 CSS transition，
  // 以免与悬浮球写在 shellEl.style.transition 上的 transform 过渡互相干扰）。
  function fadeTerminalOpacity(target) {
    stopOpacityFade();
    const start = appliedTransparency;
    if (Math.abs(start - target) < 0.01) {
      setTerminalTransparency(target);
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      // 窗口不可见时 rAF 会被节流：直接落到目标值，避免淡出卡在中途。
      if (document.hidden) {
        opacityFadeRaf = null;
        setTerminalTransparency(target);
        return;
      }
      const progress = Math.min(1, (now - t0) / OPACITY_FADE_MS);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out
      setTerminalTransparency(start + (target - start) * eased);
      if (progress < 1) {
        opacityFadeRaf = requestAnimationFrame(step);
        return;
      }
      opacityFadeRaf = null;
      setTerminalTransparency(target);
    };
    opacityFadeRaf = requestAnimationFrame(step);
  }
  // immediate = true 时直接落到目标值（设置变更 / 初始化）；否则平滑过渡（焦点变化）。
  function applyTerminalOpacity(immediate) {
    const target = windowFocused ? terminalOpacityValue : terminalBlurOpacityValue;
    if (immediate) {
      stopOpacityFade();
      setTerminalTransparency(target);
      return;
    }
    fadeTerminalOpacity(target);
  }
  // 写入两档透明度设置值，并按当前焦点状态立即刷新底色。
  function setTerminalOpacity(opacity, blurOpacity) {
    terminalOpacityValue = normalizeTransparency(opacity, 0);
    terminalBlurOpacityValue = normalizeTransparency(blurOpacity, 0);
    applyTerminalOpacity(true);
  }
  // 以「持续输出」判断程序是否仍在运行：连续 5s 没有输出即视为已停止。
  const BALL_IDLE_STOP_MS = 5000;
  // 弹跳一个完整循环的时长（读 styles/ball-animations.css 的 --ball-bounce-duration，带兜底）。
  function ballBounceDurationMs() {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue('--ball-bounce-duration')
      .trim();
    const value = parseFloat(raw);
    if (!Number.isFinite(value) || value <= 0) return 1200;
    return /ms$/.test(raw) ? value : value * 1000;
  }
  let ballBounceOn = false; // 是否正在播放弹跳
  let ballBounceStartedAt = 0; // 本轮播放起始时间（算相位与当前段时长）
  let ballElapsedAccum = 0; // 本轮任务累计的活动时长（暂停后保留，出现新任务时清零）
  let ballTaskEnded = false; // 本轮任务是否已因 5s 无输出而结束
  let ballIdleTimer = null; // 无输出满 5s 的计时
  let ballSettleTimer = null; // 「走到循环边界再停」的计时
  let ballHovered = false; // 鼠标是否悬停在球上（由 pointerenter/leave 维护，不依赖 :hover 轮询）
  let ballClockRaf = null; // 悬停显示时的刷新帧（只在可见时运行）
  // 自本次会话开始的累计活动时长；暂停弹跳 / 打开终端不会清零。
  function ballElapsedMs() {
    return ballElapsedAccum + (ballBounceOn ? Math.max(0, performance.now() - ballBounceStartedAt) : 0);
  }
  // 拆成上行 h/m（非 0 才显示，均不补前导 0）与下行 s（同样不补前导 0：5s 而非 05s）。
  function formatBallClock(ms) {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const hm = `${h > 0 ? `${h}h` : ''}${m > 0 ? `${m}m` : ''}`;
    return { hm, s: `${s}s` };
  }
  function setBallTimerVisible(on) {
    const next = on ? 'on' : 'off';
    if (document.documentElement.dataset.ballTimer !== next) {
      document.documentElement.dataset.ballTimer = next;
    }
  }
  // 悬停在球上 → 显示累计活动时长（即使当前没有跳动也保留累计值）；垃圾桶状态下不显示。
  function tickBallClock() {
    ballClockRaf = null;
    const show = ballHovered && document.documentElement.dataset.ballTrash !== 'on';
    setBallTimerVisible(show);
    if (!show) return;
    const clock = formatBallClock(ballElapsedMs());
    if (ballTimerHmEl) ballTimerHmEl.textContent = clock.hm;
    if (ballTimerSEl) ballTimerSEl.textContent = clock.s;
    // 只有跳动时时间才在增长；停止跳动后只显示静态累计值，不再逐帧刷新。
    if (ballBounceOn) ballClockRaf = requestAnimationFrame(tickBallClock);
  }
  function syncBallClock() {
    if (ballClockRaf == null) tickBallClock();
  }
  // 计时器状态：运行中（绿色呼吸点）/ 已停止（灰色空心点 + 整体变淡）。
  function syncBallTimerState() {
    document.documentElement.dataset.ballTimerState = ballBounceOn ? 'running' : 'paused';
  }
  function startBallBounce() {
    if (ballBounceOn || !ballEl) return;
    ballBounceOn = true;
    ballBounceStartedAt = performance.now();
    ballEl.classList.add('term-ball-bounce');
    syncBallTimerState();
    syncBallClock();
  }
  function pauseBallBounce() {
    if (ballBounceOn) {
      ballElapsedAccum += Math.max(0, performance.now() - ballBounceStartedAt);
    }
    if (ballEl) ballEl.classList.remove('term-ball-bounce');
    ballBounceOn = false;
    syncBallTimerState();
    if (ballClockRaf != null) {
      cancelAnimationFrame(ballClockRaf);
      ballClockRaf = null;
    }
    // 保留累计值；悬停时继续显示静态时间。
    syncBallClock();
  }
  function pulseBall() {
    if (!ballMode || !ballEl) return;
    // 上一轮活动已经停止（计时冻结）后又出现输出 = 新的任务：重新从 0 开始计时。
    if (ballTaskEnded || !ballBounceOn) {
      ballElapsedAccum = 0;
      if (ballBounceOn) ballBounceStartedAt = performance.now();
    }
    ballTaskEnded = false;
    startBallBounce();
    // 有输出：取消「准备停止」，并重开 5s 空闲计时。
    if (ballSettleTimer) {
      clearTimeout(ballSettleTimer);
      ballSettleTimer = null;
    }
    clearTimeout(ballIdleTimer);
    ballIdleTimer = setTimeout(onBallIdle, BALL_IDLE_STOP_MS);
  }
  function onBallIdle() {
    ballIdleTimer = null;
    if (!ballBounceOn) return;
    // 连续 5s 没有输出 = 程序已结束：计时冻结、保留累计时长；等当前循环走完再停
    // （回到 translateY(0)），避免停在半空 / 顶部 / 底部显得「卡」。
    ballTaskEnded = true;
    const duration = ballBounceDurationMs();
    const phase = (performance.now() - ballBounceStartedAt) % duration;
    const wait = phase === 0 ? 0 : duration - phase;
    ballSettleTimer = setTimeout(() => {
      ballSettleTimer = null;
      if (ballIdleTimer) return; // 期间又有输出 → 继续跳
      pauseBallBounce();
    }, wait);
  }
  function stopBallPulse() {
    if (ballIdleTimer) {
      clearTimeout(ballIdleTimer);
      ballIdleTimer = null;
    }
    if (ballSettleTimer) {
      clearTimeout(ballSettleTimer);
      ballSettleTimer = null;
    }
    pauseBallBounce();
  }
  if (ballTrashEl) ballTrashEl.innerHTML = Icons.trash(24);
  if (ballEl) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let moved = false;
    let trashArmed = false;
    const setTrash = (on) => {
      trashArmed = on;
      document.documentElement.dataset.ballTrash = on ? 'on' : 'off';
      syncBallClock();
    };
    // 悬停：显示本轮累计跳动时长（停止跳动时不显示）。
    ballEl.addEventListener('pointerenter', () => {
      ballHovered = true;
      syncBallClock();
    });
    ballEl.addEventListener('pointerleave', () => {
      ballHovered = false;
      syncBallClock();
    });
    // 球上右键 → 悬浮垃圾桶图标；再点一下球 → 销毁终端。
    ballEl.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      setTrash(!trashArmed);
    });
    ballEl.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      moved = false;
      document.documentElement.dataset.ballDrag = 'on';
      startX = event.screenX;
      startY = event.screenY;
      try {
        ballEl.setPointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
      window.ships.terminal.ballDrag({ phase: 'start', x: event.screenX, y: event.screenY });
    });
    ballEl.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      if (Math.abs(event.screenX - startX) > 3 || Math.abs(event.screenY - startY) > 3) {
        moved = true;
        if (trashArmed) setTrash(false);
      }
    });
    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      document.documentElement.dataset.ballDrag = 'off';
      try {
        ballEl.releasePointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
      window.ships.terminal.ballDrag({ phase: 'end' });
      if (moved) return;
      if (trashArmed) {
        setTrash(false);
        window.ships.terminal.destroy();
      } else {
        window.ships.terminal.restoreBall();
      }
    };
    ballEl.addEventListener('pointerup', endDrag);
    ballEl.addEventListener('pointercancel', endDrag);
  }

  const offFullscreen = window.ships.terminal.onFullscreen((payload) => {
    const active = Boolean(payload && payload.fullscreen);
    document.documentElement.dataset.fullscreen = active ? 'on' : 'off';
    if (shellEl) shellEl.classList.toggle('term-fullscreen', active);
  });

  window.ships.terminal.onBall((payload) => {
    const active = Boolean(payload && payload.active);
    const phase = (payload && payload.phase) || 'settle';
    // 仅球真正显示时启用主进程的前台命令检测。
    const size = payload && payload.size;
    const duration = (payload && payload.duration) || 0;
    const scaleX = (payload && payload.scaleX) || 1;
    const scaleY = (payload && payload.scaleY) || 1;
    if (size) document.documentElement.style.setProperty('--term-ball-size', `${size}px`);
    if (active && phase === 'enter') {
      // 收缩：终端保持可见，用 CSS transform 缩到右上角球大小（窗口尺寸不动 → 不跳）。
      // 查找条随球态关闭（关键词已写入 settings，重新打开时可回填），还原后不再恢复。
      if (searchPanelEl) closeSearchPanel(false);
      ballMode = true;
      document.documentElement.dataset.ball = 'off';
      applyBallShellScale(scaleX, scaleY, duration);
    } else if (active) {
      // settle：窗口已变成球大小 → 隐藏终端、显示球。
      ballMode = true;
      resetBallShellScale();
      document.documentElement.dataset.ball = 'on';
    } else if (phase === 'grow') {
      // 放大：窗口已还原，终端先按球大小显示，再 CSS 放大到 1。
      ballMode = true;
      document.documentElement.dataset.ball = 'off';
      applyBallShellScale(scaleX, scaleY, 0);
      // 下一帧再开过渡，确保从缩放态起动画。
      requestAnimationFrame(() => applyBallShellScale(1, 1, duration));
    } else {
      // settle：动画结束，恢复正常、重新 fit / 对齐，并把焦点交回终端输入。
      ballMode = false;
      stopBallPulse();
      resetBallShellScale();
      document.documentElement.dataset.ball = 'off';
      setTimeout(() => {
        fitIfNeeded(true);
        if (term) term.focus();
      }, 40);
    }
  });

  window.addEventListener('beforeunload', () => {
    offZoom();
    if (offZoomState) offZoomState();
    if (offSession) offSession();
    if (filesApi) filesApi.closeConnection();
    if (offRecalibrate) offRecalibrate();
    if (offDragActive) offDragActive();
    if (offFullscreen) offFullscreen();
    captureGlobals(activeRecord);
    for (const rec of paneRecords) {
      if (rec.sessionId) window.ships.terminal.kill(rec.sessionId);
    }
  });

  async function boot() {
    if (!window.ships) return;
    const [settings, info] = await Promise.all([window.ships.getSettings(), window.ships.getInfo()]);
    i18n.setLocale((settings && settings.locale) || 'zh');
    window.ShipsTheme.set(settings || {});
    syncBallTimerState();
    applyBallIcon(BALL_ICON_OVERRIDE || (settings && settings.terminalBallIcon));
    applyTerminalDark((settings && settings.terminalBallDark) !== false);
    applyBallTransparent((settings && settings.terminalBallTransparent) !== false);
    setTerminalOpacity(settings && settings.terminalOpacity, settings && settings.terminalBlurOpacity);
    renderHeader();
    // 新窗口默认「固定」（不缩成悬浮球）：同步给主进程，失焦时不缩球。
    if (window.ships.terminal && window.ships.terminal.setBallPin) {
      window.ships.terminal.setBallPin(ballPinned);
    }
    sshPicker = setupSshPicker();
    refreshSshPicker();
    // 设置页增删改 SSH 主机 / 分组后实时刷新下拉。
    window.ships.ssh.onConfigChanged(() => refreshSshPicker());
    settingsFontSize = Math.max(FONT_MIN, Math.min(FONT_MAX, (settings && settings.terminalFontSize) || FONT_DEFAULT));
    settingsFontFamily = String((settings && settings.terminalFontFamily) || '');
    fontSize = settingsFontSize;
    applyHeaderFontSize(effectiveFontSize());
    const initialFontFamily = fontFamilyValue(settingsFontFamily);
    document.documentElement.style.setProperty('--term-font-family', initialFontFamily);
    shellPath = (settings && settings.terminalShell) || '';
    lastSearchQuery = String((settings && settings.terminalSearchQuery) || '');
    initTerminal({
      scrollback: (settings && settings.terminalScrollback) || (info && info.terminalScrollback) || 10000,
      fontSize: effectiveFontSize(),
      fontFamily: initialFontFamily,
    });
    window.ships.onSettingsChanged((next) => {
      i18n.setLocale((next && next.locale) || 'zh');
      window.ShipsTheme.set(next || {});
      // 本次专用悬浮球图标（新建终端时随机指定）优先，不随设置变更覆盖。
      if (!BALL_ICON_OVERRIDE) applyBallIcon(next && next.terminalBallIcon);
      applyTerminalDark((next && next.terminalBallDark) !== false);
      applyBallTransparent((next && next.terminalBallTransparent) !== false);
      setTerminalOpacity(next && next.terminalOpacity, next && next.terminalBlurOpacity);
      renderHeader();
      refreshSshPicker();
      for (const rec of paneRecords) {
        if (rec.term) rec.term.options.theme = themeColors();
      }
      refreshCursorLineHighlights();
      shellPath = (next && next.terminalShell) || ''; // applies to the next session
      if (next && next.terminalScrollback) {
        for (const rec of paneRecords) {
          if (rec.term) rec.term.options.scrollback = next.terminalScrollback;
        }
      }
      syncFontSizeSetting(next);
    });
  }

  boot().catch((err) => console.error(err));
})();
