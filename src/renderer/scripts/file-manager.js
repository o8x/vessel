'use strict';

/* Reusable SFTP file manager UI: directory tree (left) + file list (right) + status
   bar, with draggable dividers (tree width + name/size/time columns), a status-bar
   progress bar, and per-instance SFTP sessions. Hosted both by the terminal window's
   embedded bottom panel and by the detached file window (scripts/file-window.js). */

(function registerShipsFileManager() {
  const { Icons, el } = window.ShipsUI;
  const i18n = window.ShipsI18n;
  const constants = window.ShipsConstants || {};
  // 多选逻辑（纯函数）：与 file-selection.test.js 共用同一份实现。
  const fileSelection = window.ShipsFileSelection;
  const FILE_TYPE_ICONS = constants.FILE_TYPE_ICONS || {};
  const FILE_NAME_ICONS = constants.FILE_NAME_ICONS || {};
  const DEFAULT_FILE_ICON = constants.DEFAULT_FILE_ICON || 'file';
  // 完成提示（已下载 / 已上传 / 已定位 / 已复制）在状态栏保留多久后惰性清除。
  const STATUS_TTL_MS = constants.FILE_STATUS_TTL_MS || 30000;
  // 双击落在该体积区间内的文件下载后用 VS Code 打开。
  const VSCODE_MIN_BYTES = constants.FILE_VSCODE_MIN_BYTES || 30 * 1024 * 1024;
  const VSCODE_MAX_BYTES = constants.FILE_VSCODE_MAX_BYTES || 128 * 1024 * 1024;
  // 「从编辑器打开」上限：体积 ≤ 30M 且**不是**已知二进制类型的文件。
  const EDITOR_MAX_BYTES = constants.FILE_EDITOR_MAX_BYTES || 30 * 1024 * 1024;
  const NON_TEXT_EXTENSIONS = new Set(constants.NON_TEXT_EXTENSIONS || []);
  const WIRESHARK_EXTENSIONS = new Set(constants.WIRESHARK_EXTENSIONS || []);
  const WIRESHARK_MAX_BYTES = constants.WIRESHARK_MAX_BYTES || 4 * 1024 * 1024 * 1024;
  const PLATFORM = window.shipsPlatform || '';

  const DEFAULT_LAYOUT = {
    treeWidth: 300,
    // 文件列表四个数据列的宽度：**占比**（%，四列合计恒为 100）。
    // 列表宽度按占比分配，窗口 / 面板怎么缩放都不会留空或溢出。
    name: 36.4,
    size: 13.6,
    perm: 20.5,
    time: 29.5,
    // 列排序：sortKey 为空 = 不排序（服务端返回顺序）；sortDir 仅在有 sortKey 时有效。
    sortKey: '',
    sortDir: 'asc',
  };
  const MIN_TREE = 140;
  // 各列最小占比（%）：拖动时列不会被压到看不见。
  const MIN_COL_PCT = 10;
  // 数据列顺序（拖动把手作用在相邻两列的分界线上：文件名|体积、体积|权限、权限|时间）。
  const COL_KEYS = ['name', 'size', 'perm', 'time'];

  /* 列宽单位迁移：旧版按 px 记录（160 / 60 / 90 / 130 等），新版按占比（%，合计 100）。
     旧值之和 ≠ 100 时按占比归一化（保留各列相对比例）；已是占比则原样保留（幂等）。 */
  function normalizeColRatios(layout) {
    const values = COL_KEYS.map((key) => {
      const value = Number(layout[key]);
      return Number.isFinite(value) && value > 0 ? value : DEFAULT_LAYOUT[key];
    });
    const sum = values.reduce((acc, value) => acc + value, 0);
    const legacy = Math.abs(sum - 100) > 0.5;
    COL_KEYS.forEach((key, index) => {
      layout[key] = legacy ? (values[index] / sum) * 100 : values[index];
    });
  }

  i18n.extend({
    zh: {
      filesUi: {
        button: '文件',
        home: '家目录',
        refresh: '刷新',
        close: '关闭',
        cdEnter: '进入该目录',
        openInTerminal: '在终端打开',
        openTransfer: '文件传输',
        popOut: '分离为独立窗口',
        pathPlaceholder: '输入远端路径，回车进入',
        name: '文件名',
        size: '体积',
        time: '时间',
        perm: '权限',
        upload: '上传',
        download: '下载到本地',
        open: '从文件管理器打开',
        openFinder: '从 Finder 打开',
        openExplorer: '在资源管理器中显示',
        openFileManager: '从文件管理器打开',
        openVSCode: '从 VS Code 打开',
        openWireshark: '从 Wireshark 打开',
        editFile: '从编辑器打开',
        copyPath: '复制路径',
        copyReference: '复制引用',
        delete: '删除',
        deleteConfirm: '确认删除 {count} 项？',
        deleteConfirmAction: '删除',
        cancel: '取消',
        deleting: '正在删除 {name}…',
        deleted: '已删除 {name}',
        deleteFailed: '删除失败：{error}',
        copiedPath: '已复制路径：{path}',
        copiedReference: '已复制引用：{reference}',
        copiedCsv: '已复制 {count} 行到剪贴板',
        cdHistory: '最近访问',
        copyTransfer: '复制传输命令',
        copiedCommand: '已复制：{command}',
        copyFailed: '复制失败',
        editFailed: '无法打开编辑器：{error}',
        empty: '空目录',
        loading: '加载中…',
        connecting: '正在连接 SFTP：{target}…',
        connected: '已连接 {target}',
        connectFailed: '连接失败：{error}',
        notConnected: '未连接 SFTP',
        downloading: '正在下载 {name}…',
        downloaded: '已下载到 {path}',
        downloadFailed: '下载失败：{error}',
        opened: '已在文件管理器中定位 {path}',
        openedVSCode: '已用 VS Code 打开 {path}',
        openedWireshark: '已用 Wireshark 打开 {path}',
        uploading: '正在上传 {name}…',
        uploaded: '已上传 {name}',
        uploadFailed: '上传失败：{error}',
        noTarget: '未检测到 SSH 连接',
        errProxyjump: '该主机的 ProxyJump 暂不支持 SFTP',
        errAuth: '认证失败（检查私钥 / ssh-agent）',
        errTimeout: '连接超时',
        errSftp: '无法启动 SFTP 子系统',
        errConnect: '连接失败',
        errNoDir: '目录不存在或没有权限',
        errList: '无法列出目录内容',
      },
    },
    en: {
      filesUi: {
        button: 'Files',
        home: 'Home',
        refresh: 'Refresh',
        close: 'Close',
        cdEnter: 'Enter this directory (cd in terminal)',
        openInTerminal: 'Open in terminal',
        openTransfer: 'File Transfer',
        popOut: 'Open in a separate window',
        pathPlaceholder: 'Type a remote path, press Enter',
        name: 'Name',
        size: 'Size',
        time: 'Time',
        perm: 'Perm',
        upload: 'Upload',
        download: 'Download to local',
        open: 'Open from file manager',
        openFinder: 'Reveal in Finder',
        openExplorer: 'Show in Explorer',
        openFileManager: 'Open from file manager',
        openVSCode: 'Open from VS Code',
        openWireshark: 'Open from Wireshark',
        editFile: 'Open from editor',
        copyPath: 'Copy path',
        copyReference: 'Copy reference',
        delete: 'Delete',
        deleteConfirm: 'Delete {count} item(s)?',
        deleteConfirmAction: 'Delete',
        cancel: 'Cancel',
        deleting: 'Deleting {name}…',
        deleted: 'Deleted {name}',
        deleteFailed: 'Delete failed: {error}',
        copiedPath: 'Copied path: {path}',
        copiedReference: 'Copied reference: {reference}',
        copiedCsv: 'Copied {count} rows as CSV',
        cdHistory: 'Recent',
        copyTransfer: 'Copy transfer command',
        copiedCommand: 'Copied: {command}',
        copyFailed: 'Copy failed',
        editFailed: 'Cannot open editor: {error}',
        empty: 'Empty directory',
        loading: 'Loading…',
        connecting: 'Connecting SFTP: {target}…',
        connected: 'Connected to {target}',
        connectFailed: 'Connect failed: {error}',
        notConnected: 'SFTP not connected',
        downloading: 'Downloading {name}…',
        downloaded: 'Saved to {path}',
        downloadFailed: 'Download failed: {error}',
        opened: 'Revealed in Finder: {path}',
        openedVSCode: 'Opened in VS Code: {path}',
        openedWireshark: 'Opened in Wireshark: {path}',
        uploading: 'Uploading {name}…',
        uploaded: 'Uploaded {name}',
        uploadFailed: 'Upload failed: {error}',
        noTarget: 'No SSH connection detected',
        errProxyjump: 'ProxyJump is not supported for SFTP',
        errAuth: 'Authentication failed (check the key / ssh-agent)',
        errTimeout: 'Connection timed out',
        errSftp: 'Cannot start the SFTP subsystem',
        errConnect: 'Connection failed',
        errNoDir: 'Directory not found or permission denied',
        errList: 'Cannot list the directory',
      },
    },
  });

  const ERROR_KEYS = {
    proxyjump: 'filesUi.errProxyjump',
    auth: 'filesUi.errAuth',
    timeout: 'filesUi.errTimeout',
    sftp: 'filesUi.errSftp',
    connect: 'filesUi.errConnect',
    noDir: 'filesUi.errNoDir',
    listFailed: 'filesUi.errList',
    'no-target': 'filesUi.noTarget',
    'not-connected': 'filesUi.notConnected',
  };

  function joinPath(dir, name) {
    const base = String(dir || '/');
    return base === '/' ? `/${name}` : `${base.replace(/\/$/, '')}/${name}`;
  }

  function baseName(path) {
    const s = String(path || '');
    const i = s.lastIndexOf('/');
    return i >= 0 ? s.slice(i + 1) : s;
  }

  /* 上级目录：根目录返回 ''（没有上一级），否则去掉末尾斜杠后截到最后一个 '/'。 */
  function parentPath(dir) {
    const s = String(dir || '').replace(/\/+$/, '');
    if (!s || s === '/') return '';
    const i = s.lastIndexOf('/');
    return i <= 0 ? '/' : s.slice(0, i);
  }

  function formatSize(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value)) return '';
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
    return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }

  /* 列表 / CSV 的体积列：目录没有有意义的体积，固定显示 `-`。 */
  function formatEntrySize(entry) {
    return entry && entry.type === 'dir' ? '-' : formatSize(entry && entry.size);
  }

  function formatTime(ms) {
    const value = Number(ms);
    if (!value) return '';
    const date = new Date(value);
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  /* st_mode -> `drwxr-xr-x` style string (falls back to '' when unknown). */
  function formatMode(mode, type) {
    const value = Number(mode);
    if (!value) return '';
    const typeChar = type === 'dir' ? 'd' : type === 'link' ? 'l' : '-';
    const bits = value & 0o777;
    const triple = (shift) => {
      const n = (bits >> shift) & 0o7;
      return `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`;
    };
    return `${typeChar}${triple(6)}${triple(3)}${triple(0)}`;
  }

  function iconFor(name) {
    const lower = String(name || '').toLowerCase();
    if (FILE_NAME_ICONS[lower]) return FILE_NAME_ICONS[lower];
    const dot = lower.lastIndexOf('.');
    if (dot > 0 && dot < lower.length - 1) {
      const icon = FILE_TYPE_ICONS[lower.slice(dot + 1)];
      if (icon) return icon;
    }
    return DEFAULT_FILE_ICON;
  }

  /* 取小写扩展名（不含点）；无扩展名 / 点文件返回空串。 */
  function entryExtension(entry) {
    const name = String((entry && entry.name) || '').toLowerCase();
    const dot = name.lastIndexOf('.');
    return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1) : '';
  }

  /* 已知的无法按文本读取的二进制类型：禁用 VS Code 菜单项；也不在内置编辑器里打开。 */
  function isBinaryEntry(entry) {
    return NON_TEXT_EXTENSIONS.has(entryExtension(entry));
  }

  /* 可用内置编辑器打开：体积不超过 30M，且不是已知二进制 / 非文本类型
     （zip / gz / tar / lz4 / lzma / bin / pdf 等一律下载后在文件管理器中定位）。 */
  function isEditorEntry(entry) {
    if (isBinaryEntry(entry)) return false;
    return (Number(entry && entry.size) || 0) <= EDITOR_MAX_BYTES;
  }

  /* 双击下载后用 VS Code 打开：体积落在 30M–128M 区间。 */
  function isVSCodeSizeEntry(entry) {
    const size = Number(entry && entry.size) || 0;
    return size >= VSCODE_MIN_BYTES && size <= VSCODE_MAX_BYTES;
  }

  /* 可用 Wireshark 打开：pcap / pcapng 且不超过 4GB。 */
  function isWiresharkEntry(entry) {
    if (!WIRESHARK_EXTENSIONS.has(entryExtension(entry))) return false;
    return (Number(entry && entry.size) || 0) <= WIRESHARK_MAX_BYTES;
  }

  /* 系统文件管理器名称：macOS = Finder，Windows = 资源管理器，其它平台用通用文案。 */
  function nativeOpenLabel() {
    if (PLATFORM === 'win32') return i18n.t('filesUi.openExplorer');
    if (PLATFORM === 'darwin') return i18n.t('filesUi.openFinder');
    return i18n.t('filesUi.openFileManager');
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  /* POSIX path normalisation (the renderer has no node `path`); used to resolve a
     `cd` typed in the terminal against the current directory. */
  function normalizePosix(input) {
    const value = String(input || '');
    const absolute = value.startsWith('/');
    const out = [];
    for (const part of value.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (out.length && out[out.length - 1] !== '..') out.pop();
        else if (!absolute) out.push('..');
      } else {
        out.push(part);
      }
    }
    const joined = out.join('/');
    if (absolute) return `/${joined}`.replace(/\/+$/, '') || '/';
    return joined || '.';
  }

  /* Turn a `cd` argument (the part after `cd`) into an absolute remote path using the
     current directory and the remote home for `~`. Returns '' when not resolvable. */
  function resolveCd(raw, cwd, home) {
    let value = String(raw == null ? '' : raw).trim();
    if (value.length >= 2) {
      const first = value[0];
      if ((first === '"' || first === "'") && value[value.length - 1] === first) {
        value = value.slice(1, -1);
      }
    }
    if (!value || value === '~') return home || '/';
    if (value === '-') return '';
    if (value.startsWith('~/')) return normalizePosix(`${home || ''}${value.slice(1)}`);
    if (value.startsWith('/')) return normalizePosix(value);
    // 相对路径：无法可靠得知 shell 的真实当前目录（shellCwd 只是估计值），
    // 因此含 `..` 的相对路径（如 `cd ..` / `cd ../x`）不跟随，避免导航到错误目录。
    if (value.split('/').includes('..')) return '';
    return normalizePosix(`${cwd || home || '/'}/${value}`);
  }

  function create(options) {
    const opts = options || {};
    const root = opts.root;
    if (!root) return null;
    const onLayout = typeof opts.onLayout === 'function' ? opts.onLayout : () => {};
    const onCd = typeof opts.onCd === 'function' ? opts.onCd : null;
    const onPopOut = typeof opts.onPopOut === 'function' ? opts.onPopOut : null;
    // 内嵌面板：路径行最左侧的关闭图标（收起面板，与终端右键「切换文件管理器」一致）。
    const onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    // 独立文件窗口：目录右键「在终端打开」（新开终端、SSH 连接到当前主机并进入该目录）。
    const onOpenInTerminal =
      typeof opts.onOpenInTerminal === 'function' ? opts.onOpenInTerminal : null;
    // 打开文件传输窗口（穿梭框）：传入当前连接与目录，传输窗口左侧据此定位。
    const onOpenTransfer = typeof opts.onOpenTransfer === 'function' ? opts.onOpenTransfer : null;
    const onConnectionState =
      typeof opts.onConnectionState === 'function' ? opts.onConnectionState : () => {};
    const layoutData = Object.assign({}, DEFAULT_LAYOUT, opts.layout || {});
    // 列宽统一成占比（旧版 px 记录在此归一化）。
    normalizeColRatios(layoutData);

    const state = {
      id: '',
      target: '',
      // 连接参数（target + 手动填写的 user/host/port/auth/key/password，见 file-window.js）
      connection: { target: '' },
      active: Boolean(opts.active),
      connecting: false,
      connected: false,
      busy: false,
      home: '',
      cwd: '',
      // 终端 shell 的「当前目录」估计值（cd 跟随用；初始 = 家目录，cd 成功后同步）
      shellCwd: '',
      // 连接就绪前收到的 cd 参数，连上后再跟随
      pendingCd: null,
      // 打开时希望进入的初始目录（如从内嵌面板分离出来时带过去的当前目录）
      pendingStart: '',
      // 连接就绪前请求的「上传到此处」：连上后再打开系统文件选择窗口
      pendingUpload: false,
      entries: [],
      // 文件列表多选：selection = 选中的远端文件路径集合（**不含目录**：目录不可选中），
      // anchor = Shift 范围选择的锚点。
      selection: new Set(),
      anchor: '',
      // 列表排序：列名（'' = 不排序 / name / size / time）+ 方向；初始值取持久化布局。
      sortKey: layoutData.sortKey || '',
      sortDir: layoutData.sortDir === 'desc' ? 'desc' : 'asc',
      expanded: new Set(),
      children: new Map(),
      // 正在加载子目录 / 导航的路径 → 计数：目录树行右侧显示旋转 loading。
      loading: new Map(),
      // 目录树行上一次单击的时间戳（用于忽略双击的第 2 次点击，避免「打开再关闭」）。
      lastTreeClick: null,
      progress: null,
    };

    /* ------------------------------- DOM ---------------------------------- */
    const treePane = el('div', { class: 'fm-tree-pane' });
    const pathRow = el('div', { class: 'fm-path-row' });
    const treeEl = el('div', { class: 'fm-tree' });
    treePane.append(pathRow, treeEl);

    const listPane = el('div', { class: 'fm-list-pane' });
    const listHead = el('div', { class: 'fm-list-head' });
    const listEl = el('div', { class: 'fm-list', tabindex: '0' });
    listPane.append(listHead, listEl);

    const treeDivider = el('div', { class: 'fm-divider-v' });
    const main = el('div', { class: 'fm-main' });
    main.append(treePane, treeDivider, listPane);

    const statusBar = el('div', { class: 'fm-status' });
    const statusPath = el('span', { class: 'fm-status-path' }, '');
    const statusMsg = el('span', { class: 'fm-status-msg' }, '');
    const progress = el('div', { class: 'fm-progress hidden' });
    const progressFill = el('div', { class: 'fm-progress-fill' });
    progress.append(progressFill);
    statusBar.append(statusPath, progress, statusMsg);

    const wrap = el('div', { class: 'fm-wrap' });
    wrap.append(main, statusBar);
    root.appendChild(wrap);

    /* path row: [close][popout][refresh][home][upload][input]
       分离为独立窗口（仅内嵌面板）放刷新左侧；「在终端 cd 到此目录」已移除，
       改为目录树右键「进入该目录」（见 makeTreeRow）。
       最左侧的关闭图标（仅内嵌面板）= 收起面板（与终端右键「切换文件管理器」一致）；
       家目录右侧的上传图标 = 选本地文件 / 目录上传到当前目录（与右键「上传」一致）。 */
    const closeBtn = onClose
      ? el('button', { class: 'icon-btn fm-path-btn', type: 'button', 'data-tip': i18n.t('filesUi.close') })
      : null;
    if (closeBtn) {
      closeBtn.innerHTML = Icons.x(14);
      closeBtn.addEventListener('click', () => onClose());
    }
    const popBtn = onPopOut
      ? el('button', { class: 'icon-btn fm-path-btn', type: 'button', 'data-tip': i18n.t('filesUi.popOut') })
      : null;
    if (popBtn) {
      popBtn.innerHTML = Icons.external(14);
      popBtn.addEventListener('click', () => onPopOut(state.target, state.cwd));
    }
    const refreshBtn = el('button', { class: 'icon-btn fm-path-btn', type: 'button', 'data-tip': i18n.t('filesUi.refresh') });
    refreshBtn.innerHTML = Icons.refresh(14);
    const homeBtn = el('button', { class: 'icon-btn fm-path-btn', type: 'button', 'data-tip': i18n.t('filesUi.home') });
    homeBtn.innerHTML = Icons.home(14);
    const uploadBtn = el('button', { class: 'icon-btn fm-path-btn', type: 'button', 'data-tip': i18n.t('filesUi.upload') });
    uploadBtn.innerHTML = Icons.arrowUp(14);
    uploadBtn.addEventListener('click', () => chooseAndUpload(state.cwd));
    const pathInput = el('input', { class: 'fm-path-input', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: i18n.t('filesUi.pathPlaceholder') });
    for (const btn of [closeBtn, popBtn, refreshBtn, homeBtn, uploadBtn]) {
      if (btn) pathRow.appendChild(btn);
    }
    pathRow.appendChild(pathInput);
    /* list head cells */
    function headCell(label, cls, resizeKey, sortKey) {
      const cell = el('div', { class: `fm-head-cell ${cls}` });
      cell.appendChild(el('span', { class: 'fm-head-label' }, label || ''));
      if (sortKey) attachSort(cell, sortKey);
      if (resizeKey) {
        const handle = el('div', { class: 'fm-col-resize' });
        handle.addEventListener('mousedown', (event) => startColResize(event, resizeKey));
        cell.appendChild(handle);
      }
      return cell;
    }

    // 让列表头单元格可点击排序（不干扰列宽拖动把手）。
    function attachSort(cell, sortKey) {
      cell.dataset.sortKey = sortKey;
      cell.classList.add('fm-sortable');
      cell.appendChild(el('span', { class: 'fm-sort-ind' }, ''));
      cell.addEventListener('click', (event) => {
        if (event.target && event.target.closest && event.target.closest('.fm-col-resize')) return;
        toggleSort(sortKey);
      });
    }

    // 时间列表头 = 「时间」标签（可排序）。没有拖动把手：时间列是最后一列，
    // 它的宽度由「权限|时间」分界线上的把手调整（见 startColResize）。
    const timeCell = el('div', { class: 'fm-head-cell fm-head-time' });
    timeCell.append(el('span', { class: 'fm-head-time-label' }, i18n.t('filesUi.time')));
    attachSort(timeCell, 'time');

    /* 表头「全选」复选框：勾上 = 选中当前目录下全部文件（目录不可选，不计入）。 */
    const selectAllCheck = el('span', { class: 'fm-check' });
    selectAllCheck.innerHTML = Icons.check(9);
    selectAllCheck.addEventListener('click', () => {
      const next = fileSelection.toggleAll(rowPaths(), state.selection);
      state.selection = next.selection;
      state.anchor = next.anchor;
      applySelectionClasses();
      listEl.focus();
    });

    listHead.append(
      el('div', { class: 'fm-head-cell fm-head-check' }, ''),
      el('div', { class: 'fm-head-cell fm-head-icon' }, ''),
      headCell(i18n.t('filesUi.name'), 'fm-head-name', 'name', 'name'),
      headCell(i18n.t('filesUi.size'), 'fm-head-size', 'size', 'size'),
      headCell(i18n.t('filesUi.perm'), 'fm-head-perm', 'perm'),
      timeCell
    );
    listHead.querySelector('.fm-head-check').appendChild(selectAllCheck);

    /* 点击列头循环：升序 → 降序 → 不排序 → 升序…；并持久化到布局文件。 */
    function toggleSort(key) {
      if (state.sortKey !== key) {
        state.sortKey = key;
        state.sortDir = 'asc';
      } else if (state.sortDir === 'asc') {
        state.sortDir = 'desc';
      } else {
        state.sortKey = '';
        state.sortDir = 'asc';
      }
      layoutData.sortKey = state.sortKey;
      layoutData.sortDir = state.sortDir;
      updateSortIndicators();
      renderList();
      onLayout({ sortKey: state.sortKey, sortDir: state.sortDir });
    }

    function updateSortIndicators() {
      for (const cell of listHead.querySelectorAll('[data-sort-key]')) {
        const ind = cell.querySelector('.fm-sort-ind');
        if (!ind) continue;
        ind.textContent = cell.dataset.sortKey === state.sortKey ? (state.sortDir === 'asc' ? '↑' : '↓') : '';
      }
    }
    updateSortIndicators();

    /* 目录树宽 / 各列列宽：写进 CSS 变量，由样式直接使用。
       四个数据列用 **fr 占比**（合计恒为 100%）分配列表剩余宽度 —— 窗口 / 面板怎么缩放，
       列表都被完整占满，不会留空也不会溢出；内嵌面板与独立窗口一视同仁（不再按字号放大列宽）。
       目录树宽仍是 px（按 --fm-scale 缩放，用户可拖动）。 */
    function applyLayout() {
      treePane.style.setProperty('--fm-tree-width', `${layoutData.treeWidth}px`);
      listPane.style.setProperty('--fm-name', `${layoutData.name}fr`);
      listPane.style.setProperty('--fm-size', `${layoutData.size}fr`);
      listPane.style.setProperty('--fm-perm', `${layoutData.perm}fr`);
      listPane.style.setProperty('--fm-time', `${layoutData.time}fr`);
    }
    applyLayout();

    /* 当前缩放系数（内嵌面板 = 终端字号 ÷ 基准字号；独立文件窗口 = 1）：
       拖动列宽 / 分隔线时按它换算鼠标位移，保证「鼠标走多少像素、宽度就变多少像素」。 */
    function currentScale() {
      const raw = getComputedStyle(root).getPropertyValue('--fm-scale');
      const value = parseFloat(raw);
      return Number.isFinite(value) && value > 0 ? value : 1;
    }

    /* ---------------------------- status helpers -------------------------- */
    let statusTimer = null;
    function clearStatusTimer() {
      if (statusTimer) {
        clearTimeout(statusTimer);
        statusTimer = null;
      }
    }
    /* 状态栏日志：同时写渲染层控制台与主进程（控制台 + 当天文件日志）。
       仅在渲染进程无 window.ships.log（如独立测试）时降级为仅 console。 */
    function writeLog(text) {
      try {
        console.log(text);
      } catch (err) {
        /* ignore */
      }
      try {
        if (window.ships && typeof window.ships.log === 'function') window.ships.log(text);
      } catch (err) {
        /* ignore */
      }
    }
    /* 所有状态栏提示：保留 STATUS_TTL_MS 后惰性清除（下一次设置会重置计时），
       并同步写控制台日志与文件日志。 */
    function setStatus(message, isError) {
      clearStatusTimer();
      const text = message || '';
      statusMsg.textContent = text;
      statusMsg.style.color = isError ? 'var(--color-danger)' : '';
      if (text) {
        writeLog(`[file-manager] ${text}`);
        statusTimer = setTimeout(() => {
          statusTimer = null;
          statusMsg.textContent = '';
          statusMsg.style.color = '';
        }, STATUS_TTL_MS);
      }
    }
    function setStatusPath(path) {
      statusPath.textContent = path || '';
    }
    function setProgress(value) {
      if (value == null) {
        state.progress = null;
        progress.classList.add('hidden');
        progressFill.style.width = '0%';
        return;
      }
      state.progress = value;
      progress.classList.remove('hidden');
      const percent = value.total ? clamp((value.transferred / value.total) * 100, 0, 100) : 0;
      progressFill.style.width = `${percent.toFixed(0)}%`;
    }
    function errorText(result) {
      const key = ERROR_KEYS[result && result.code];
      if (key) return i18n.t(key);
      const detail = result && result.error ? String(result.error) : '';
      return i18n.t('filesUi.connectFailed', { error: detail || 'error' });
    }

    /* -------------------------------- tree -------------------------------- */
    function beginLoading(path) {
      if (!path) return;
      state.loading.set(path, (state.loading.get(path) || 0) + 1);
      renderTree();
    }

    function endLoading(path) {
      if (!path) return;
      const count = (state.loading.get(path) || 0) - 1;
      if (count > 0) state.loading.set(path, count);
      else state.loading.delete(path);
      renderTree();
    }

    function ensureChildren(path) {
      if (state.children.has(path)) return Promise.resolve(state.children.get(path));
      beginLoading(path);
      return window.ships.sftp
        .list(state.id, path)
        .then((result) => {
          const dirs = result && result.ok
            ? result.entries
                .filter((entry) => entry.type === 'dir')
                .map((entry) => ({
                  name: entry.name,
                  path: joinPath(path, entry.name),
                  isSymlink: Boolean(entry.isSymlink),
                }))
            : [];
          state.children.set(path, dirs);
          return dirs;
        })
        .catch(() => {
          state.children.set(path, []);
          return [];
        })
        .finally(() => endLoading(path));
    }

    /* 目录右键菜单：目录树节点与文件列表里的目录行共用。 */
    function directoryMenuItems(path) {
      const items = [];
      if (onCd) {
        items.push({ label: i18n.t('filesUi.cdEnter'), icon: 'arrowRight', run: () => enterDirectory(path) });
      }
      if (onOpenInTerminal) {
        items.push({
          label: i18n.t('filesUi.openInTerminal'),
          icon: 'terminal',
          run: () =>
            onOpenInTerminal({ path, target: state.target, connection: state.connection || {} }),
        });
      }
      if (onOpenTransfer) {
        items.push({
          label: i18n.t('filesUi.openTransfer'),
          icon: 'transfer',
          run: () =>
            onOpenTransfer({ path, target: state.target, connection: state.connection || {} }),
        });
      }
      items.push(
        { label: i18n.t('filesUi.upload'), icon: 'arrowUp', run: () => chooseAndUpload(path) },
        { label: i18n.t('filesUi.refresh'), icon: 'refresh', run: () => refreshCurrent() },
        { label: i18n.t('filesUi.copyPath'), icon: 'copy', run: () => copyPath([path]) },
        { label: i18n.t('filesUi.copyReference'), icon: 'copy', run: () => copyReference([path]) }
      );
      return items;
    }

    function makeTreeRow(name, path, depth, isSymlink) {
      const expanded = state.expanded.has(path);
      // 缩进：基准 6px + 每层 14px，按缩放系数换算（内嵌面板放大后缩进同步放大）。
      const row = el('div', {
        class: 'fm-tree-row',
        style: `padding-left:calc(${6 + depth * 14}px * var(--fm-scale, 1))`,
      });
      if (isSymlink) row.classList.add('fm-tree-row-symlink');
      const caret = el('span', { class: `fm-tree-caret${expanded ? ' open' : ''}` });
      caret.innerHTML = Icons.caretRight(11);
      caret.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleExpand(path);
      });
      const icon = el('span', { class: 'fm-tree-icon' });
      icon.innerHTML = Icons.folder(13);
      const label = el('span', { class: 'fm-tree-label' }, '');
      label.textContent = name;
      row.append(caret, icon, label);
      // 正在加载该目录的子项 / 导航：名称右侧显示旋转 loading。
      if (state.loading.has(path)) row.appendChild(el('span', { class: 'fm-tree-spinner' }));
      row.addEventListener('click', () => {
        // 目录树单击即导航；双击的第 2 次点击直接忽略（否则树重绘后同一次双击会重复导航，
        // 表现为「打开后又关掉 / 跳到别的目录」）。
        const now = Date.now();
        if (state.lastTreeClick && state.lastTreeClick.path === path && now - state.lastTreeClick.ts < 400) {
          state.lastTreeClick.ts = now;
          return;
        }
        state.lastTreeClick = { path, ts: now };
        navigate(path);
      });
      // 目录**不响应双击**：双击不再产生额外动作（只保留单击导航）。
      row.addEventListener('dblclick', (event) => event.preventDefault());
      // 目录节点右键：进入该目录（仅内嵌面板：在当前终端 cd 过去）/ 上传 / 复制路径 / 复制传输命令。
      row.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        setStatusPath(path);
        openContextMenu(event.clientX, event.clientY, directoryMenuItems(path));
      });
      if (state.cwd === path) row.classList.add('selected');
      return row;
    }

    function renderTree() {
      treeEl.innerHTML = '';
      const render = (name, path, depth, isSymlink) => {
        treeEl.appendChild(makeTreeRow(name, path, depth, isSymlink));
        if (!state.expanded.has(path)) return;
        const kids = state.children.get(path);
        if (!kids) return;
        for (const child of kids) render(child.name, child.path, depth + 1, child.isSymlink);
      };
      render('/', '/', 0, false);
    }

    function scrollTreeToSelected() {
      const node = treeEl.querySelector('.fm-tree-row.selected');
      if (!node) return;
      // 直接把目录树的滚动容器滚到刚好露出选中节点（比 scrollIntoView 更可控）。
      const treeRect = treeEl.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      if (nodeRect.top < treeRect.top) {
        treeEl.scrollTop -= treeRect.top - nodeRect.top + 8;
      } else if (nodeRect.bottom > treeRect.bottom) {
        treeEl.scrollTop += nodeRect.bottom - treeRect.bottom + 8;
      }
    }

    function toggleExpand(path) {
      if (state.expanded.has(path)) {
        state.expanded.delete(path);
        renderTree();
        return;
      }
      state.expanded.add(path);
      renderTree();
      if (!state.children.has(path)) {
        ensureChildren(path).then(() => {
          if (state.expanded.has(path)) renderTree();
        });
      }
    }

    function expandTo(path) {
      const parts = String(path || '/').split('/').filter(Boolean);
      state.expanded.add('/');
      let cur = '/';
      const walk = (index) => {
        if (index >= parts.length) return Promise.resolve();
        cur = cur === '/' ? `/${parts[index]}` : `${cur}/${parts[index]}`;
        return ensureChildren(cur).then(() => {
          state.expanded.add(cur);
          return walk(index + 1);
        });
      };
      return ensureChildren('/')
        .then(() => walk(0))
        .then(() => renderTree());
    }

    /* -------------------------------- list -------------------------------- */
    /* 按当前排序列 / 方向对文件排序（'' = 不排序，保持服务端返回顺序；名称 / 体积 / 时间）。
       目录始终排在文件前面，排序只在目录组与文件组内部生效。 */
    function sortedEntries() {
      const dirs = [];
      const files = [];
      for (const entry of state.entries) {
        if (entry.type === 'dir') dirs.push(entry);
        else files.push(entry);
      }
      if (!state.sortKey) return dirs.concat(files);
      const dir = state.sortDir === 'desc' ? -1 : 1;
      const compare = (a, b) => {
        let cmp;
        if (state.sortKey === 'size') cmp = (Number(a.size) || 0) - (Number(b.size) || 0);
        else if (state.sortKey === 'time') cmp = (Number(a.mtime) || 0) - (Number(b.mtime) || 0);
        else cmp = String(a.name || '').localeCompare(String(b.name || ''));
        return cmp * dir;
      };
      dirs.sort(compare);
      files.sort(compare);
      return dirs.concat(files);
    }

    /* 当前目录下、按显示顺序排列的**文件**远端路径（目录不可选中，不参与选择）。 */
    function rowPaths() {
      return fileSelection.filePaths(sortedEntries(), (entry) => joinPath(state.cwd, entry.name));
    }
    function selectionPaths() {
      return rowPaths().filter((p) => state.selection.has(p));
    }
    function selectOnly(path) {
      state.selection = new Set([path]);
      state.anchor = path;
    }

    /* 选中一个文件行：
       - 普通点击 = 只选它（替换当前选择）；
       - Shift + 点击 = 从锚点连选一段；
       - Ctrl / Cmd + 点击 = 增删这一条（保留其它已选）；
       - 点复选框 = 始终按「增删单条」处理（勾上 / 取消勾选）。
       目录不可选中（目录行不进入选择集合）。 */
    function applyRowSelection(path, event, fromCheckbox) {
      const next = fileSelection.apply({
        paths: rowPaths(),
        selection: state.selection,
        anchor: state.anchor,
        path,
        shift: Boolean(event && event.shiftKey),
        meta: Boolean(event && (event.metaKey || event.ctrlKey)),
        fromCheckbox: Boolean(fromCheckbox),
      });
      state.selection = next.selection;
      state.anchor = next.anchor;
    }

    /* 列表第一行 `..`：有上一级目录时显示（根目录除外），点击回到上一级。 */
    function makeParentRow() {
      const parent = parentPath(state.cwd);
      if (!parent) return null;
      const row = el('div', { class: 'fm-row fm-row-dir fm-row-parent' });
      row.appendChild(el('span', { class: 'fm-cell-check' }, ''));
      const icon = el('span', { class: 'fm-cell-icon' });
      icon.innerHTML = Icons.arrowUp(13);
      const name = el('span', { class: 'fm-cell-name' }, '..');
      const size = el('span', { class: 'fm-cell-size' }, '-');
      const perm = el('span', { class: 'fm-cell-perm' }, '');
      const time = el('span', { class: 'fm-cell-time' }, '');
      row.append(icon, name, size, perm, time);
      row.addEventListener('dblclick', () => navigate(parent));
      return row;
    }

    /* 只更新选中样式（不重建 DOM，避免单击后 dblclick 因节点被替换而失效）。 */
    function applySelectionClasses() {
      for (const row of listEl.querySelectorAll('.fm-row[data-path]')) {
        const path = row.dataset.path;
        const selected = state.selection.has(path);
        row.classList.toggle('selected', selected);
        const check = row.querySelector('.fm-check');
        if (check) check.classList.toggle('checked', selected);
      }
      updateSelectAllState();
    }

    /* 表头「全选」复选框：全选 / 全不选当前目录下的文件（目录不可选）。 */
    function updateSelectAllState() {
      if (!selectAllCheck) return;
      const files = rowPaths();
      const selected = files.filter((path) => state.selection.has(path)).length;
      selectAllCheck.classList.toggle('checked', files.length > 0 && selected === files.length);
      selectAllCheck.classList.toggle('indeterminate', selected > 0 && selected < files.length);
    }

    /* 双击文本文件：用内置编辑器（新窗口）打开；编辑器窗口随文件管理器销毁而关闭。 */
    function openInEditor(path) {
      if (!state.connected || !state.id || !window.ships.fileEditor) return;
      window.ships.fileEditor
        .open({ sessionId: state.id, path, name: baseName(path) })
        .then((result) => {
          if (!result || !result.ok) {
            setStatus(i18n.t('filesUi.editFailed', { error: (result && result.error) || 'error' }), true);
          }
        })
        .catch((err) => setStatus(i18n.t('filesUi.editFailed', { error: err.message }), true));
    }

    function renderList() {
      listEl.innerHTML = '';
      const files = state.entries;
      const parentRow = makeParentRow();
      if (state.busy && !files.length) {
        if (parentRow) listEl.appendChild(parentRow);
        listEl.appendChild(el('div', { class: 'fm-list-hint' }, i18n.t('filesUi.loading')));
        return;
      }
      if (!files.length) {
        if (parentRow) listEl.appendChild(parentRow);
        listEl.appendChild(el('div', { class: 'fm-list-hint' }, i18n.t('filesUi.empty')));
        return;
      }
      if (parentRow) listEl.appendChild(parentRow);
      for (const entry of sortedEntries()) {
        const path = joinPath(state.cwd, entry.name);
        const isDir = entry.type === 'dir';
        const row = el('div', { class: 'fm-row' });
        row.dataset.path = path;
        const selected = state.selection.has(path);
        if (selected) row.classList.add('selected');
        // 复选框列：**只有文件可勾选**，目录留空占位（目录不可选中）。
        const checkCell = el('span', { class: 'fm-cell-check' });
        if (!isDir) {
          const check = el('span', { class: `fm-check${selected ? ' checked' : ''}` });
          check.innerHTML = Icons.check(9);
          checkCell.appendChild(check);
        }
        const icon = el('span', { class: 'fm-cell-icon' });
        icon.innerHTML = (isDir ? Icons.folder : (Icons[iconFor(entry.name)] || Icons.file))(13);
        const name = el('span', { class: 'fm-cell-name' }, '');
        name.textContent = entry.name;
        // 目录不显示体积（SFTP 返回的 size 对目录没有意义），权限 / 时间照常显示。
        const size = el('span', { class: 'fm-cell-size' }, formatEntrySize(entry));
        const time = el('span', { class: 'fm-cell-time' }, formatTime(entry.mtime));
        const perm = el('span', { class: 'fm-cell-perm' }, formatMode(entry.mode, entry.isSymlink ? 'link' : entry.type));
        row.append(checkCell, icon, name, size, perm, time);
        if (isDir) {
          row.classList.add('fm-row-dir');
          if (entry.isSymlink) row.classList.add('fm-row-symlink-dir');
        }

        // 单击行：选中该文件（Shift 连选 / Ctrl·Cmd 增删）；点复选框 = 勾选 / 取消勾选。
        row.addEventListener('click', (event) => {
          setStatusPath(path);
          if (isDir) {
            // 目录不可选中：只更新状态栏路径（进入目录靠双击）。
            applySelectionClasses();
            listEl.focus();
            scrollTreeToSelected();
            return;
          }
          const fromCheckbox = Boolean(
            event.target && event.target.closest ? event.target.closest('.fm-check') : null
          );
          applyRowSelection(path, event, fromCheckbox);
          applySelectionClasses();
          // 让列表获得焦点，便于 Cmd/Ctrl+C 复制选中行（见 wrap 的 keydown）。
          listEl.focus();
          // 点文件时把左侧目录树滚动定位到它所在的目录节点。
          scrollTreeToSelected();
        });

        // 双击：目录进入；已知二进制 / 非文本类型（NON_TEXT_EXTENSIONS）不论大小都
        // 下载并在 Finder 中定位；其余 ≤ 30M 的文件用内置编辑器打开；
        // 30M–128M 的文件下载后用 VS Code 打开；其余用系统默认程序（下载 + 定位）。
        row.addEventListener('dblclick', () => {
          if (isDir) {
            // 目录还在加载（子项未就绪 / 列表正在刷新）时**不响应双击**，
            // 避免连点导致重复导航 / 跳到未加载完的目录。
            if (state.loading.has(path) || state.busy) return;
            navigate(path);
            return;
          }
          if (isBinaryEntry(entry)) {
            openFiles([path]);
            return;
          }
          if (isEditorEntry(entry)) {
            openInEditor(path);
            return;
          }
          if (isVSCodeSizeEntry(entry)) openFilesVSCode([path]);
          else openFiles([path]);
        });

        if (isDir) {
          row.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            setStatusPath(path);
            openContextMenu(event.clientX, event.clientY, directoryMenuItems(path));
          });
          listEl.appendChild(row);
          continue;
        }

        row.addEventListener('contextmenu', (event) => {
          event.preventDefault();
          // 右键未选中的行：先只选它；已选中的行：保留当前多选。
          // 菜单里的操作对**全部选中文件**生效（paths = 选中集合）。
          if (!state.selection.has(path)) selectOnly(path);
          setStatusPath(path);
          applySelectionClasses();
          listEl.focus();
          scrollTreeToSelected();
          const paths = selectionPaths();
          const selectedEntries = sortedEntries().filter((item) =>
            state.selection.has(joinPath(state.cwd, item.name))
          );
          const items = [];
          // 禁用项也显示（灰色不可点），不隐藏。
          const singleEntry = selectedEntries.length === 1 ? selectedEntries[0] : null;
          items.push({
            label: i18n.t('filesUi.editFile'),
            icon: 'edit',
            disabled: !singleEntry || !isEditorEntry(singleEntry),
            run: () => openInEditor(paths[0]),
          });
          items.push({ label: nativeOpenLabel(), icon: 'folder', run: () => openFiles(paths) });
          items.push({
            label: i18n.t('filesUi.openVSCode'),
            icon: 'code',
            disabled: !selectedEntries.length || !selectedEntries.every((item) => !isBinaryEntry(item)),
            run: () => openFilesVSCode(paths),
          });
          // pcap / pcapng 才显示 Wireshark 项；超过 4GB 时置灰不可点。
          if (selectedEntries.length && selectedEntries.every((item) => WIRESHARK_EXTENSIONS.has(entryExtension(item)))) {
            items.push({
              label: i18n.t('filesUi.openWireshark'),
              icon: 'globe',
              disabled: !selectedEntries.every((item) => isWiresharkEntry(item)),
              run: () => openFilesWireshark(paths),
            });
          }
          if (onOpenTransfer) {
            items.push({
              label: i18n.t('filesUi.openTransfer'),
              icon: 'transfer',
              run: () =>
                onOpenTransfer({
                  path: parentPath(path),
                  target: state.target,
                  connection: state.connection || {},
                }),
            });
          }
          items.push(
            { label: i18n.t('filesUi.download'), icon: 'download', run: () => downloadFiles(paths) },
            { label: i18n.t('filesUi.refresh'), icon: 'refresh', run: () => refreshCurrent() },
            { label: i18n.t('filesUi.delete'), icon: 'trash', run: () => confirmRemoveFiles(paths) },
            { label: i18n.t('filesUi.copyPath'), icon: 'copy', run: () => copyPath(paths) },
            { label: i18n.t('filesUi.copyReference'), icon: 'copy', run: () => copyReference(paths) }
          );
          openContextMenu(event.clientX, event.clientY, items);
        });
        listEl.appendChild(row);
      }
      // 列表重绘后同步表头「全选」复选框的状态。
      updateSelectAllState();
    }

    /* ------------------------------ navigation ---------------------------- */
    async function loadList(path, quiet) {
      if (!state.connected) return false;
      state.busy = true;
      renderList();
      let result = null;
      try {
        result = await window.ships.sftp.list(state.id, path);
      } catch (err) {
        result = { ok: false, code: 'connect', error: err.message };
      }
      state.busy = false;
      if (!result || !result.ok) {
        if (!quiet) setStatus(errorText(result), true);
        renderList();
        return false;
      }
      state.cwd = result.path;
      state.home = result.home || state.home;
      // 目录也进入右侧文件列表（固定排在最前，点击 = 进入该目录），不再只出现在左侧目录树。
      state.entries = result.entries;
      state.selection = new Set();
      state.anchor = '';
      pathInput.value = result.path;
      setStatusPath(result.path);
      renderTree();
      renderList();
      scrollTreeToSelected();
      return true;
    }

    function navigate(path, quiet) {
      if (!state.connected) return Promise.resolve(false);
      state.expanded.add(path);
      beginLoading(path);
      if (!state.children.has(path)) {
        ensureChildren(path).then(() => {
          if (state.expanded.has(path)) renderTree();
        });
      }
      // 任何导航（目录树 / 路径输入 / cd 跟随 / 历史）成功后都展开到当前目录并滚动定位，
      // 保证目录树里一定出现该节点、点文件时能定位到它所在的目录。
      return loadList(path, quiet)
        .then((ok) => {
          if (!ok) return ok;
          return expandTo(state.cwd).then(() => {
            scrollTreeToSelected();
            return true;
          });
        })
        .finally(() => endLoading(path));
    }

    /* 终端里输入 `cd <arg>` 且成功时跟随：把参数解析成远端绝对路径后导航。
       相对路径按「终端 shell 的当前目录」（shellCwd）解析，而不是文件面板自己浏览到的目录 ——
       两者可能因为手动浏览而分叉；shellCwd 初始 = 家目录，每次 cd 成功后同步。
       目标不存在时静默保持当前目录（见 navigate 的 quiet）。 */
    async function followCd(raw) {
      if (!state.connected) {
        state.pendingCd = raw; // 连接还没就绪：先记下，连上后再跟随
        return;
      }
      const base = state.shellCwd || state.home;
      const target = resolveCd(raw, base, state.home);
      if (!target) return;
      const ok = await navigate(target, true);
      if (ok) {
        state.shellCwd = state.cwd;
        recordCd(state.cwd);
      }
    }

    /* 记录「cd 历史」（按 ssh 目标关联，见 cd-history-service）：仅记录 via cd 到达的目录。 */
    function recordCd(path) {
      if (!state.connected || !path) return;
      window.ships.sftp.cdHistory.add(state.id, path).catch(() => {});
    }

    /* ------------------------------- actions ------------------------------ */
    /* 右键「复制路径」：把选中的远端绝对路径写入系统剪贴板（多条按换行），状态栏回显。 */
    async function copyPath(paths) {
      const list = (paths || []).filter(Boolean);
      if (!state.connected || !list.length) return;
      const result = await window.ships.sftp.copyPath(list);
      if (result && result.ok) setStatus(i18n.t('filesUi.copiedPath', { path: list.join('\n') }));
      else setStatus(i18n.t('filesUi.copyFailed'), true);
    }

    /* 右键「复制引用」：把「用户名@地址:远端绝对路径」写入系统剪贴板（多条按换行）。 */
    async function copyReference(paths) {
      const list = (paths || []).filter(Boolean);
      if (!state.connected || !list.length) return;
      const result = await window.ships.sftp.copyReference(state.id, list);
      if (result && result.ok) {
        setStatus(i18n.t('filesUi.copiedReference', { reference: (result.references || []).join('\n') }));
      } else {
        setStatus(i18n.t('filesUi.copyFailed'), true);
      }
    }

    /* 右键「刷新」：重新读取当前目录（文件列表 + 目录树），并清掉状态栏的完成提示。 */
    function refreshCurrent() {
      setStatus('');
      if (!state.connected) return;
      state.children.delete(state.cwd);
      ensureChildren(state.cwd).then(() => renderTree());
      loadList(state.cwd);
    }

    /* 右键「删除」：二次确认后经 SFTP 删除选中的远端文件，完成后刷新文件列表。 */
    function confirmRemoveFiles(paths) {
      const list = (paths || []).filter(Boolean);
      if (!state.connected || !list.length) return;
      openConfirmMenu({
        message: i18n.t('filesUi.deleteConfirm', { count: list.length }),
        confirmLabel: i18n.t('filesUi.deleteConfirmAction'),
        cancelLabel: i18n.t('filesUi.cancel'),
        confirmIcon: 'trash',
        cancelIcon: 'x',
        run: () => removeFiles(list),
      });
    }

    /* 经 SFTP 删除远端文件（逐个），完成后刷新当前目录列表。 */
    async function removeFiles(paths) {
      if (!state.connected) return;
      for (const path of paths) {
        const name = baseName(path);
        setStatus(i18n.t('filesUi.deleting', { name }), false);
        const result = await window.ships.sftp.remove(state.id, path);
        if (result && result.ok) setStatus(i18n.t('filesUi.deleted', { name }), false);
        else setStatus(i18n.t('filesUi.deleteFailed', { error: (result && result.error) || 'error' }), true);
      }
      loadList(state.cwd);
    }

    /* 单选 / 多选后按 Cmd/Ctrl+C：把选中行按表格列导出为 CSV 写入剪贴板。 */
    function csvField(value) {
      const s = String(value == null ? '' : value);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }
    function copySelectionCsv() {
      const ordered = sortedEntries().filter((entry) => state.selection.has(joinPath(state.cwd, entry.name)));
      if (!ordered.length) return;
      const rows = [
        [i18n.t('filesUi.name'), i18n.t('filesUi.size'), i18n.t('filesUi.perm'), i18n.t('filesUi.time')],
        ...ordered.map((entry) => [
          entry.name,
          formatEntrySize(entry),
          formatMode(entry.mode, entry.isSymlink ? 'link' : entry.type),
          formatTime(entry.mtime),
        ]),
      ];
      const csv = rows.map((row) => row.map(csvField).join(',')).join('\n');
      window.ships.sftp.copyText(csv).then((result) => {
        if (result && result.ok) setStatus(i18n.t('filesUi.copiedCsv', { count: ordered.length }));
        else setStatus(i18n.t('filesUi.copyFailed'), true);
      });
    }

    /* 下载一个远端文件并更新进度 / 状态。 */
    async function downloadOne(path) {
      const name = baseName(path);
      setProgress({ name, transferred: 0, total: 0, direction: 'download' });
      setStatus(i18n.t('filesUi.downloading', { name }), false);
      const result = await window.ships.sftp.download(state.id, path);
      setProgress(null);
      if (result && result.ok) setStatus(i18n.t('filesUi.downloaded', { path: result.path }));
      else setStatus(i18n.t('filesUi.downloadFailed', { error: (result && result.error) || 'error' }), true);
    }

    async function downloadFiles(paths) {
      for (const path of (paths || []).filter(Boolean)) await downloadOne(path);
    }

    /* 右键「打开」：逐个下载到下载目录，完成后由主进程在系统文件管理器中定位。 */
    async function openFiles(paths) {
      for (const path of (paths || []).filter(Boolean)) {
        const name = baseName(path);
        setProgress({ name, transferred: 0, total: 0, direction: 'download' });
        setStatus(i18n.t('filesUi.downloading', { name }), false);
        const result = await window.ships.sftp.open(state.id, path);
        setProgress(null);
        if (result && result.ok) setStatus(i18n.t('filesUi.opened', { path: result.path }));
        else setStatus(i18n.t('filesUi.downloadFailed', { error: (result && result.error) || 'error' }), true);
      }
    }

    /* 右键「用 VS Code 打开」：逐个下载后用 VS Code 打开。 */
    async function openFilesVSCode(paths) {
      for (const path of (paths || []).filter(Boolean)) {
        const name = baseName(path);
        setProgress({ name, transferred: 0, total: 0, direction: 'download' });
        setStatus(i18n.t('filesUi.downloading', { name }), false);
        const result = await window.ships.sftp.openVSCode(state.id, path);
        setProgress(null);
        if (result && result.ok) setStatus(i18n.t('filesUi.openedVSCode', { path: result.path }));
        else setStatus(i18n.t('filesUi.downloadFailed', { error: (result && result.error) || 'error' }), true);
      }
    }

    /* 右键「用 Wireshark 打开」：逐个下载后用 Wireshark 打开。 */
    async function openFilesWireshark(paths) {
      for (const path of (paths || []).filter(Boolean)) {
        const name = baseName(path);
        setProgress({ name, transferred: 0, total: 0, direction: 'download' });
        setStatus(i18n.t('filesUi.downloading', { name }), false);
        const result = await window.ships.sftp.openWireshark(state.id, path);
        setProgress(null);
        if (result && result.ok) setStatus(i18n.t('filesUi.openedWireshark', { path: result.path }));
        else setStatus(i18n.t('filesUi.downloadFailed', { error: (result && result.error) || 'error' }), true);
      }
    }

    /* 上传一组本地路径（拖拽 / Cmd+V 粘贴 / 目录右键「上传」共用）；逐个上传并更新进度。 */
    async function uploadLocalPaths(paths, targetDir) {
      if (!state.connected || !paths || !paths.length) return;
      const dir = targetDir || state.cwd;
      for (const localPath of paths) {
        const name = String(localPath).split('/').pop() || localPath;
        setStatus(i18n.t('filesUi.uploading', { name }), false);
        setProgress({ name, transferred: 0, total: 0, direction: 'upload' });
        const result = await window.ships.sftp.upload(state.id, localPath, dir);
        setProgress(null);
        if (result && result.ok) setStatus(i18n.t('filesUi.uploaded', { name: result.name }));
        else setStatus(i18n.t('filesUi.uploadFailed', { error: (result && result.error) || 'error' }), true);
      }
      loadList(state.cwd);
    }

    /* file:// URL -> 本地绝对路径；非 file 协议返回空串。 */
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

    /* 从拖拽 / 粘贴的 DataTransfer 里取本地文件绝对路径（去重）。
       Finder 复制文件时优先读 files，个别情况只有 text/uri-list 的 file:// 路径。 */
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

    /* 目录树节点右键「上传」：打开系统文件选择窗口，选中后上传到该目录。 */
    async function chooseAndUpload(targetDir) {
      if (!state.connected) return;
      const result = await window.ships.openFiles();
      if (result && result.paths && result.paths.length) uploadLocalPaths(result.paths, targetDir);
    }

    /* 上传到当前目录：已连接时直接弹系统文件选择窗口；连接未就绪则排队，连上后再弹。
       供终端右键菜单「上传文件到此处」使用（会先打开内嵌文件面板）。 */
    function uploadToCurrent() {
      if (!state.connected) {
        state.pendingUpload = true;
        return;
      }
      chooseAndUpload(state.cwd);
    }

    async function connect() {
      if (!state.target || state.connected || state.connecting) return;
      state.connecting = true;
      onConnectionState('connecting');
      const connection = state.connection || {};
      // 显式填写了地址时按「用户名@地址:端口」输出，便于直接在日志里看到连接参数。
      const label = connection.host
        ? `${connection.username ? `${connection.username}@` : ''}${connection.host}` +
          (Number(connection.port) && Number(connection.port) !== 22 ? `:${connection.port}` : '')
        : connection.target || state.target || '';
      setStatus(i18n.t('filesUi.connecting', { target: label || '-' }), false);
      let result = null;
      try {
        result = await window.ships.sftp.connect(state.connection);
      } catch (err) {
        result = { ok: false, code: 'connect', error: err.message };
      }
      state.connecting = false;
      if (!result || !result.ok) {
        onConnectionState('failed');
        setStatus(errorText(result), true);
        return;
      }
      state.id = result.id;
      state.connected = true;
      onConnectionState('connected');
      state.home = result.home || '/';
      state.shellCwd = state.home;
      state.children = new Map();
      state.expanded = new Set();
      state.loading = new Map();
      state.entries = [];
      state.cwd = state.home;
      state.selection = new Set();
      state.anchor = '';
      setStatus(i18n.t('filesUi.connected', { target: state.target }), false);
      setStatusPath(state.home);
      pathInput.value = state.home;
      await expandTo(state.home);
      await loadList(state.home);
      if (state.pendingStart) {
        const dir = state.pendingStart;
        state.pendingStart = '';
        await navigate(dir);
      }
      if (state.pendingCd != null) {
        const raw = state.pendingCd;
        state.pendingCd = null;
        followCd(raw);
      }
      if (state.pendingUpload) {
        state.pendingUpload = false;
        chooseAndUpload(state.cwd);
      }
    }

    function resetConnection() {
      closeHistoryMenu();
      // 文件管理器销毁 / 断开 / 切换目标时，关闭它打开的内置编辑器窗口。
      try {
        if (window.ships && window.ships.fileEditor) window.ships.fileEditor.closeAll();
      } catch (err) {
        /* ignore */
      }
      if (state.id) window.ships.sftp.close(state.id);
      state.id = '';
      state.connecting = false;
      state.connected = false;
      state.home = '';
      state.cwd = '';
      state.shellCwd = '';
      state.pendingCd = null;
      state.pendingStart = '';
      state.pendingUpload = false;
      state.entries = [];
      state.selection = new Set();
      state.anchor = '';
      state.expanded = new Set();
      state.children = new Map();
      state.loading = new Map();
      treeEl.innerHTML = '';
      listEl.innerHTML = '';
      setProgress(null);
      setStatusPath('');
      setStatus('');
      onConnectionState('idle');
    }

    /* ---------------------------- resizing -------------------------------- */
    /* 四个数据列当前的实际总宽（px）：把鼠标位移换算成占比变化。 */
    function columnsWidth() {
      let total = 0;
      for (const key of COL_KEYS) {
        const cell = listHead.querySelector(`.fm-head-${key}`);
        if (cell) total += cell.getBoundingClientRect().width;
      }
      return total;
    }

    /* 列宽拖动：把手位于相邻两列的分界线上（文件名|体积、体积|权限、权限|时间），
       拖动即调整这两列的**占比**（合计恒为 100%，列表宽度始终被占满）。 */
    function startColResize(event, key) {
      event.preventDefault();
      const index = COL_KEYS.indexOf(key);
      const nextKey = index >= 0 && index < COL_KEYS.length - 1 ? COL_KEYS[index + 1] : '';
      if (!nextKey) return;
      const startX = event.clientX;
      const startRatio = layoutData[key];
      const startNext = layoutData[nextKey];
      const total = columnsWidth();
      const onMove = (moveEvent) => {
        // 列宽是占比（不随字号缩放），鼠标位移按「四列当前总宽」直接折算成占比变化，
        // 边界始终跟着鼠标走。
        const delta = moveEvent.clientX - startX;
        const max = startRatio + startNext - MIN_COL_PCT;
        const ratio = clamp(
          startRatio + (total > 0 ? (delta / total) * 100 : 0),
          MIN_COL_PCT,
          Math.max(MIN_COL_PCT, max)
        );
        layoutData[key] = ratio;
        layoutData[nextKey] = startRatio + startNext - ratio;
        applyLayout();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        onLayout({ [key]: layoutData[key], [nextKey]: layoutData[nextKey] });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }

    treeDivider.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = layoutData.treeWidth;
      const onMove = (moveEvent) => {
        const scale = currentScale();
        layoutData.treeWidth = clamp(startWidth + (moveEvent.clientX - startX) / scale, MIN_TREE, 1200);
        applyLayout();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        onLayout({ treeWidth: layoutData.treeWidth });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    /* ------------------------------ listeners ----------------------------- */
    homeBtn.addEventListener('click', () => {
      if (state.home) navigate(state.home);
    });
    refreshBtn.addEventListener('click', () => {
      // 刷新即清掉「已上传 / 已下载」等状态信息（需求：出现刷新就隐藏）。
      refreshCurrent();
    });
    pathInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const value = pathInput.value.trim();
        if (value) navigate(value);
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        pathInput.value = state.cwd;
        pathInput.blur();
      }
    });

    // Cmd / Ctrl + C：把选中的文件行导出为 CSV（输入框内的复制不拦截）。
    wrap.addEventListener('keydown', (event) => {
      if (!(event.metaKey || event.ctrlKey) || String(event.key).toLowerCase() !== 'c') return;
      const tag = (event.target && event.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!state.selection.size) return;
      event.preventDefault();
      copySelectionCsv();
    });

    listEl.addEventListener('dragover', (event) => {
      if (!state.connected) return;
      event.preventDefault();
      listEl.classList.add('drag-over');
    });
    listEl.addEventListener('dragleave', () => listEl.classList.remove('drag-over'));
    listEl.addEventListener('drop', (event) => {
      event.preventDefault();
      listEl.classList.remove('drag-over');
      if (!state.connected) return;
      const paths = collectLocalPaths(event.dataTransfer);
      if (paths.length) uploadLocalPaths(paths, state.cwd);
    });

    // Cmd / Ctrl + V：把剪贴板里的本地文件上传到当前目录（输入框 / 可编辑区域内不拦截）。
    wrap.addEventListener('paste', (event) => {
      const target = event.target || {};
      const tag = String(target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return;
      if (!state.connected) return;
      const paths = collectLocalPaths(event.clipboardData);
      if (!paths.length) return;
      event.preventDefault();
      uploadLocalPaths(paths, state.cwd);
    });

    /* 右键菜单：文件行右键 → 下载（不再有行内下载按钮）。 */
    let contextMenu = null;
    // 最近一次右键菜单的位置：二次确认菜单沿用它。
    let contextMenuX = 0;
    let contextMenuY = 0;
    function closeContextMenu() {
      if (!contextMenu) return;
      contextMenu.remove();
      contextMenu = null;
    }
    function openContextMenu(x, y, items) {
      closeContextMenu();
      contextMenuX = Number(x) || 0;
      contextMenuY = Number(y) || 0;
      const menu = el('div', { class: 'fm-menu' });
      for (const item of items) {
        if (item.header) {
          menu.appendChild(el('div', { class: 'fm-menu-title' }, item.label));
          continue;
        }
        const btn = el('button', { class: 'fm-menu-item', type: 'button' });
        const icon = el('span', { class: 'term-menu-icon' });
        if (item.icon && Icons[item.icon]) icon.innerHTML = Icons[item.icon](13);
        btn.appendChild(icon);
        btn.appendChild(el('span', { class: 'term-menu-label' }, item.label));
        if (item.disabled) {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
        } else {
          btn.addEventListener('click', () => {
            closeContextMenu();
            item.run();
          });
        }
        menu.appendChild(btn);
      }
      document.body.appendChild(menu);
      const rect = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - rect.width - 4))}px`;
      menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - rect.height - 4))}px`;
      contextMenu = menu;
    }

    /* 二次确认菜单（破坏性操作，如「删除」）：标题 + 确认 / 取消两项，
       位置沿用触发它的右键菜单位置。确认 / 取消各带一个图标
       （confirmIcon / cancelIcon，如删除 = trash、取消 = x）。 */
    function openConfirmMenu(options) {
      const opts = options || {};
      closeContextMenu();
      const menu = el('div', { class: 'fm-menu fm-confirm-menu' });
      menu.appendChild(el('div', { class: 'fm-menu-title' }, opts.message || ''));
      const ok = el('button', { class: 'fm-menu-item fm-menu-item-danger', type: 'button' });
      const okIcon = el('span', { class: 'term-menu-icon' });
      if (opts.confirmIcon && Icons[opts.confirmIcon]) okIcon.innerHTML = Icons[opts.confirmIcon](13);
      ok.appendChild(okIcon);
      ok.appendChild(el('span', { class: 'term-menu-label' }, opts.confirmLabel || ''));
      ok.addEventListener('click', () => {
        closeContextMenu();
        if (typeof opts.run === 'function') opts.run();
      });
      const cancel = el('button', { class: 'fm-menu-item', type: 'button' });
      const cancelIcon = el('span', { class: 'term-menu-icon' });
      if (opts.cancelIcon && Icons[opts.cancelIcon]) cancelIcon.innerHTML = Icons[opts.cancelIcon](13);
      cancel.appendChild(cancelIcon);
      cancel.appendChild(el('span', { class: 'term-menu-label' }, opts.cancelLabel || ''));
      cancel.addEventListener('click', () => closeContextMenu());
      menu.append(ok, cancel);
      document.body.appendChild(menu);
      const rect = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(4, Math.min(contextMenuX, window.innerWidth - rect.width - 4))}px`;
      menu.style.top = `${Math.max(4, Math.min(contextMenuY, window.innerHeight - rect.height - 4))}px`;
      contextMenu = menu;
    }
    const onDocDown = (event) => {
      if (contextMenu && !contextMenu.contains(event.target)) closeContextMenu();
      if (historyMenu && !historyMenu.contains(event.target)) closeHistoryMenu();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeContextMenu();
    };
    document.addEventListener('mousedown', onDocDown, true);
    window.addEventListener('keydown', onKeyDown, true);

    /* cd 历史下拉：点路径输入框时列出该 ssh 目标最近 cd 到的目录（用户名@主机 关联）。
       点条目 → 文件浏览器与终端（ssh）同时前往该目录。 */
    let historyMenu = null;
    function closeHistoryMenu() {
      if (historyMenu) {
        historyMenu.remove();
        historyMenu = null;
      }
    }
    /* 进入目录：文件面板导航过去 + 同步 shellCwd + 记录 cd 历史 + 在当前终端 cd（仅内嵌面板有 onCd）。
       cd 历史下拉与目录树右键「进入该目录」共用。 */
    async function enterDirectory(dir) {
      const ok = await navigate(dir);
      if (!ok) return;
      state.shellCwd = state.cwd;
      recordCd(dir);
      if (onCd) onCd(dir);
    }
    function openHistoryMenu() {
      if (!state.connected) return;
      window.ships.sftp.cdHistory.list(state.id).then((result) => {
        if (!result || !result.ok || !Array.isArray(result.entries) || !result.entries.length) return;
        if (document.activeElement !== pathInput) return;
        closeHistoryMenu();
        const menu = el('div', { class: 'fm-menu fm-history-menu' });
        menu.appendChild(el('div', { class: 'fm-menu-title' }, i18n.t('filesUi.cdHistory')));
        for (const dir of result.entries) {
          const item = el('button', { class: 'fm-menu-item', type: 'button' });
          item.textContent = dir;
          // 保持输入框焦点，避免 blur 抢在 click 之前关掉菜单。
          item.addEventListener('mousedown', (event) => event.preventDefault());
          item.addEventListener('click', () => {
            closeHistoryMenu();
            enterDirectory(dir);
          });
          menu.appendChild(item);
        }
        document.body.appendChild(menu);
        const rect = pathInput.getBoundingClientRect();
        menu.style.minWidth = `${Math.max(180, rect.width)}px`;
        menu.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 4))}px`;
        const below = rect.bottom + 4;
        menu.style.top =
          below + menu.offsetHeight > window.innerHeight - 4
            ? `${Math.max(4, rect.top - menu.offsetHeight - 4)}px`
            : `${below}px`;
        historyMenu = menu;
      });
    }
    pathInput.addEventListener('focus', openHistoryMenu);
    pathInput.addEventListener('input', closeHistoryMenu);

    const offProgress = window.ships.sftp.onProgress((payload) => {
      if (!payload || payload.id !== state.id) return;
      setProgress(payload);
    });

    /* ------------------------------- public ------------------------------- */
    function setTarget(target) {
      const next = String(target || '');
      if (next === state.target && state.connection && state.connection.target === next) return;
      state.target = next;
      state.connection = { target: next };
      resetConnection();
      if (state.active && state.target) connect();
    }

    /* 手动连接：payload = { target, username, host, port, auth, password, identityFile }。
       即使 target 相同也重新连接（连接按钮 / 下拉重新选择）。 */
    function connectWith(connection) {
      const next = typeof connection === 'string' ? { target: connection } : Object.assign({}, connection || {});
      state.target = String(next.target || '');
      state.connection = next;
      resetConnection();
      if (state.active) connect();
    }

    function activate() {
      state.active = true;
      if (state.target && !state.connected && !state.connecting) connect();
    }

    /* 进入指定远端目录：已连接则直接导航，否则记下、连上后再进入。 */
    function openPath(dir) {
      const value = String(dir || '');
      if (!value) return;
      if (state.connected) navigate(value);
      else state.pendingStart = value;
    }

    function destroy() {
      if (offSettings) offSettings();
      if (offProgress) offProgress();
      closeContextMenu();
      closeHistoryMenu();
      clearStatusTimer();
      document.removeEventListener('mousedown', onDocDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      resetConnection();
      root.innerHTML = '';
    }

    if (state.active && state.target) connect();

    function setLayout(patch) {
      Object.assign(layoutData, patch || {});
      // 列宽统一成占比（布局文件里可能是旧版 px 记录）。
      normalizeColRatios(layoutData);
      if (
        patch &&
        (Object.prototype.hasOwnProperty.call(patch, 'sortKey') ||
          Object.prototype.hasOwnProperty.call(patch, 'sortDir'))
      ) {
        state.sortKey = layoutData.sortKey || '';
        state.sortDir = layoutData.sortDir === 'desc' ? 'desc' : 'asc';
        updateSortIndicators();
        renderList();
      }
      applyLayout();
    }

    /* 语言切换时更新静态文案（列头 / 路径占位 / 按钮提示），动态列表内容保持原样。 */
    let managerLocale = null;
    function applyLocale() {
      const setText = (selector, value) => {
        const node = listHead.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('.fm-head-name .fm-head-label', i18n.t('filesUi.name'));
      setText('.fm-head-size .fm-head-label', i18n.t('filesUi.size'));
      setText('.fm-head-perm .fm-head-label', i18n.t('filesUi.perm'));
      setText('.fm-head-time .fm-head-time-label', i18n.t('filesUi.time'));
      pathInput.placeholder = i18n.t('filesUi.pathPlaceholder');
      refreshBtn.setAttribute('data-tip', i18n.t('filesUi.refresh'));
      homeBtn.setAttribute('data-tip', i18n.t('filesUi.home'));
      uploadBtn.setAttribute('data-tip', i18n.t('filesUi.upload'));
      if (popBtn) popBtn.setAttribute('data-tip', i18n.t('filesUi.popOut'));
      if (closeBtn) closeBtn.setAttribute('data-tip', i18n.t('filesUi.close'));
    }

    const offSettings = window.ships.onSettingsChanged
      ? window.ships.onSettingsChanged((next) => {
          const locale = (next && next.locale) || 'zh';
          if (locale === managerLocale) return;
          managerLocale = locale;
          i18n.setLocale(locale);
          applyLocale();
        })
      : null;

    return {
      element: wrap,
      setTarget,
      connectWith,
      activate,
      setLayout,
      followCd,
      openPath,
      uploadToCurrent,
      applyLocale,
      destroy,
      isConnected: () => state.connected,
      // 当前远端目录 / 当前连接目标（供「文件传输」右键菜单定位）。
      getCwd: () => state.cwd,
      getTarget: () => state.target,
    };
  }

  window.ShipsFileManager = { create, DEFAULT_LAYOUT, _joinPath: joinPath };
})();
