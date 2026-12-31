'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');
const { IPC } = require('../shared/constants');
const { loadIcons, loadBallIcons } = require('./icons');
const gamesApi = require('./games-api');
const { get: getFlag } = require('./flags');

function on(channel, cb) {
  const listener = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api = {
  getInfo: () => ipcRenderer.invoke(IPC.APP_INFO),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (patch) => ipcRenderer.invoke(IPC.SETTINGS_SET, patch),
  onSettingsChanged: (cb) => on(IPC.SETTINGS_CHANGED, cb),
  onThemeChanged: (cb) => on(IPC.THEME_CHANGED, cb),
  hideWindow: () => ipcRenderer.send(IPC.WINDOW_HIDE),
  showMainWindow: () => ipcRenderer.invoke(IPC.WINDOW_SHOW_MAIN),
  windowControl: (action) => ipcRenderer.invoke(IPC.WINDOW_CONTROL, { action }),
  openSettings: (section) => ipcRenderer.send(IPC.WINDOW_OPEN_SETTINGS, section),
  openDataFolder: () => ipcRenderer.invoke(IPC.OPEN_DATA_FOLDER),
  openExternal: (url) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url),
  openPath: (target) => ipcRenderer.invoke(IPC.OPEN_PATH, target),
  log: (text) => ipcRenderer.send(IPC.LOG_WRITE, text),
  // 上报「用户事件」：写入事件日志 vessel-events.log（与主日志分离）。
  event: (kind, message, fields) =>
    ipcRenderer.send(IPC.LOG_EVENT, { kind, message, fields }),
  // 托盘：上报工具清单（托盘右键菜单据此列出各工具）/ 接收「加载某个工具」指令。
  setTrayTools: (list) => ipcRenderer.send(IPC.TRAY_TOOLS_SET, list),
  onShowTool: (cb) => on(IPC.TRAY_SHOW_TOOL, cb),
  copyImage: (dataUrl) => ipcRenderer.invoke(IPC.COPY_IMAGE, dataUrl),
  saveImage: (payload) => ipcRenderer.invoke(IPC.SAVE_IMAGE, payload),
  geoLookup: (ip) => ipcRenderer.invoke(IPC.GEO_LOOKUP, ip),
  dnsLookup: (host, type) => ipcRenderer.invoke(IPC.DNS_LOOKUP, { host, type }),
  whoisLookup: (ip) => ipcRenderer.invoke(IPC.WHOIS_LOOKUP, { ip }),
  localAddress: (kind) => ipcRenderer.invoke(IPC.LOCAL_ADDRESS, { kind }),
  clipboard: {
    list: () => ipcRenderer.invoke(IPC.CLIPBOARD_LIST),
    copy: (id) => ipcRenderer.invoke(IPC.CLIPBOARD_COPY, id),
    clear: () => ipcRenderer.invoke(IPC.CLIPBOARD_CLEAR),
    onChanged: (cb) => on(IPC.CLIPBOARD_CHANGED, cb),
  },
  hashText: (text) => ipcRenderer.invoke(IPC.HASH_TEXT, text),
  hashAlgorithms: () => ipcRenderer.invoke(IPC.HASH_ALGORITHMS),
  nutrient: {
    get: () => ipcRenderer.invoke(IPC.NUTRIENT_GET),
    saveProduct: (product) => ipcRenderer.invoke(IPC.NUTRIENT_SAVE_PRODUCT, product),
    deleteProduct: (name) => ipcRenderer.invoke(IPC.NUTRIENT_DELETE_PRODUCT, { name }),
    saveTdee: (tdee) => ipcRenderer.invoke(IPC.NUTRIENT_SAVE_TDEE, tdee),
  },
  hashFile: (file) => ipcRenderer.invoke(IPC.HASH_FILE, file),
  totp: {
    list: () => ipcRenderer.invoke(IPC.TOTP_LIST),
    add: (input) => ipcRenderer.invoke(IPC.TOTP_ADD, input),
    remove: (id) => ipcRenderer.invoke(IPC.TOTP_REMOVE, id),
    codes: () => ipcRenderer.invoke(IPC.TOTP_CODES),
  },
  openFile: () => ipcRenderer.invoke(IPC.DIALOG_OPEN_FILE),
  openDirectory: (options) => ipcRenderer.invoke(IPC.DIALOG_OPEN_DIR, options),
  openFiles: () => ipcRenderer.invoke(IPC.DIALOG_OPEN_FILES),
  // 拖拽上传用：取 File 对象的本地绝对路径（Electron 44 已移除 File.path）。
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch (err) {
      return '';
    }
  },
  openTerminal: (options) => ipcRenderer.invoke(IPC.TERMINAL_OPEN, options),
  terminal: {
    start: (cols, rows, shell) => ipcRenderer.invoke(IPC.TERMINAL_START, { cols, rows, shell }),
    input: (id, data) => ipcRenderer.invoke(IPC.TERMINAL_INPUT, { id, data }),
    resize: (id, cols, rows) => ipcRenderer.invoke(IPC.TERMINAL_RESIZE, { id, cols, rows }),
    interrupt: (id) => ipcRenderer.invoke(IPC.TERMINAL_INTERRUPT, { id }),
    kill: (id) => ipcRenderer.invoke(IPC.TERMINAL_KILL, { id }),
    destroy: () => ipcRenderer.invoke(IPC.TERMINAL_DESTROY),
    export: (payload) => ipcRenderer.invoke(IPC.TERMINAL_EXPORT, payload),
    saveBuffer: (text) => ipcRenderer.invoke(IPC.TERMINAL_SAVE_BUFFER, { text }),
    copyText: (text) => ipcRenderer.invoke(IPC.TERMINAL_COPY_TEXT, { text }),
    pasteText: () => ipcRenderer.invoke(IPC.TERMINAL_PASTE_TEXT),
    openIterm: () => ipcRenderer.invoke(IPC.TERMINAL_OPEN_ITERM),
    duplicate: (payload) => ipcRenderer.invoke(IPC.TERMINAL_DUPLICATE, payload),
    setAlwaysOnTop: (value) => ipcRenderer.invoke(IPC.TERMINAL_SET_TOP, { value }),
    snapSize: (payload) => ipcRenderer.invoke(IPC.TERMINAL_SNAP_SIZE, payload),
    ensureSize: (payload) => ipcRenderer.invoke(IPC.TERMINAL_ENSURE_SIZE, payload),
    toggleZoom: () => ipcRenderer.invoke(IPC.TERMINAL_TOGGLE_ZOOM),
    onZoomState: (cb) => on(IPC.TERMINAL_ZOOM_STATE, cb),
    dragStart: () => ipcRenderer.invoke(IPC.TERMINAL_DRAG_START),
    dragStop: () => ipcRenderer.invoke(IPC.TERMINAL_DRAG_STOP),
    onRecalibrate: (cb) => on(IPC.TERMINAL_RECALIBRATE, cb),
    onDragActive: (cb) => on(IPC.TERMINAL_DRAG_ACTIVE, cb),
    onZoom: (cb) => on(IPC.TERMINAL_ZOOM, cb),
    onFocusInput: (cb) => on(IPC.TERMINAL_FOCUS_INPUT, cb),
    onData: (cb) => on(IPC.TERMINAL_DATA, cb),
    onExit: (cb) => on(IPC.TERMINAL_EXIT, cb),
    onSession: (cb) => on(IPC.TERMINAL_SESSION, cb),
    onBall: (cb) => on(IPC.TERMINAL_BALL, cb),
    onFullscreen: (cb) => on(IPC.TERMINAL_FULLSCREEN, cb),
    ballDrag: (payload) => ipcRenderer.send(IPC.TERMINAL_BALL_DRAG, payload),
    restoreBall: () => ipcRenderer.invoke(IPC.TERMINAL_BALL_RESTORE),
    setBallPin: (value) => ipcRenderer.invoke(IPC.TERMINAL_BALL_PIN, { value }),
    setBallSuppress: (value) => ipcRenderer.invoke(IPC.TERMINAL_BALL_SUPPRESS, { value }),
    setActiveSession: (id) => ipcRenderer.invoke(IPC.TERMINAL_SET_ACTIVE_SESSION, { id }),
  },
  sftp: {
    // target: ssh 目标 token（兼容旧调用）或完整连接参数对象
    // { target, username, host, port, auth: 'password'|'key', password, identityFile }。
    connect: (target, extra) => {
      const payload = target && typeof target === 'object' ? target : { target };
      return ipcRenderer.invoke(IPC.SFTP_CONNECT, Object.assign({}, payload, extra || {}));
    },
    list: (id, path) => ipcRenderer.invoke(IPC.SFTP_LIST, { id, path }),
    download: (id, path) => ipcRenderer.invoke(IPC.SFTP_DOWNLOAD, { id, path }),
    open: (id, path) => ipcRenderer.invoke(IPC.SFTP_OPEN, { id, path }),
    openVSCode: (id, path) => ipcRenderer.invoke(IPC.SFTP_OPEN_VSCODE, { id, path }),
    openWireshark: (id, path) => ipcRenderer.invoke(IPC.SFTP_OPEN_WIRESHARK, { id, path }),
    upload: (id, localPath, remoteDir) => ipcRenderer.invoke(IPC.SFTP_UPLOAD, { id, localPath, remoteDir }),
    remove: (id, path) => ipcRenderer.invoke(IPC.SFTP_REMOVE, { id, path }),
    close: (id) => ipcRenderer.invoke(IPC.SFTP_CLOSE, { id }),
    transferCommand: (id, paths, recursive) => ipcRenderer.invoke(IPC.SFTP_TRANSFER_COMMAND, { id, paths, recursive }),
    copyPath: (paths) => ipcRenderer.invoke(IPC.SFTP_COPY_PATH, { paths }),
    copyReference: (id, paths) => ipcRenderer.invoke(IPC.SFTP_COPY_REFERENCE, { id, paths }),
    copyText: (text) => ipcRenderer.invoke(IPC.SFTP_COPY_TEXT, { text }),
    cdHistory: {
      list: (id) => ipcRenderer.invoke(IPC.CD_HISTORY_LIST, { id }),
      add: (id, path) => ipcRenderer.invoke(IPC.CD_HISTORY_ADD, { id, path }),
    },
    onProgress: (cb) => on(IPC.SFTP_PROGRESS, cb),
  },
  filesLayout: {
    get: (scope) => ipcRenderer.invoke(IPC.FILES_LAYOUT_GET, { scope }),
    set: (scope, patch) => ipcRenderer.invoke(IPC.FILES_LAYOUT_SET, { scope, patch }),
  },
  games: gamesApi,
  fileEditor: {
    open: (payload) => ipcRenderer.invoke(IPC.FILE_EDITOR_OPEN, payload),
    newLocal: () => ipcRenderer.invoke(IPC.FILE_EDITOR_NEW_LOCAL),
    info: () => ipcRenderer.invoke(IPC.FILE_EDITOR_INFO),
    read: (payload) => ipcRenderer.invoke(IPC.FILE_EDITOR_READ, payload),
    readBytes: () => ipcRenderer.invoke(IPC.FILE_EDITOR_READ_BYTES),
    save: (content) => ipcRenderer.invoke(IPC.FILE_EDITOR_SAVE, { content }),
    saveAs: (path, content) => ipcRenderer.invoke(IPC.FILE_EDITOR_SAVE_AS, { path, content }),
    openVSCode: (payload) => ipcRenderer.invoke(IPC.FILE_EDITOR_OPEN_VSCODE, payload),
    openOriginalInVSCode: () => ipcRenderer.invoke(IPC.FILE_EDITOR_OPEN_ORIGINAL_VSCODE),
    download: (payload) => ipcRenderer.invoke(IPC.FILE_EDITOR_DOWNLOAD, payload),
    closeAll: () => ipcRenderer.invoke(IPC.FILE_EDITOR_CLOSE_ALL),
    openLocal: () => ipcRenderer.invoke(IPC.FILE_EDITOR_OPEN_LOCAL),
    openPath: (filePath) => ipcRenderer.invoke(IPC.FILE_EDITOR_OPEN_LOCAL, { path: filePath }),
    setDirty: (dirty) => ipcRenderer.invoke(IPC.FILE_EDITOR_SET_DIRTY, { dirty }),
    getSettings: () => ipcRenderer.invoke(IPC.FILE_EDITOR_SETTINGS_GET),
    setSettings: (patch) => ipcRenderer.invoke(IPC.FILE_EDITOR_SETTINGS_SET, patch),
    resetSettings: () => ipcRenderer.invoke(IPC.FILE_EDITOR_SETTINGS_RESET),
    onSettingsChanged: (cb) => on(IPC.FILE_EDITOR_SETTINGS_CHANGED, cb),
    backup: (content) => ipcRenderer.invoke(IPC.FILE_EDITOR_BACKUP, { content }),
    backups: () => ipcRenderer.invoke(IPC.FILE_EDITOR_BACKUPS),
    readBackup: (id) => ipcRenderer.invoke(IPC.FILE_EDITOR_BACKUP_READ, { id }),
    clearBackups: () => ipcRenderer.invoke(IPC.FILE_EDITOR_BACKUP_CLEAR),
    renderImage: (html, options) => ipcRenderer.invoke(IPC.FILE_EDITOR_RENDER_IMAGE, { html, options }),
    saveImage: (dataUrl, name) => ipcRenderer.invoke(IPC.FILE_EDITOR_SAVE_IMAGE, { dataUrl, name }),
    copyText: (text) => ipcRenderer.invoke(IPC.FILE_EDITOR_COPY_TEXT, { text }),
    pasteText: () => ipcRenderer.invoke(IPC.FILE_EDITOR_PASTE_TEXT),
    // 远端文件读取进度（主进程 → 渲染层事件）：{ transferred, total }
    onProgress: (cb) => on(IPC.FILE_EDITOR_PROGRESS, cb),
    // 编辑器字号的 Cmd +/-/0 路由（主进程 → 渲染层事件）：'in' | 'out' | 'reset'
    onZoom: (cb) => on(IPC.FILE_EDITOR_ZOOM, cb),
  },
  transferWindow: {
    open: (payload) => ipcRenderer.invoke(IPC.TRANSFER_WINDOW_OPEN, payload || {}),
  },
  transfer: {
    // 传输任务（穿梭框）：独立文件传输窗口与终端内嵌面板共用。
    run: (payload) => ipcRenderer.invoke(IPC.TRANSFER_RUN, payload),
    onProgress: (cb) => on(IPC.TRANSFER_PROGRESS, cb),
  },
  fileWindow: {
    open: (target, path) => ipcRenderer.invoke(IPC.FILE_WINDOW_OPEN, { target, path }),
    info: () => ipcRenderer.invoke(IPC.FILE_WINDOW_INFO),
    close: () => ipcRenderer.invoke(IPC.FILE_WINDOW_CLOSE),
    setAlwaysOnTop: (value) => ipcRenderer.invoke(IPC.FILE_WINDOW_SET_TOP, { value }),
    snapSize: (height) => ipcRenderer.invoke(IPC.FILE_WINDOW_SNAP_SIZE, { height }),
    onTarget: (cb) => on(IPC.FILE_WINDOW_TARGET, cb),
    onZoom: (cb) => on(IPC.FILE_WINDOW_ZOOM, cb),
  },
  ssh: {
    list: () => ipcRenderer.invoke(IPC.SSH_LIST),
    edit: (alias) => ipcRenderer.invoke(IPC.SSH_EDIT, { alias }),
    connect: (payload) => ipcRenderer.invoke(IPC.SSH_CONNECT, payload),
    openInTerminal: (payload) => ipcRenderer.invoke(IPC.SSH_OPEN_IN_TERMINAL, payload),
    openIterm: (payload) => ipcRenderer.invoke(IPC.SSH_OPEN_ITERM, payload),
    quickConnect: (payload) => ipcRenderer.invoke(IPC.SSH_QUICK_CONNECT, payload),
    detect: (payload) => ipcRenderer.invoke(IPC.SSH_DETECT, payload),
    onDetected: (cb) => on(IPC.SSH_DETECTED, cb),
    onConfigChanged: (cb) => on(IPC.SSH_CONFIG_CHANGED, cb),
  },
};

contextBridge.exposeInMainWorld('ships', api);
contextBridge.exposeInMainWorld('shipsPlatform', process.platform);
contextBridge.exposeInMainWorld('shipsIcons', loadIcons());
contextBridge.exposeInMainWorld('shipsBallIcons', loadBallIcons());
contextBridge.exposeInMainWorld('shipsFlags', { get: (code, shape) => getFlag(code, shape) });
