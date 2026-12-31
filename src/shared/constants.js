'use strict';

const pkg = require('../../package.json');
const {
  defaultCommonKeys,
  defaultGameKeymaps,
  defaultGameHotkeys,
} = require('./game-constants');

const APP_NAME = 'Vessel';
const appConfig = pkg.vessel || pkg.ships || {};

const IPC = {
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  SETTINGS_CHANGED: 'settings:changed',
  SETTINGS_OPEN_SECTION: 'settings:open-section',
  SETTINGS_EDIT_SSH: 'settings:edit-ssh',

  APP_INFO: 'app:info',
  APP_LIST_FONTS: 'app:list-fonts',
  OPEN_DATA_FOLDER: 'app:open-data-folder',
  OPEN_LOG: 'app:open-log',
  OPEN_CONSOLE: 'app:open-console',
  CLEAR_DATA: 'app:clear-data',
  CLI_STATUS: 'cli:status',
  CLI_INSTALL: 'cli:install',
  OPEN_EXTERNAL: 'app:open-external',
  OPEN_PATH: 'app:open-path',
  UPDATER_CHECK: 'app:check-updates',
  UPDATER_CHECK_STATE: 'app:check-updates-state',
  UPDATER_CHECKING: 'app:update-checking',

  // 更新窗口：状态查询 / 取消 / 立即重启安装 / 提示框选择（invoke）与进度 / 下载完成 / 倒计时 / 提示（主→渲染）。
  UPDATE_STATE: 'update:state',
  UPDATE_CANCEL: 'update:cancel',
  UPDATE_INSTALL: 'update:install',
  UPDATE_CHOICE: 'update:choice',
  UPDATE_OPEN_RELEASE: 'update:open-release',
  UPDATE_PROGRESS: 'update:progress',
  UPDATE_DOWNLOADED: 'update:downloaded',
  UPDATE_COUNTDOWN: 'update:countdown',
  UPDATE_PROMPT: 'update:prompt',

  WINDOW_HIDE: 'window:hide',
  WINDOW_SHOW_MAIN: 'window:show-main',
  WINDOW_OPEN_SETTINGS: 'window:open-settings',
  WINDOW_CLOSE_SETTINGS: 'window:close-settings',
  WINDOW_LIST_OPEN: 'window:list-open',
  WINDOW_ACTIVATE: 'window:activate',
  WINDOW_DESTROY: 'window:destroy-window',
  FONT_PICKER_OPEN: 'font-picker:open',
  FONT_PICKER_CLOSE: 'font-picker:close',
  WINDOW_CONTROL: 'window:control',
  LOG_WRITE: 'log:write',
  LOG_EVENT: 'log:event',
  COPY_IMAGE: 'app:copy-image',
  SAVE_IMAGE: 'app:save-image',
  THEME_CHANGED: 'theme:changed',

  // 托盘：渲染层上报工具清单（托盘右键菜单按此列出各工具），主进程回传「加载某个工具」。
  TRAY_TOOLS_SET: 'tray:tools-set',
  TRAY_SHOW_TOOL: 'tray:show-tool',

  GEO_LOOKUP: 'geo:lookup',
  DNS_LOOKUP: 'dns:lookup',
  WHOIS_LOOKUP: 'whois:lookup',
  LOCAL_ADDRESS: 'app:local-address',
  DEVTOOLS_OPEN: 'devtools:open',

  CLIPBOARD_LIST: 'clipboard:list',
  CLIPBOARD_COPY: 'clipboard:copy',
  CLIPBOARD_CLEAR: 'clipboard:clear',
  CLIPBOARD_CHANGED: 'clipboard:changed',

  HASH_TEXT: 'hash:text',
  HASH_FILE: 'hash:file',
  HASH_ALGORITHMS: 'hash:algorithms',

  NUTRIENT_GET: 'nutrient:get',
  NUTRIENT_SAVE_PRODUCT: 'nutrient:save-product',
  NUTRIENT_DELETE_PRODUCT: 'nutrient:delete-product',
  NUTRIENT_SAVE_TDEE: 'nutrient:save-tdee',
  DIALOG_OPEN_FILE: 'dialog:open-file',

  // 2FA（TOTP）动态验证码：列账号 / 解析并添加 / 删除 / 取当前验证码。
  TOTP_LIST: 'totp:list',
  TOTP_ADD: 'totp:add',
  TOTP_REMOVE: 'totp:remove',
  TOTP_CODES: 'totp:codes',

  TERMINAL_OPEN: 'terminal:open',
  TERMINAL_DUPLICATE: 'terminal:duplicate',
  TERMINAL_START: 'terminal:start',
  TERMINAL_INPUT: 'terminal:input',
  TERMINAL_RESIZE: 'terminal:resize',
  TERMINAL_INTERRUPT: 'terminal:interrupt',
  TERMINAL_KILL: 'terminal:kill',
  TERMINAL_EXPORT: 'terminal:export',
  TERMINAL_SAVE_BUFFER: 'terminal:save-buffer',
  TERMINAL_OPEN_ITERM: 'terminal:open-iterm',
  TERMINAL_SET_TOP: 'terminal:set-top',
  SHORTCUT_SET: 'shortcut:set',
  TERMINAL_DESTROY: 'terminal:destroy',
  TERMINAL_RESET: 'terminal:reset',
  TERMINAL_SNAP_SIZE: 'terminal:snap-size',
  TERMINAL_ENSURE_SIZE: 'terminal:ensure-size',
  // 双击标题栏放大 / 还原 + 自定义标题栏拖动（无边框窗口不再用 -webkit-app-region: drag）。
  TERMINAL_TOGGLE_ZOOM: 'terminal:toggle-zoom',
  TERMINAL_ZOOM_STATE: 'terminal:zoom-state',
  TERMINAL_DRAG_START: 'terminal:drag-start',
  TERMINAL_DRAG_STOP: 'terminal:drag-stop',
  TERMINAL_RECALIBRATE: 'terminal:recalibrate',
  TERMINAL_DRAG_ACTIVE: 'terminal:drag-active',
  TERMINAL_ZOOM: 'terminal:zoom',
  TERMINAL_FOCUS_INPUT: 'terminal:focus-input',
  TERMINAL_DATA: 'terminal:data',
  TERMINAL_EXIT: 'terminal:exit',
  TERMINAL_SESSION: 'terminal:session',
  TERMINAL_COPY_TEXT: 'terminal:copy-text',
  TERMINAL_PASTE_TEXT: 'terminal:paste-text',
  TERMINAL_BALL: 'terminal:ball',
  TERMINAL_BALL_DRAG: 'terminal:ball-drag',
  TERMINAL_BALL_RESTORE: 'terminal:ball-restore',
  TERMINAL_BALL_PIN: 'terminal:ball-pin',
  TERMINAL_BALL_SUPPRESS: 'terminal:ball-suppress',
  TERMINAL_FULLSCREEN: 'terminal:fullscreen',
  TERMINAL_SET_ACTIVE_SESSION: 'terminal:set-active-session',

  SFTP_CONNECT: 'sftp:connect',
  SFTP_LIST: 'sftp:list',
  SFTP_DOWNLOAD: 'sftp:download',
  SFTP_OPEN: 'sftp:open',
  SFTP_OPEN_VSCODE: 'sftp:open-vscode',
  SFTP_OPEN_WIRESHARK: 'sftp:open-wireshark',
  SFTP_UPLOAD: 'sftp:upload',
  SFTP_REMOVE: 'sftp:remove',
  SFTP_CLOSE: 'sftp:close',
  SFTP_TRANSFER_COMMAND: 'sftp:transfer-command',
  SFTP_PROGRESS: 'sftp:progress',
  SFTP_COPY_PATH: 'sftp:copy-path',
  SFTP_COPY_TEXT: 'sftp:copy-text',
  SFTP_COPY_REFERENCE: 'sftp:copy-reference',

  CD_HISTORY_LIST: 'cd-history:list',
  CD_HISTORY_ADD: 'cd-history:add',

  FILES_LAYOUT_GET: 'files-layout:get',
  FILES_LAYOUT_SET: 'files-layout:set',

  FILE_WINDOW_OPEN: 'file-window:open',
  FILE_WINDOW_INFO: 'file-window:info',
  FILE_WINDOW_CLOSE: 'file-window:close',
  FILE_WINDOW_SET_TOP: 'file-window:set-top',
  FILE_WINDOW_SNAP_SIZE: 'file-window:snap-size',
  FILE_WINDOW_ZOOM: 'file-window:zoom',
  FILE_WINDOW_TARGET: 'file-window:target',

  // 内置文本编辑器窗口（由文件管理器打开，可多开，随文件管理器销毁而关闭）。
  FILE_EDITOR_OPEN: 'file-editor:open',
  FILE_EDITOR_NEW_LOCAL: 'file-editor:new-local',
  // 无 payload / 无 path = 拉起系统打开面板；{ path } = 直接打开指定本地文件（拖放用）。
  FILE_EDITOR_OPEN_LOCAL: 'file-editor:open-local',
  FILE_EDITOR_INFO: 'file-editor:info',
  FILE_EDITOR_READ: 'file-editor:read',
  FILE_EDITOR_READ_BYTES: 'file-editor:read-bytes',
  FILE_EDITOR_SAVE: 'file-editor:save',
  FILE_EDITOR_SAVE_AS: 'file-editor:save-as',
  FILE_EDITOR_OPEN_VSCODE: 'file-editor:open-vscode',
  FILE_EDITOR_OPEN_ORIGINAL_VSCODE: 'file-editor:open-original-vscode',
  FILE_EDITOR_DOWNLOAD: 'file-editor:download',
  FILE_EDITOR_CLOSE_ALL: 'file-editor:close-all',
  FILE_EDITOR_SET_DIRTY: 'file-editor:set-dirty',
  FILE_EDITOR_SETTINGS_GET: 'file-editor:settings-get',
  FILE_EDITOR_SETTINGS_SET: 'file-editor:settings-set',
  FILE_EDITOR_SETTINGS_RESET: 'file-editor:settings-reset',
  FILE_EDITOR_SETTINGS_CHANGED: 'file-editor:settings-changed',
  FILE_EDITOR_BACKUP: 'file-editor:backup',
  FILE_EDITOR_BACKUPS: 'file-editor:backups',
  FILE_EDITOR_BACKUP_READ: 'file-editor:backup-read',
  FILE_EDITOR_BACKUP_CLEAR: 'file-editor:backup-clear',
  FILE_EDITOR_RENDER_IMAGE: 'file-editor:render-image',
  FILE_EDITOR_SAVE_IMAGE: 'file-editor:save-image',
  FILE_EDITOR_COPY_TEXT: 'file-editor:copy-text',
  FILE_EDITOR_PASTE_TEXT: 'file-editor:paste-text',
  FILE_EDITOR_PROGRESS: 'file-editor:progress',
  FILE_EDITOR_ZOOM: 'file-editor:zoom',

  // 文件传输窗口（穿梭框）：独立窗口 + 传输任务（远端 → 远端）。
  TRANSFER_WINDOW_OPEN: 'transfer-window:open',
  TRANSFER_WINDOW_INFO: 'transfer-window:info',
  TRANSFER_WINDOW_CLOSE: 'transfer-window:close',
  TRANSFER_WINDOW_LOCATE: 'transfer-window:locate',
  TRANSFER_RUN: 'transfer:run',
  TRANSFER_PROGRESS: 'transfer:progress',

  GAME_SCAN: 'games:scan',
  GAME_OPEN: 'games:open',
  GAME_WINDOW_INFO: 'games:window-info',
  GAME_LOAD: 'games:load',
  GAME_LOAD_READY: 'games:load-ready',
  GAME_PREPARE_CLOSE: 'games:prepare-close',
  GAME_SAVE_SRAM: 'games:save-sram',
  GAME_LOAD_SRAM: 'games:load-sram',
  GAME_SAVE_STATE: 'games:save-state',
  GAME_LOAD_STATE: 'games:load-state',
  GAME_TOUCH: 'games:touch',
  GAME_CLOSE_NOW: 'games:close-now',
  GAME_SELECT_WORKDIR: 'games:select-workdir',
  GAME_SET_WORKDIR: 'games:set-workdir',
  GAME_OPEN_WORKDIR: 'games:open-workdir',
  GAME_SELECT_BIOS: 'games:select-bios',
  GAME_SET_BIOS: 'games:set-bios',
  GAME_OPEN_PROFILE: 'games:open-profile',
  GAME_KEYMAP_SET: 'games:keymap-set',
  GAME_HOTKEY_SET: 'games:hotkey-set',
  GAME_SET_CONTROLS_HIDDEN: 'games:set-controls-hidden',
  GAME_SET_VOLUME: 'games:set-volume',
  GAME_FIT_WINDOW: 'games:fit-window',
  GAME_FULLSCREEN: 'games:fullscreen',
  GAME_WORKDIR_CHANGED: 'games:workdir-changed',

  DIALOG_OPEN_DIR: 'dialog:open-dir',
  DIALOG_OPEN_FILES: 'dialog:open-files',

  SSH_LIST: 'ssh:list',
  SSH_EDIT: 'ssh:edit',
  SSH_CONNECT: 'ssh:connect',
  SSH_QUICK_CONNECT: 'ssh:quick-connect',
  SSH_OPEN_IN_TERMINAL: 'ssh:open-in-terminal',
  SSH_OPEN_ITERM: 'ssh:open-iterm',
  SSH_DETECT: 'ssh:detect',
  SSH_DETECT_HOST: 'ssh:detect-host',
  SSH_GET_DETECTED: 'ssh:get-detected',
  SSH_DETECTED: 'ssh:detected',
  SSH_CONFIG_READ: 'ssh-config:read',
  SSH_CONFIG_UPSERT: 'ssh-config:upsert',
  SSH_CONFIG_REMOVE: 'ssh-config:remove',
  SSH_CONFIG_RENAME_GROUP: 'ssh-config:rename-group',
  SSH_CONFIG_EXPORT: 'ssh-config:export',
  SSH_PASSWORD_SAVE: 'ssh-password:save',
  SSH_PASSWORD_REMOVE: 'ssh-password:remove',
  SSH_PASSWORD_GET: 'ssh-password:get',

  BACKUP_EXPORT: 'backup:export',
  BACKUP_IMPORT: 'backup:import',
  // 主 → 渲染：SSH 主机 / 分组增删改后广播，让各处 SSH 下拉实时刷新。
  SSH_CONFIG_CHANGED: 'ssh-config:changed',
};

const SETTINGS_WINDOW = Object.assign(
  {
    width: 800,
    height: 600,
  },
  appConfig.settingsWindow || {}
);

// 主窗口：固定 800×550 的标准窗口（不可缩放），仅位置可拖动。
const MAIN_WINDOW = Object.assign(
  {
    width: 800,
    height: 550,
    cornerRadius: 10,
  },
  appConfig.mainWindow || {}
);

// Floating terminal window (normal window level, not always-on-top).
const TERMINAL_WINDOW = Object.assign(
  {
    width: 1024,
    height: 768,
    minWidth: 260,
    minHeight: 150,
    alwaysOnTop: false,
    scrollback: 10000,
    // 终端窗口背景透明度：0 = 不透明，100 = 完全透明。
    opacity: 10,
    // 终端窗口失焦（失去焦点）时的背景透明度：0 = 不透明，100 = 完全透明。
    blurOpacity: 80,
    ballSize: 90,
    ballEnabled: true,
    ballDelayMs: 50,
    ballIcon: 'ball-11.svg',
    ballDark: true,
    ballTransparent: true,
  },
  appConfig.terminalWindow || {}
);

// 文件传输窗口（穿梭框）：左右两栏各一个 SSH 连接，独立窗口。
const TRANSFER_WINDOW = Object.assign(
  {
    width: 640,
    height: 480,
    minWidth: 640,
    minHeight: 480,
    maxWidth: 1024,
    maxHeight: 768,
  },
  appConfig.transferWindow || {}
);

// Detached file-manager window (floats like the terminal window).
const FILE_WINDOW = Object.assign(
  {
    width: 900,
    height: 600,
    minWidth: 480,
    minHeight: 320,
    alwaysOnTop: false,
  },
  appConfig.fileWindow || {}
);

// 内置文本编辑器窗口：panel 模式（默认 900×600，可拖动 / 缩放，可多开不复用）。
const FILE_EDITOR_WINDOW = Object.assign(
  {
    width: 900,
    height: 600,
    minWidth: 360,
    minHeight: 240,
  },
  appConfig.fileEditorWindow || {}
);

// 内置编辑器体积策略（与渲染层 constants.js 的同名常量保持一致）：
// - 可打开的最大文件：超过 128 MiB 默认改用 VS Code 打开；
// - 默认只读预览前 2 MiB，可按需加载 10 / 15 MiB 预览；
// - 完整加载上限 30 MiB：超过时“完整加载”改为在 VS Code 中打开。
const FILE_EDITOR_OPEN_MAX_BYTES = 128 * 1024 * 1024;
const FILE_EDITOR_FULL_LOAD_MAX_BYTES = 30 * 1024 * 1024;
const FILE_EDITOR_PREVIEW_BYTES = 2 * 1024 * 1024;
const FILE_EDITOR_PREVIEW_10M_BYTES = 10 * 1024 * 1024;
const FILE_EDITOR_PREVIEW_15M_BYTES = 15 * 1024 * 1024;

// 独立游戏窗口：panel 模式（置顶、可浮在全屏应用之上、不跨桌面），单窗口复用。
const GAME_WINDOW = Object.assign(
  {
    width: 480,
    height: 320,
    minWidth: 480,
    minHeight: 320,
    maxWidth: 1440,
    maxHeight: 900,
  },
  appConfig.gameWindow || {}
);

// 更新窗口按内容分三种尺寸（都不可缩放、置顶居中）：
//   - 有更新日志（下载 / 提示均适用）：最大，给日志留足滚动空间；
//   - 有进度条（下载中、无日志）：中等；
//   - 纯提示（无进度、无日志）：紧凑。
const UPDATE_WINDOW = Object.assign(
  {
    width: 640,
    height: 480,
  },
  appConfig.updateWindow || {}
);
const UPDATE_WINDOW_PROGRESS = { width: 480, height: 200 };
const UPDATE_WINDOW_PROMPT = { width: 400, height: 168 };
// 兼容旧引用：带更新日志沿用最大尺寸。
const UPDATE_WINDOW_PROMPT_LOG = UPDATE_WINDOW;

// 更新下载完成后自动重启安装的倒计时（秒）。
const UPDATE_COUNTDOWN_SECONDS = 60;

// 更新日志（CHANGELOG.md）抓取超时（ms）：超时即放弃，用 Release 说明兜底，避免拖慢更新提示。
const UPDATE_CHANGELOG_TIMEOUT_MS = 8000;

// 同一个全局快捷键同时绑定主窗口（双击）与终端（单击）时，用于区分单 / 双击的等待时间。
// 已不再共用快捷键（仅保留常量以兼容旧引用）。
const SHORTCUT_DOUBLE_TAP_MS = 260;

// SSH「快速连接」写入 ~/.ssh/config 的分组名（该分组始终排在分组列表最前面）。
const SSH_QUICK_CONNECT_GROUP = '快速连接';

// 点击托盘图标的默认行为：'menu' = 弹出右键菜单（默认），'window' = 显示主界面。
const TRAY_CLICK_ACTIONS = {
  MENU: 'menu',
  WINDOW: 'window',
};

// 托盘右键菜单**不展示**的工具（游戏 / 营养成分 / 剪贴板）：这些工具仍留在主界面 TAB 里，
// 只是不在托盘菜单里重复出现。
const TRAY_HIDDEN_TOOL_IDS = ['games', 'nutrient', 'clipboard'];

// 拖动窗口时，窗口中心与屏幕（工作区）**垂直中线**（x 方向）对齐的「磁性吸附」（px，滞回）：
// 进入吸附的阈值 / 脱离吸附的释放阈值。用于终端窗口与主窗口；
// 只比较 x，不要求上下也居中。
const CENTER_SNAP = {
  xThreshold: 10,
  xRelease: 26,
};

// 缩成悬浮球前二次确认「当前 Space 是否已切换」的等待时间（ms）。
// 切换 Space 后 `defaults export com.apple.spaces` 可能短暂仍返回旧值，只读一次会把
// 「刚切走」误判成「没切」；多等一会儿再读一次可避免误缩球。
const SPACE_CONFIRM_DELAY_MS = 150;

// 程序化聚焦（快捷键 / 窗口管理「激活」/ 从悬浮球展开）后，跳过「重设桌面」的时长（ms）。
// 这类聚焦可能发生在「窗口所在桌面 ≠ 当前桌面」（在 B 桌面按快捷键去开 A 桌面的终端）：
// 此时再 `setVisibleOnAllWorkspaces(true→false)` 会按 macOS 语义把窗口重新分配到当前活动桌面，
// 悬浮球会跟着跑到那个桌面。聚焦事件在这个窗口内忽略一次重设即可，超时兜底清除标记。
const FOCUS_PIN_SKIP_MS = 800;

// 注入 ssh 命令时追加给本地 shell 的退出标记：ssh 进程结束后由 printf 输出，
// 渲染层收到后清空当前 SSH 目标并断开内嵌文件面板（不依赖后台 ps 轮询）。
const SSH_EXIT_MARKER = '\u001b]777;VesselSshExit\u0007';
// 同上标记追加到 ssh 命令后的 shell 片段（真实 ESC / BEL 由 printf 解释）。
// 渲染层会把 shell 回显的这段文字从显示内容中移除，只保留 ssh 命令本身。
const SSH_EXIT_MARKER_COMMAND = "; printf '\\033]777;VesselSshExit\\007'";

// 日志保留天数（按天写文件，惰性删除更早的日志）。
const LOG_RETENTION_DAYS = Number.isFinite(appConfig.logRetentionDays) ? appConfig.logRetentionDays : 7;

/* 事件日志（vessel-events.log）的事件类型：**只记录用户及其关联操作**的事件，
   与主日志（vessel-YYYY-MM-DD.log，技术细节）分离。
   命名规则：`<对象>.<动作>`（对象 = app / window / terminal / ssh / sftp / file /
   transfer / settings / tool / game）。 */
const EVENT_KINDS = {
  // 应用
  APP_START: 'app.start',
  APP_QUIT: 'app.quit',
  APP_RESTART: 'app.restart',
  APP_UPDATE: 'app.update',
  // 窗口（主界面 / 设置 / 终端 / 文件 / 编辑器 / 游戏 / 更新）：用 fields.window 区分
  WINDOW_OPEN: 'window.open',
  WINDOW_CLOSE: 'window.close',
  // 终端
  TERMINAL_DUPLICATE: 'terminal.duplicate',
  TERMINAL_SESSION_START: 'terminal.session.start',
  TERMINAL_SESSION_END: 'terminal.session.end',
  // 连接
  SSH_CONNECT: 'ssh.connect',
  SSH_DISCONNECT: 'ssh.disconnect',
  SFTP_CONNECT: 'sftp.connect',
  SFTP_DISCONNECT: 'sftp.disconnect',
  // 文件（新增 / 删除 / 修改 / 上传 / 下载 / 打开 / 复制）
  FILE_CREATE: 'file.create',
  FILE_DELETE: 'file.delete',
  FILE_MODIFY: 'file.modify',
  FILE_UPLOAD: 'file.upload',
  FILE_DOWNLOAD: 'file.download',
  FILE_OPEN: 'file.open',
  FILE_COPY: 'file.copy',
  // 文件传输（远端 → 远端）
  TRANSFER_START: 'transfer.start',
  TRANSFER_DONE: 'transfer.done',
  // 设置 / 工具 / 游戏
  SETTINGS_CHANGE: 'settings.change',
  TOOL_CALL: 'tool.call',
  GAME_LAUNCH: 'game.launch',
};

// 文件面板：每个 ssh 目标（用户名@主机）记录最近 cd 到的目录数（去重、越新越靠前）。
const CD_HISTORY_MAX = Number.isFinite(appConfig.cdHistoryMax) ? appConfig.cdHistoryMax : 10;

// SSH「上次使用」：记录最近连接过的主机别名（去重、越新越靠前），最多 SSH_RECENT_MAX 条。
// 终端头部的 SSH 下拉与右键菜单据此把「上次使用」分组排在最前。
const SSH_RECENT_MAX = Number.isFinite(appConfig.sshRecentMax) ? appConfig.sshRecentMax : 3;

// macOS only: NSVisualEffectMaterial used when the native frosted glass is on.
// 'hud' gives the strongly see-through, low-opacity look of the system HUD
// (Control Center style); 'content'/'under-window' are effectively opaque/gray.
const VIBRANCY = {
  type: 'hud',
  state: 'active',
};

const DEFAULT_SETTINGS = {
  locale: appConfig.defaultLocale || 'zh',
  theme: appConfig.defaultTheme || 'system',
  accent: appConfig.defaultAccent || '#2e6bfc',
  launchAtLogin: false,
  vibrancy: false,
  // Liquid Glass 表面透明度（0–100；越大越透明）。默认 80 = 现有观感。
  glassOpacity: 80,
  // 开发者模式：开启后设置页才显示「开发者」工具区，主界面版本号旁显示标记。
  developerMode: false,
  clipboardLimit: 3,
  clipboardPollMs: 1200,
  // terminal window / network test terminal
  terminalShell: (appConfig.terminalWindow && appConfig.terminalWindow.shell) || '',
  terminalFontSize: (appConfig.terminalWindow && appConfig.terminalWindow.fontSize) || 12,
  // 终端字体家族（空 = 使用系统等宽字体栈）。设置页通过 macOS 系统字体选择框选取。
  terminalFontFamily: (appConfig.terminalWindow && appConfig.terminalWindow.fontFamily) || '',
  terminalScrollback: (appConfig.terminalWindow && appConfig.terminalWindow.scrollback) || 10000,
  // 终端查找条记住的上一次关键词（关闭 / 重启后重新打开时仅回填文本，不自动搜索）。
  terminalSearchQuery: '',
  // 终端窗口背景透明度：0 = 不透明，100 = 完全透明（实时生效）。
  terminalOpacity: Number.isFinite(TERMINAL_WINDOW.opacity) ? TERMINAL_WINDOW.opacity : 10,
  // 终端窗口**失焦**时的背景透明度：0 = 不透明，100 = 完全透明。
  // 失去焦点时自动切到该值，重新获得焦点时回到上面的 terminalOpacity。
  terminalBlurOpacity: Number.isFinite(TERMINAL_WINDOW.blurOpacity) ? TERMINAL_WINDOW.blurOpacity : 80,
  terminalWindowWidth: TERMINAL_WINDOW.width,
  terminalWindowHeight: TERMINAL_WINDOW.height,
  // 终端窗口不置顶（历史字段保留以兼容旧设置文件；启动时会把遗留的 true 归一为 false）。
  terminalAlwaysOnTop: false,
  // 终端窗口关闭按钮的行为：'hide' 只隐藏窗口（会话保留），'destroy' 直接销毁（结束会话）
  terminalCloseAction: TERMINAL_WINDOW.closeAction === 'hide' ? 'hide' : 'destroy',
  // 全局快捷键（Electron accelerator，空字符串 = 不注册）：仅终端，单击立即生效。
  // mainWindowHotkey 保留为历史字段（不再注册），新安装默认空。
  mainWindowHotkey: '',
  terminalHotkey: TERMINAL_WINDOW.hotkey || 'CommandOrControl+Shift+Z',
  sshBuiltinTerminal: appConfig.sshBuiltinTerminal !== false,
  // 遵循 macOS 系统代理 / PAC：开启后终端、SSH / SFTP、更新请求按系统代理转发；
  // 默认关闭，保持直连。SSH / SFTP 仅支持 SOCKS5 代理。
  followSystemProxy: false,
  // 终端窗口失焦缩成「悬浮球」：是否开启 + 延迟（毫秒）+ 球尺寸（px，宽高强制 1:1）
  terminalBallEnabled: TERMINAL_WINDOW.ballEnabled !== false,
  terminalBallDelayMs: Number.isFinite(TERMINAL_WINDOW.ballDelayMs) ? TERMINAL_WINDOW.ballDelayMs : 50,
  terminalBallSize: Number.isFinite(TERMINAL_WINDOW.ballSize) ? TERMINAL_WINDOW.ballSize : 90,
  // 悬浮球图标（assets/icons/ball/ 下的文件名）
  terminalBallIcon: TERMINAL_WINDOW.ballIcon || 'ball-11.svg',
  // 悬浮球底色是否为暗色（浅色/暗色底）；默认开，不跟随全局主题。图标始终保留原色。
  terminalBallDark: TERMINAL_WINDOW.ballDark !== false,
  // 悬浮球透明背景：默认开；开启后无底色 / 边框，拖动时显示一层淡背景。
  terminalBallTransparent: TERMINAL_WINDOW.ballTransparent !== false,
  // 内置终端文件面板：下载保存目录（默认 ~/Downloads）
  sftpDownloadDir: appConfig.sftpDownloadDir || '~/Downloads',
  // 独立文件窗口置顶：默认关（不跟随主界面 / 终端窗口的置顶）。
  fileWindowAlwaysOnTop: FILE_WINDOW.alwaysOnTop === true,
  // 游戏工具：工作目录（空 = 默认）、四引擎按键映射、模拟器功能快捷键、音量 / 控制区显隐。
  gameWorkDir: '',
  // FDS（Famicom Disk System）BIOS（disksys.rom）路径；空 = 未配置，无默认值。
  gameFdsBios: '',
  gameCommonKeys: defaultCommonKeys(),
  gameKeymaps: defaultGameKeymaps(),
  gameHotkeys: defaultGameHotkeys(),
  gameVolume: 0.7,
  gameControlsHidden: false,
  // 日志：日志文件保留天数（macOS 下日志写到 ~/Library/Logs/Vessel，Console.app 的
  //「日志报告」会直接收录，无需再做统一日志同步）。
  logRetentionDays: LOG_RETENTION_DAYS,
  // 点击托盘图标的行为：'menu' 弹出右键菜单（默认）/ 'window' 显示主界面。
  trayClickAction: TRAY_CLICK_ACTIONS.MENU,
};

module.exports = {
  APP_NAME,
  VERSION: pkg.version,
  appConfig,
  IPC,
  MAIN_WINDOW,
  SETTINGS_WINDOW,
  TERMINAL_WINDOW,
  FILE_WINDOW,
  FILE_EDITOR_WINDOW,
  FILE_EDITOR_OPEN_MAX_BYTES,
  FILE_EDITOR_FULL_LOAD_MAX_BYTES,
  FILE_EDITOR_PREVIEW_BYTES,
  FILE_EDITOR_PREVIEW_10M_BYTES,
  FILE_EDITOR_PREVIEW_15M_BYTES,
  TRANSFER_WINDOW,
  GAME_WINDOW,
  UPDATE_WINDOW,
  UPDATE_WINDOW_PROGRESS,
  UPDATE_WINDOW_PROMPT,
  UPDATE_WINDOW_PROMPT_LOG,
  UPDATE_COUNTDOWN_SECONDS,
  UPDATE_CHANGELOG_TIMEOUT_MS,
  SHORTCUT_DOUBLE_TAP_MS,
  SSH_QUICK_CONNECT_GROUP,
  TRAY_CLICK_ACTIONS,
  TRAY_HIDDEN_TOOL_IDS,
  CENTER_SNAP,
  SPACE_CONFIRM_DELAY_MS,
  FOCUS_PIN_SKIP_MS,
  SSH_EXIT_MARKER,
  SSH_EXIT_MARKER_COMMAND,
  LOG_RETENTION_DAYS,
  EVENT_KINDS,
  CD_HISTORY_MAX,
  SSH_RECENT_MAX,
  VIBRANCY,
  DEFAULT_SETTINGS,
};
