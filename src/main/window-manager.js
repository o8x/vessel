'use strict';

const fs = require('fs');
const path = require('path');
const { BrowserWindow, screen, nativeTheme, app, dialog } = require('electron');
const {
  MAIN_WINDOW,
  SETTINGS_WINDOW,
  TERMINAL_WINDOW,
  FILE_WINDOW,
  FILE_EDITOR_WINDOW,
  TRANSFER_WINDOW,
  GAME_WINDOW,
  UPDATE_WINDOW,
  CENTER_SNAP,
  VIBRANCY,
  IPC,
  SPACE_CONFIRM_DELAY_MS,
  FOCUS_PIN_SKIP_MS,
  EVENT_KINDS,
} = require('../shared/constants');
const settings = require('./services/settings-service');
const {
  TERMINAL_WINDOW_FILE,
  FILE_WINDOW_FILE,
  GAME_WINDOW_FILE,
  MAIN_WINDOW_FILE,
  TRANSFER_WINDOW_FILE,
} = require('./utils/paths');
const { readJson, writeJson } = require('./utils/json-store');
const { clampNumber, displaySignature, displayBySignature, clampBounds } = require('./utils/window-geometry');
const logger = require('./utils/logger');
const eventLogger = require('./utils/event-logger');
const spaceService = require('./services/space-service');
const gameService = require('./services/game-service');
const editorBackup = require('./services/editor-backup-service');
const { GAME_CLOSE_TIMEOUT_MS, GAME_HEADER_HEIGHT } = require('../shared/game-constants');

const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const PRELOAD_DIR = path.join(__dirname, '..', 'preload');
// 悬浮球图标目录（新建终端时可随机挑一个，见 openTerminalWindow）。
const BALL_ICONS_DIR = path.join(__dirname, '..', '..', 'assets', 'icons', 'ball');
let ballIconNames = null;

function randomBallIconName(exclude) {
  if (!ballIconNames) {
    try {
      ballIconNames = fs
        .readdirSync(BALL_ICONS_DIR)
        .filter((file) => file.endsWith('.svg'))
        .sort();
    } catch (err) {
      ballIconNames = [];
    }
  }
  const pool = ballIconNames.filter((name) => name !== exclude);
  if (!pool.length) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}

// 终端窗口「悬浮球」尺寸（设置 → 终端，宽高强制 1:1，默认 90px，见 §3.9-12）。
const BALL_SIZE_DEFAULT = Number(TERMINAL_WINDOW.ballSize) || 90;
const BALL_SIZE_MIN = 10;
const BALL_SIZE_MAX = 2048;

function ballSize() {
  const value = Number(settings.get('terminalBallSize'));
  if (!Number.isFinite(value)) return BALL_SIZE_DEFAULT;
  return Math.max(BALL_SIZE_MIN, Math.min(BALL_SIZE_MAX, Math.round(value)));
}

let mainWindow = null;
let settingsWindow = null;
// 设置 → 终端 → 字体：非模态子窗口（挂在设置窗口上）。
let fontPickerWindow = null;
// 悬浮终端窗口可以有多个（每次点主面板终端按钮都新开一个，落在当前桌面）。
const terminalWindows = new Set();
let lastTerminalWindow = null;
let fileWindow = null;
let updateWindow = null;
let fileWindowTarget = '';
let fileWindowPath = '';
let fileWindowOwnerId = null;
// 文件传输窗口（穿梭框）：独立窗口，左右两栏各一个 SSH 连接。
let transferWindow = null;
let transferWindowOwnerId = null;
let transferWindowTarget = '';
let transferWindowPath = '';
let transferWindowRightTarget = '';
let transferWindowRightPath = '';
let transferWindowState = readJson(TRANSFER_WINDOW_FILE, null);
let transferWindowGeometryTimer = null;
// 内置编辑器窗口：可多开，记录归属的文件管理器窗口与服务端文件，随文件管理器销毁而关闭。
const fileEditorWindows = new Set();
// ownerId -> 该窗口销毁时关闭其所有编辑器的清理函数（每个 owner 只挂一个监听，避免多开时监听器堆积）。
const fileEditorOwnerCleanup = new Map();
let trayRef = null;
let terminalGeometryTimer = null;
let suppressTerminalSizeSave = false;
let fileWindowGeometryTimer = null;
let gameWindow = null;
let gameWindowGame = null;
let gameWindowState = readJson(GAME_WINDOW_FILE, null);
let gameWindowGeometryTimer = null;
let gameWindowCloseTimer = null;
let gameWindowClosePending = false;
let gameQuitFlushDone = false;

// 应用正在退出：此时「关闭即隐藏」不再生效，让窗口正常关闭。
// 否则终端窗口在 hide 模式下会用 preventDefault() 拦下 close，导致 app.quit() 被中止
//（表现：点托盘「退出」有时退不掉）。
let isQuitting = false;
app.on('before-quit', (event) => {
  isQuitting = true;
  // macOS：`closable: false` 的窗口会让 app.quit() 卡住（窗口永不被关闭）。
  // 退出时临时放开可关闭，保证更新窗口 / 托盘退出都能真正退掉。
  const win = updateWindow;
  if (win && !win.isDestroyed() && typeof win.setClosable === 'function') {
    win.setClosable(true);
  }
  if (gameWindow && !gameWindow.isDestroyed() && !gameQuitFlushDone) {
    event.preventDefault();
    gameWindow.webContents.send(IPC.GAME_PREPARE_CLOSE);
    setTimeout(() => {
      gameQuitFlushDone = true;
      app.quit();
    }, 1500);
  }
});

/* 每个终端窗口各自的拖动 / 对齐状态：will-resize 每帧触发，连续 350ms 没再收到即松手；
   拖动期间不改尺寸（避免打乱 macOS 拖拽跟踪），挂起的对齐请求松手后交渲染层重测。 */
const terminalSnapState = new WeakMap(); // win -> { resizingUntil, idleTimer, pending }

function snapStateFor(win) {
  let state = terminalSnapState.get(win);
  if (!state) {
    state = { resizingUntil: 0, idleTimer: null, pending: false };
    terminalSnapState.set(win, state);
  }
  return state;
}

function isTerminalWindow(win) {
  return Boolean(win) && terminalWindows.has(win) && !win.isDestroyed();
}

function isTerminalWebContents(id) {
  for (const win of terminalWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) return true;
  }
  return false;
}

function terminalWindowsList() {
  return Array.from(terminalWindows).filter((win) => !win.isDestroyed());
}

function getTerminalWindowForWebContents(id) {
  for (const win of terminalWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) return win;
  }
  return null;
}

/* 窗口底色：与 styles/constants.css 的 `--color-bg` 一致（浅 #ffffff / 深 #1c1c1e）。
   拖动 / 缩放期间页面来不及重绘时，OS 会先显示窗口底色 —— 不设就会露出系统默认白底
   （深色模式下尤其明显）。 */
function effectiveThemeIsDark() {
  const theme = settings.get('theme') || 'system';
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return nativeTheme.shouldUseDarkColors;
}

function themeBackgroundColor() {
  return effectiveThemeIsDark() ? '#1c1c1e' : '#ffffff';
}

function applyThemeBackgrounds() {
  const color = themeBackgroundColor();
  // 终端窗口是透明无边框（底色由渲染层 #term-shell 画），不设原生 backgroundColor。
  for (const win of [getSettingsWindow(), getFileWindow(), getUpdateWindow()]) {
    if (win && !win.isDestroyed()) win.setBackgroundColor(color);
  }
  // 主窗口：仅「无玻璃」时不透明，底色跟随主题（避免拖动露白）；玻璃开启时保持透明。
  if (glassMode() === 'off') {
    const mw = getMainWindow();
    if (mw && !mw.isDestroyed()) mw.setBackgroundColor(color);
  }
}

function applyTerminalSnap(win, size) {
  if (!isTerminalWindow(win) || win.isMaximized() || win.isFullScreen() || !size) return;
  if (isBallMode(win)) return; // 悬浮球动画期间不做整格对齐（否则会与缩放动画抢尺寸 → 抖动）
  const [width, height] = win.getContentSize();
  win.setContentSize(size.width || width, size.height || height);
}

/* 拖拽空闲（松手）后：无论期间有没有挂起的对齐请求，都请渲染层重新测量并对齐。
   渲染层借这个信号清除「拖动中」标记 —— 否则拖完若鼠标不再移动，永远收不到 mousemove，
   就再也不会对齐了（行数没变时尤其明显）。 */
function flushPendingTerminalSnap(win) {
  const state = snapStateFor(win);
  state.idleTimer = null;
  state.pending = false;
  if (isTerminalWindow(win)) win.webContents.send(IPC.TERMINAL_RECALIBRATE);
}

function markTerminalResizing(win) {
  if (isBallMode(win)) return; // 悬浮球动画期间的 setBounds 不算「拖动 / 调整尺寸」
  const state = snapStateFor(win);
  const first = Date.now() >= state.resizingUntil;
  state.resizingUntil = Date.now() + 160;
  if (state.idleTimer) clearTimeout(state.idleTimer);
  state.idleTimer = setTimeout(() => flushPendingTerminalSnap(win), 180);
  if (first && isTerminalWindow(win)) win.webContents.send(IPC.TERMINAL_DRAG_ACTIVE);
}

/* 渲染层按实测余量请求对齐尺寸（行 / 列都要刚好装下整格）：拖动中先挂起，
   松手后（或本来就空闲时）立即执行。 */
function requestTerminalSnap(win, payload) {
  if (!isTerminalWindow(win) || win.isMaximized() || win.isFullScreen()) return { ok: false };
  if (isBallMode(win)) return { ok: false }; // 悬浮球动画期间不整格对齐
  // 双击标题栏切到最小尺寸 / 还原期间保持目标几何精确，不被整格对齐改动；
  // 仅放行渲染层在进入 / 恢复临时态后显式请求的那一次行高适配（allowCustomZoom）。
  if (win.__customZoom && !(payload && payload.allowCustomZoom)) return { ok: false };
  const [currentWidth, currentHeight] = win.getContentSize();
  const minWidth = Math.round(win.getMinimumSize()[0]) || 0;
  const minHeight = Math.round(win.getMinimumSize()[1]) || 0;
  const wantedWidth = Math.round(Number(payload && payload.width)) || currentWidth;
  const wantedHeight = Math.round(Number(payload && payload.height)) || currentHeight;
  // 安全上限：正常对齐最多只差一格（≤ 约 20px），偏差过大说明状态不对，宁可不做。
  const SNAP_LIMIT_PX = 60;
  const size = {};
  if (wantedWidth !== currentWidth && wantedWidth >= minWidth && Math.abs(wantedWidth - currentWidth) <= SNAP_LIMIT_PX) {
    size.width = wantedWidth;
  }
  if (wantedHeight !== currentHeight && wantedHeight >= minHeight && Math.abs(wantedHeight - currentHeight) <= SNAP_LIMIT_PX) {
    size.height = wantedHeight;
  }
  if (!Object.keys(size).length) return { ok: false, width: currentWidth, height: currentHeight };
  const state = snapStateFor(win);
  if (Date.now() < state.resizingUntil) {
    state.pending = true;
    return { ok: true, deferred: true, size };
  }
  applyTerminalSnap(win, size);
  return { ok: true, size };
}

/* 打开内嵌文件面板时把终端窗口「只放大不缩小」到至少给定的内容尺寸（受屏幕工作区限制）。
   用于保证文件管理有足够空间；不写回设置里的窗口大小（suppress），但窗口的新尺寸会照常记入几何记忆。 */
function ensureTerminalContentSize(win, wanted) {
  if (!isTerminalWindow(win) || win.isMaximized() || win.isFullScreen()) return { ok: false };
  const width = Math.round(Number(wanted && wanted.width)) || 0;
  const height = Math.round(Number(wanted && wanted.height)) || 0;
  const [currentWidth, currentHeight] = win.getContentSize();
  const targetWidth = Math.max(currentWidth, width);
  const targetHeight = Math.max(currentHeight, height);
  if (targetWidth === currentWidth && targetHeight === currentHeight) {
    return { ok: true, width: currentWidth, height: currentHeight };
  }
  let area = { width: targetWidth, height: targetHeight };
  try {
    area = screen.getDisplayMatching(win.getBounds()).workAreaSize;
  } catch (err) {
    /* ignore */
  }
  const nextWidth = Math.min(targetWidth, area.width);
  const nextHeight = Math.min(targetHeight, area.height);
  suppressTerminalSizeSave = true;
  win.setContentSize(nextWidth, nextHeight);
  setTimeout(() => {
    suppressTerminalSizeSave = false;
  }, 500);
  return { ok: true, width: nextWidth, height: nextHeight };
}

/* The terminal window size is a user setting (设置 → 终端 → 窗口大小); the value is
   also written back when the window is resized by hand, so the next open matches. */
function terminalWindowSize() {
  return {
    width: clampNumber(settings.get('terminalWindowWidth'), TERMINAL_WINDOW.minWidth, 10000, TERMINAL_WINDOW.width),
    height: clampNumber(settings.get('terminalWindowHeight'), TERMINAL_WINDOW.minHeight, 10000, TERMINAL_WINDOW.height),
  };
}

/* 终端窗口几何记忆（单槽，terminal-window.json）：最近一次的屏幕 + 位置 + 尺寸。
   下次打开时那块屏幕还在（id / 分辨率 / 缩放一致）就沿用，否则用设置里的默认尺寸
   在该屏幕上居中显示。 */
let terminalState = readJson(TERMINAL_WINDOW_FILE, null);

/* 没有记忆（或记忆的屏幕已不在）时取鼠标所在屏幕：拉起终端的托盘 / 面板就在那上面。 */
function anchorDisplay() {
  try {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  } catch (err) {
    return screen.getPrimaryDisplay();
  }
}

function terminalBoundsForOpen() {
  const size = terminalWindowSize();
  const saved = terminalState && terminalState.bounds ? terminalState : null;
  const min = { width: TERMINAL_WINDOW.minWidth, height: TERMINAL_WINDOW.minHeight };
  // 同一块屏幕还在 -> 沿用记忆；换屏 / 拔屏 / 无数据 -> 默认尺寸在当前屏幕居中。
  const matched = saved ? displayBySignature(screen.getAllDisplays(), saved.display) : null;
  if (matched) return clampBounds(saved.bounds, matched, size, min);
  return clampBounds(null, anchorDisplay(), size, min);
}

function applyTerminalWindowSize() {
  const size = terminalWindowSize();
  rememberTerminalSize(size);
  suppressTerminalSizeSave = true;
  for (const win of terminalWindowsList()) {
    if (win.isMaximized() || win.isFullScreen()) continue;
    const [width, height] = win.getSize();
    if (width === size.width && height === size.height) continue;
    win.setSize(size.width, size.height);
  }
  setTimeout(() => {
    suppressTerminalSizeSave = false;
  }, 500);
}

/* 改设置里的窗口大小后，记忆里的尺寸也要跟上，否则下次在同一块屏幕上打开会沿用旧尺寸。 */
function rememberTerminalSize(size) {
  if (!terminalState || !terminalState.bounds) return;
  if (terminalState.bounds.width === size.width && terminalState.bounds.height === size.height) return;
  terminalState = Object.assign({}, terminalState, {
    bounds: Object.assign({}, terminalState.bounds, { width: size.width, height: size.height }),
  });
  writeJson(TERMINAL_WINDOW_FILE, terminalState);
}

function saveTerminalWindowSize(win) {
  if (!isTerminalWindow(win) || suppressTerminalSizeSave || win.__customZoom || win.isMaximized() || win.isFullScreen()) return;
  const [width, height] = win.getSize();
  if (settings.get('terminalWindowWidth') === width && settings.get('terminalWindowHeight') === height) return;
  settings.set({ terminalWindowWidth: width, terminalWindowHeight: height });
}

/* 自定义「双击标题栏缩到最小尺寸」临时态下用户拖动过窗口时，把拖到的位置同步到
   快照（__customZoomPrev）里：之后恢复 / 下次打开都沿用这个位置，尺寸仍是原来的
   常规尺寸（最小尺寸只是临时显示，不落盘）。没拖动过则保持原快照，确保双击还原精确。 */
function syncCustomZoomPosition(win) {
  if (!win || !win.__customZoom || !win.__customZoomPrev || !win.__customZoomUserDragged) return;
  const bounds = win.getBounds();
  const prev = win.__customZoomPrev;
  if (bounds.x === prev.x && bounds.y === prev.y) return;
  win.__customZoomPrev = Object.assign({}, prev, { x: bounds.x, y: bounds.y });
}

/* 临时态只落盘位置（连同原来的常规尺寸与当前屏幕），不把最小尺寸写进几何记忆。
   程序切换产生的 move / resize 事件不会标记 __customZoomUserDragged，因此不会把
   「以右上角为锚缩小」后的 x 误当成新的常规位置。 */
function saveCustomZoomPosition(win) {
  if (!win.__customZoomPrev) return;
  const next = {
    display: displaySignature(screen.getDisplayMatching(win.getBounds())),
    bounds: {
      x: win.__customZoomPrev.x,
      y: win.__customZoomPrev.y,
      width: win.__customZoomPrev.width,
      height: win.__customZoomPrev.height,
    },
  };
  if (!next.display) return;
  if (JSON.stringify(next) === JSON.stringify(terminalState)) return;
  terminalState = next;
  writeJson(TERMINAL_WINDOW_FILE, terminalState);
}

/* 把窗口此刻的真实几何（位置 + 尺寸 + 所在屏幕）落盘；顺带把尺寸写回设置（既有行为）。
   落盘时读窗口当前值，而不是早先捕获的快照 —— 否则「刚拖动完又改了窗口大小」会被
   旧快照覆盖。 */
function saveTerminalGeometry(win) {
  if (!isTerminalWindow(win) || win.isMaximized() || win.isFullScreen()) return;
  // 悬浮球模式下的尺寸 / 位置不入记忆（否则会把球的大小记进 terminal-window.json）。
  if (win.__ballActive) return;
  // 全屏切换动画期间的临时几何也不入记忆。
  if (win.__fullScreenSwitching) return;
  // 双击标题栏缩到最小尺寸期间：最小尺寸与 12px 字号都不落盘（恢复后仍是用户原来的
  // 尺寸），但用户拖动过的位置要记住，否则恢复 / 重开后位置会丢。
  if (win.__customZoom) {
    syncCustomZoomPosition(win);
    saveCustomZoomPosition(win);
    return;
  }
  // 设置写回自带 suppress 保护（避免程序化 setSize 触发回写循环），
  // 几何记忆不受影响：位置 / 尺寸总是记窗口此刻的真实值（多窗口共用一份记忆，最后动的那扇为准）。
  saveTerminalWindowSize(win);
  const bounds = win.getBounds();
  const next = {
    display: displaySignature(screen.getDisplayMatching(bounds)),
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
  };
  if (!next.display) return;
  if (JSON.stringify(next) === JSON.stringify(terminalState)) return;
  terminalState = next;
  writeJson(TERMINAL_WINDOW_FILE, terminalState);
}

/* 双击标题栏：在「窗口最小尺寸（minWidth × minHeight）」与「当前的大小 / 位置」之间切换。
   首次双击保存当前几何（可能是用户手动改过的尺寸）再缩到最小尺寸；
   再次双击恢复保存的几何。缩到最小尺寸期间不写入最小尺寸到几何记忆 / 设置（只记用户拖动后的位置），
   恢复后才保存完整几何。 */
function toggleTerminalZoom(win) {
  if (!isTerminalWindow(win) || win.isDestroyed() || win.isFullScreen()) return { ok: false };
  if (isBallMode(win)) return { ok: false };
  // 取窗口实际生效的最小尺寸（由 TERMINAL_WINDOW.minWidth/minHeight 设定），读不到时回退到配置值。
  const [rawMinWidth, rawMinHeight] = win.getMinimumSize();
  const min = {
    width: Math.round(rawMinWidth) || TERMINAL_WINDOW.minWidth,
    height: Math.round(rawMinHeight) || TERMINAL_WINDOW.minHeight,
  };
  let display;
  try {
    display = screen.getDisplayMatching(win.getBounds());
  } catch (err) {
    display = screen.getPrimaryDisplay();
  }
  if (win.__customZoom) {
    // 最小化态下拖动过窗口：先把拖到的位置同步进快照，恢复时就在拖到的位置展开。
    syncCustomZoomPosition(win);
    const prev = win.__customZoomPrev;
    win.__customZoom = false;
    win.__customZoomPrev = null;
    win.__customZoomUserDragged = false;
    if (prev) {
      markZoomAnimating(win);
      win.setBounds(clampBounds(prev, display, terminalWindowSize(), min), true);
    }
    return { ok: true, zoomed: false };
  }
  const prev = win.getBounds();
  // 以当前窗口的右上角为基准缩到最小尺寸：右边 / 上边保持不动，不把窗口移到屏幕中心；
  // 仅在超出屏幕工作区时夹回，保证仍可见。
  const area = (display && display.workArea) || { x: 0, y: 0, width: prev.width, height: prev.height };
  const width = Math.min(min.width, area.width);
  const height = Math.min(min.height, area.height);
  // 当前窗口已经是最小尺寸（两个方向都不大于目标）时不做任何操作。
  if (prev.width <= width && prev.height <= height) {
    return { ok: true, zoomed: false, skipped: true };
  }
  win.__customZoomPrev = Object.assign({}, prev);
  win.__customZoom = true;
  win.__customZoomUserDragged = false;
  const x = Math.max(area.x, Math.min(prev.x + prev.width - width, area.x + area.width - width));
  const y = Math.max(area.y, Math.min(prev.y, area.y + area.height - height));
  markZoomAnimating(win);
  win.setBounds({ x, y, width, height }, true);
  return { ok: true, zoomed: true };
}

/* 绿灯：与其它程序一致的原生全屏切换（进入 / 退出 macOS 全屏）。 */
function toggleTerminalFullscreen(win) {
  if (!isTerminalWindow(win) || win.isDestroyed()) return { ok: false };
  if (isBallMode(win)) return { ok: false };
  // 切换动画期间临时几何不写入记忆；事件到达或兜底计时器结束后恢复。
  if (win.__fullScreenSwitchTimer) clearTimeout(win.__fullScreenSwitchTimer);
  win.__fullScreenSwitching = true;
  win.__fullScreenSwitchTimer = setTimeout(() => {
    win.__fullScreenSwitchTimer = null;
    win.__fullScreenSwitching = false;
  }, 1500);
  const next = !win.isFullScreen();
  win.setFullScreen(next);
  return { ok: true, fullscreen: next };
}

/* 双击切换最小尺寸 / 还原的动画期间忽略用户缩放判定（原生 setBounds 动画也会触发 resize 事件）。 */
function markZoomAnimating(win) {
  if (win.__zoomAnimTimer) clearTimeout(win.__zoomAnimTimer);
  win.__zoomAnimating = true;
  win.__zoomAnimTimer = setTimeout(() => {
    win.__zoomAnimTimer = null;
    win.__zoomAnimating = false;
  }, 500);
}

/* 自定义标题栏拖动（无边框窗口不再使用 -webkit-app-region: drag，否则收不到双击事件）：
   渲染层 pointerdown 时开始，主进程按屏幕光标位移实时 setPosition；pointerup 时结束。 */
function startTerminalDrag(win) {
  if (!isTerminalWindow(win) || win.isDestroyed() || win.isFullScreen()) return { ok: false };
  // 最小化临时态下用户开始拖动：之后的位置变化要更新快照与几何记忆。
  if (win.__customZoom) win.__customZoomUserDragged = true;
  stopTerminalDrag(win);
  // 安全兜底：窗口失焦 / 被隐藏时立刻停止，避免渲染层漏发 drag-stop 后窗口一直跟随光标。
  const stopOnBlur = () => stopTerminalDrag(win);
  win.once('blur', stopOnBlur);
  win.once('hide', stopOnBlur);
  win.__dragStopOnBlur = stopOnBlur;
  const startCursor = screen.getCursorScreenPoint();
  const [startX, startY] = win.getPosition();
  let lastX = startX;
  let lastY = startY;
  win.__dragTimer = setInterval(() => {
    if (win.isDestroyed() || !win.isVisible()) {
      stopTerminalDrag(win);
      return;
    }
    const point = screen.getCursorScreenPoint();
    const nextX = startX + (point.x - startCursor.x);
    const nextY = startY + (point.y - startCursor.y);
    if (nextX === lastX && nextY === lastY) return;
    lastX = nextX;
    lastY = nextY;
    win.setPosition(nextX, nextY);
  }, 16);
  return { ok: true };
}

function stopTerminalDrag(win) {
  if (win && win.__dragStopOnBlur) {
    win.removeListener('blur', win.__dragStopOnBlur);
    win.removeListener('hide', win.__dragStopOnBlur);
    win.__dragStopOnBlur = null;
  }
  if (!win || !win.__dragTimer) return { ok: true };
  clearInterval(win.__dragTimer);
  win.__dragTimer = null;
  // 松手立刻刷新一次位置记忆（最小化临时态下只记位置、不记最小尺寸）。
  if (isTerminalWindow(win)) {
    syncCustomZoomPosition(win);
    saveTerminalGeometry(win);
  }
  return { ok: true };
}

/* 拖动 / 缩放：停顿 400ms 落盘；窗口关闭时立刻落盘（见 openTerminalWindow 的 close）。 */
function scheduleTerminalGeometrySave(win) {
  if (terminalGeometryTimer) clearTimeout(terminalGeometryTimer);
  terminalGeometryTimer = setTimeout(() => {
    terminalGeometryTimer = null;
    saveTerminalGeometry(win);
  }, 400);
}

/* 忘掉记住的屏幕 / 位置 / 尺寸（设置 → 终端 → 重置）：删掉数据文件并清空内存里的记忆，
   下次打开就按设置里的默认尺寸居中。已打开的终端窗口保持原样，之后的移动 / 关闭会重新记录。 */
function forgetTerminalGeometry() {
  terminalState = null;
  if (terminalGeometryTimer) {
    clearTimeout(terminalGeometryTimer);
    terminalGeometryTimer = null;
  }
  try {
    fs.rmSync(TERMINAL_WINDOW_FILE, { force: true });
  } catch (err) {
    logger.warn('remove terminal-window.json failed:', err.message);
  }
  logger.file('[terminal] window geometry memory cleared');
}

/* 关闭按钮行为：'hide' 只隐藏窗口（会话与 shell 都留着，快捷键再按即回），
   'destroy' 直接销毁（结束会话）。见 设置 → 终端 → 关闭按钮行为。 */
function terminalCloseAction() {
  return settings.get('terminalCloseAction') === 'hide' ? 'hide' : 'destroy';
}

/* 是否同时存在多扇终端窗口（>1）。多窗口时：关闭一律销毁、快捷键失效。 */
function hasMultipleTerminals() {
  return terminalWindowsList().length > 1;
}

/* 单扇时是否走「隐藏」：设置 = hide 且只有这一扇终端窗口。多窗口一律销毁。 */
function shouldHideOnClose() {
  return terminalCloseAction() === 'hide' && !hasMultipleTerminals();
}

/* 关闭按钮 / Cmd-W：单扇按「关闭按钮行为」收缩成悬浮球或销毁；多扇一律销毁。 */
function closeTerminalWindow(target) {
  const win = isTerminalWindow(target) ? target : getTerminalWindow();
  if (!win) return null;
  clearBallTimer(win);
  if (shouldHideOnClose()) {
    // 「隐藏」行为 = 收缩到悬浮球（球关闭时才真正隐藏窗口）。
    shrinkTerminalToBall(win);
    return win;
  }
  destroyTerminalWindow(win);
  return null;
}

/* 强制销毁（会话结束 exit / iTerm 交接 / 关闭行为=destroy）：先落盘几何再 destroy，
   destroy 不触发 close 事件，因此不会被「隐藏」行为拦下。 */
function destroyTerminalWindow(target) {
  const win = isTerminalWindow(target) ? target : getTerminalWindow();
  if (!win) return;
  // 即将销毁：不要因失焦（如 iTerm 交接、会话结束）触发缩球。
  win.__suppressBall = true;
  clearBallTimer(win);
  if (win.__ballSettleTimer) {
    clearTimeout(win.__ballSettleTimer);
    win.__ballSettleTimer = null;
  }
  if (win.__boundsTimer) {
    clearTimeout(win.__boundsTimer);
    win.__boundsTimer = null;
  }
  if (win.__focusPinTimer) {
    clearTimeout(win.__focusPinTimer);
    win.__focusPinTimer = null;
  }
  win.__skipFocusPin = false;
  saveTerminalGeometry(win);
  logTerminalSpace(win, 'close');
  win.destroy();
}

/* 程序化聚焦（快捷键 / 窗口管理「激活」/ 从悬浮球展开）：**这一次不重设桌面**。
   这类聚焦可能发生在「窗口所在桌面 ≠ 当前桌面」（例如在 B 桌面按快捷键去开留在 A 桌面的终端）：
   focus 事件里若再执行 `setVisibleOnAllWorkspaces(true)` → `(false)`，macOS 会把窗口重新分配到
   当前活动桌面，窗口 / 悬浮球就跟着跑到那个桌面。这里跳过这一次重设，让窗口留在原桌面，
   由系统决定是否切到该桌面（LSUIElement 应用激活时通常会切过去）。
   超时兜底清除标记，避免影响之后用户点击窗口时的正常固定。 */
function focusTerminalKeepingSpace(win) {
  if (!win || win.isDestroyed()) return;
  win.__skipFocusPin = true;
  if (win.__focusPinTimer) clearTimeout(win.__focusPinTimer);
  win.__focusPinTimer = setTimeout(() => {
    win.__focusPinTimer = null;
    win.__skipFocusPin = false;
  }, FOCUS_PIN_SKIP_MS);
  win.focus();
}

/* 把终端显式「拉回前台」（快捷键 / 窗口管理 · 激活）。**窗口永不跨桌面移动**：
   拉回时窗口仍留在它原本所在的桌面（必要时由系统切到那个桌面），因此不能像旧实现那样
   把「当前桌面」重新记进 `__spaceId`——那会让后续失焦检测误判，展开回来的球也会跑到该桌面。
   记录值继续代表「窗口真正所在的桌面」；只有记录缺失时（首次读取失败）才补读一次。 */
function bringTerminalToFront(win) {
  if (!isTerminalWindow(win) || win.isDestroyed()) return;
  if (typeof win.isMinimized === 'function' && win.isMinimized()) win.restore();
  win.show();
  focusTerminalKeepingSpace(win);
  if (typeof win.moveTop === 'function') win.moveTop();
  if (!win.__spaceId) {
    // 没有记录（创建时读取失败）时补读一次；此时窗口多半就在当前桌面。
    setTimeout(() => {
      if (isTerminalWindow(win) && !win.isDestroyed() && !win.__spaceId) rememberTerminalSpace(win);
    }, 200);
  }
}

/* 全局快捷键（Steam 式开关）：
   - 同时存在多扇终端窗口 → 失效（不响应）。
   - 只有一扇 → 「悬浮球 ↔ 终端」互相切换：球态放大回窗口；窗口态收缩成球；都不在前台则拉回。
   - 悬浮球关闭时回退为「关闭按钮行为」（隐藏 / 销毁）。
   - 一扇都没有 → 新开一扇（窗口永不跨桌面移动）。 */
function toggleTerminalWindow() {
  const wins = terminalWindowsList();
  if (wins.length > 1) return null;
  const win = wins[0] || null;
  if (!win) return openTerminalWindow();
  // 悬浮球：按快捷键 = 放大回原窗口。
  if (win.__ballActive) {
    exitBallMode(win, true);
    return win;
  }
  if (win.isVisible() && win.isFocused()) {
    // 窗口态：收缩成悬浮球（悬浮球关闭时回退为隐藏 / 销毁）。
    if (terminalBallEnabled()) {
      maybeEnterBall(win);
      return win;
    }
    if (terminalCloseAction() === 'hide') {
      win.hide();
      return win;
    }
    destroyTerminalWindow(win);
    return null;
  }
  bringTerminalToFront(win);
  return win;
}

/* --------------------------- 终端窗口「悬浮球」 ---------------------------
   失去焦点（延迟一段时间、期间焦点回来就取消）后把窗口缩小成 ballSize()
   的圆形无标题栏窗口（CSS 画圆形），点击 / 快捷键再放大回原样。
   - 窗口以 frame:false + transparent:true 创建，圆形由 CSS 固定尺寸呈现（不随窗口变形为椭圆）。
   - 球缩到**窗口右上角**；若用户没拖动过球，放大时**原样恢复**原窗口 bounds（多次缩放位置不变）。
   - 缩小 / 放大用 JS 逐帧插值动画（时长可控、ease-in-out，比系统 animate 更慢更顺）。
   - 期间不改动几何记忆（terminal-window.json）。
   - 拖动由渲染层指针事件触发，主进程按光标位置移动窗口（这样「点击 vs 拖动」可区分）。 */
let ballDragTimer = null;
// 球的缩放动画时长（渲染层 CSS transform 过渡，可控且流畅）。
const BALL_ANIM_MS = 420;

function terminalBallEnabled() {
  return settings.get('terminalBallEnabled') !== false;
}
function terminalBallDelayMs() {
  const value = Number(settings.get('terminalBallDelayMs'));
  return Number.isFinite(value) && value >= 0 ? value : 50;
}

function isBallMode(win) {
  return Boolean(win && !win.isDestroyed() && win.__ballActive);
}

/* 记录窗口此刻所在的 Space（打开 / 从球放大回来时）。读取失败保留旧值，并把 Promise 挂在窗口上，
   供缩球前的检测等待「打开时的那次读取」完成。 */
function rememberTerminalSpace(win) {
  if (!isTerminalWindow(win)) return Promise.resolve('');
  const token = (win.__spaceToken || 0) + 1;
  win.__spaceToken = token;
  const promise = spaceService.currentSpaces().then((signature) => {
    if (!signature || !isTerminalWindow(win) || win.__spaceToken !== token) return '';
    win.__spaceId = signature;
    return signature;
  }).catch(() => '');
  win.__spacePromise = promise;
  return promise;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* 当前 Space 是否已从记录值切走。**宁可保守，不确定就不缩球**：
   - 没有记录 / 读取失败 → 返回 { unknown: true }（调用方保持窗口原样）；
   - 第一次读到与记录一致后，延迟 SPACE_CONFIRM_DELAY_MS 再读一次做确认——Space 刚切换时
     `com.apple.spaces` 可能还返回旧值，只读一次会把「切走了」误判成「没切」；
   - 两次读到相同才返回 null（允许缩球）。 */
async function detectSpaceChange(win) {
  let from = win.__spaceId || '';
  if (!from && win.__spacePromise) {
    try {
      from = (await win.__spacePromise) || '';
    } catch (err) {
      from = '';
    }
  }
  if (!from) return { from: '', to: '', unknown: true };

  const first = await spaceService.currentSpaces();
  if (!first) return { from, to: '', unknown: true };
  logger.debug(`[space] shrink check (${win.id}) from=${from} first=${first}`);
  if (first !== from) return { from, to: first };

  await delay(SPACE_CONFIRM_DELAY_MS);
  if (!isTerminalWindow(win) || win.isDestroyed()) return { from, to: '', unknown: true };
  const second = await spaceService.currentSpaces();
  if (!second) return { from, to: '', unknown: true };
  logger.debug(`[space] shrink check (${win.id}) from=${from} first=${first} second=${second}`);
  if (second !== from) return { from, to: second };
  return null;
}

function logSpaceChange(win, change) {
  if (change.unknown) {
    logger.file(
      `[terminal] keep window: space unknown (${win.id}) from=${change.from || 'unknown'}`
    );
    return;
  }
  logger.file(
    `[terminal] keep window: space changed (${win.id}) from=${change.from || 'unknown'} to=${change.to || 'unknown'}`
  );
}

/* 把窗口此刻所在桌面写进日志：终端窗口打开 / 关闭 / 缩成悬浮球 / 从悬浮球展开时各记一次。 */
function logTerminalSpace(win, action) {
  if (!win) return;
  const id = win.id;
  spaceService.currentSpaces().then(
    (signature) => {
      logger.file(`[terminal] ${action} (${id}) space=${signature || 'unknown'}`);
    },
    () => {
      logger.file(`[terminal] ${action} (${id}) space=unknown`);
    }
  );
}

/* 准备缩球：若用户已切到别的 Space（切桌面也会让终端失焦），不缩球、保持终端窗口原样。 */
async function maybeEnterBall(win) {
  if (!isTerminalWindow(win) || win.isDestroyed()) return false;
  const change = await detectSpaceChange(win);
  if (change) {
    logSpaceChange(win, change);
    return false;
  }
  if (!isTerminalWindow(win) || win.isDestroyed()) return false;
  enterBallMode(win);
  return true;
}

/* 把终端窗口「收起来」：悬浮球开启时收缩成悬浮球，否则真正隐藏窗口。
   所有「隐藏终端」的路径（关闭按钮 / 快捷键 / Cmd-W）都走这里，统一成收缩到悬浮球。
   返回 Promise<boolean>：true = 已收成球 / 隐藏，false = 因切换了 Space（或窗口已失效）保持原样。 */
async function shrinkTerminalToBall(win) {
  if (!isTerminalWindow(win) || win.isDestroyed()) return false;
  if (terminalBallEnabled()) return maybeEnterBall(win);
  const change = await detectSpaceChange(win);
  if (change) {
    logSpaceChange(win, change);
    return false;
  }
  if (!isTerminalWindow(win) || win.isDestroyed()) return false;
  win.hide();
  logTerminalSpace(win, 'hide');
  return true;
}

function clearBallTimer(win) {
  if (win && win.__ballTimer) {
    clearTimeout(win.__ballTimer);
    win.__ballTimer = null;
  }
}
function clearBallSettleTimer(win) {
  if (win && win.__ballSettleTimer) {
    clearTimeout(win.__ballSettleTimer);
    win.__ballSettleTimer = null;
  }
}
function clearBoundsTimer(win) {
  if (win && win.__boundsTimer) {
    clearTimeout(win.__boundsTimer);
    win.__boundsTimer = null;
  }
}

function clampToWorkArea(bounds) {
  const area = screen.getDisplayMatching(bounds).workArea;
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.width - bounds.width);
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - bounds.height);
  return { x: Math.round(x), y: Math.round(y), width: bounds.width, height: bounds.height };
}

/* 球 = 窗口**右上角**的 size×size 方块。缩放动画由**渲染层 CSS transform**完成（`transform-origin: top right`），
   窗口尺寸只在动画首 / 尾各改一次，因此右上角严格不变、不会左右弹跳（原生窗口动画做不到精确锚点）。 */
function ballBoundsFor(orig, size) {
  return clampToWorkArea({ x: orig.x + orig.width - size, y: orig.y, width: size, height: size });
}

function enterBallMode(win) {
  if (!isTerminalWindow(win) || win.__ballActive || win.__exitingBall || win.isDestroyed()) return;
  const size = ballSize();
  win.__ballActive = true;
  win.__ballOrig = win.getBounds();
  win.__ballMoved = false;
  win.__ballBounds = ballBoundsFor(win.__ballOrig, size);
  // 注意：**不要**在这里调用 setVisibleOnAllWorkspaces / setAlwaysOnTop —— 变球是在「用户已切到
  // 别的桌面」之后（blur 延迟）触发的，此刻再动这些会把窗口重新分配到「当前活动桌面」，
  // 于是球会跟着切换桌面。桌面归属已在窗口获得焦点时用「true→false」固定，这里保持不动；
  // 窗口尺寸也只在动画尾（settle）改一次，减少中途对窗口的改动。
  // 窗口保持原尺寸，渲染层用 CSS 把终端从 1 缩到球大小（transform，GPU、不跳）。
  const scaleX = size / win.__ballOrig.width;
  const scaleY = size / win.__ballOrig.height;
  win.webContents.send(IPC.TERMINAL_BALL, { active: true, size, phase: 'enter', duration: BALL_ANIM_MS, scaleX, scaleY });
  // 提前切到球（终端缩到接近球大小时就隐藏，避免尾段那一下卡顿）。
  clearBallSettleTimer(win);
  win.__ballSettleTimer = setTimeout(() => {
    win.__ballSettleTimer = null;
    if (win.isDestroyed() || !win.__ballActive) return;
    win.setMinimumSize(size, size);
    win.setBounds(win.__ballBounds, false);
    if (typeof win.setResizable === 'function') win.setResizable(false);
    win.webContents.send(IPC.TERMINAL_BALL, { active: true, size, phase: 'settle' });
  }, Math.round(BALL_ANIM_MS * 0.6));
  logger.file(`[terminal] entered ball mode (${win.id}) size=${size}`);
  logTerminalSpace(win, 'ball');
}

function exitBallMode(win, focus) {
  if (!isTerminalWindow(win) || !win.__ballActive || win.__exitingBall || win.isDestroyed()) return;
  win.__exitingBall = true;
  clearBallSettleTimer(win);
  const orig = win.__ballOrig || win.getBounds();
  const size = ballSize();
  // 没拖动过球 → 原样恢复；拖动过 → 以球的位置为右上角展开回原尺寸（夹回工作区）。
  const current = win.getBounds();
  const restore = win.__ballMoved
    ? clampToWorkArea({ x: current.x + size - orig.width, y: current.y, width: orig.width, height: orig.height })
    : orig;
  // 窗口一次性还原到原尺寸（此刻只显示球，右上角不变，看不到跳变），渲染层再用 CSS 把终端从球大小放大。
  win.setBounds(restore, false);
  const scaleX = size / restore.width;
  const scaleY = size / restore.height;
  win.webContents.send(IPC.TERMINAL_BALL, { active: false, size, phase: 'grow', duration: BALL_ANIM_MS, scaleX, scaleY });
  clearBoundsTimer(win);
  win.__boundsTimer = setTimeout(() => {
    win.__boundsTimer = null;
    if (win.isDestroyed()) return;
    win.__ballActive = false;
    win.__ballBounds = null;
    win.__ballOrig = null;
    win.__exitingBall = false;
    // 最小化临时态下拖动过球 → 展开后的最小窗口位置也算作用户拖动过。
    if (win.__ballMoved && win.__customZoom) win.__customZoomUserDragged = true;
    if (typeof win.setResizable === 'function') win.setResizable(true);
    win.setMinimumSize(TERMINAL_WINDOW.minWidth, TERMINAL_WINDOW.minHeight);
    win.setAlwaysOnTop(false);
    win.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
    win.webContents.send(IPC.TERMINAL_BALL, { active: false, size, phase: 'settle' });
    saveTerminalGeometry(win);
    // 展开不改所属桌面：快捷键在别的桌面按下时窗口 / 球仍留在原桌面，记录值也不该被覆盖。
    if (focus !== false) focusTerminalKeepingSpace(win);
    logger.file(`[terminal] exited ball mode (${win.id})`);
    logTerminalSpace(win, 'expand');
  }, BALL_ANIM_MS);
}

function startBallDrag(win, x, y) {
  if (!isTerminalWindow(win) || !win.__ballActive || win.__exitingBall) return;
  win.__ballMoved = true;
  const b = win.getBounds();
  const offX = Number(x) - b.x;
  const offY = Number(y) - b.y;
  stopBallDrag();
  ballDragTimer = setInterval(() => {
    if (win.isDestroyed() || !win.__ballActive) {
      stopBallDrag();
      return;
    }
    const pt = screen.getCursorScreenPoint();
    win.setPosition(Math.round(pt.x - offX), Math.round(pt.y - offY), false);
  }, 16);
}

function stopBallDrag() {
  if (ballDragTimer) {
    clearInterval(ballDragTimer);
    ballDragTimer = null;
  }
}

function getFocusedTerminalWindow() {
  for (const win of terminalWindows) {
    if (!win.isDestroyed() && win.isFocused()) return win;
  }
  return null;
}

// electron-liquid-glass is a macOS-only native addon (NSGlassEffectView, macOS
// 26+); load it lazily so non-macOS builds never touch it.
let liquidGlassModule;
let liquidGlassResolved = false;
function getLiquidGlass() {
  if (liquidGlassResolved) return liquidGlassModule;
  liquidGlassResolved = true;
  liquidGlassModule = null;
  if (process.platform !== 'darwin') return null;
  try {
    liquidGlassModule = require('electron-liquid-glass');
  } catch (err) {
    logger.warn('electron-liquid-glass unavailable:', err.message);
  }
  return liquidGlassModule;
}

function liquidGlassAvailable() {
  const lg = getLiquidGlass();
  try {
    return Boolean(lg && typeof lg.isGlassSupported === 'function' && lg.isGlassSupported());
  } catch (err) {
    return false;
  }
}

// Glass mode for the main window: 'liquid' (native Liquid Glass, macOS 26+),
// 'vibrancy' (hud NSVisualEffectView fallback) or 'off'.
function glassMode() {
  if (process.platform !== 'darwin' || !settings.get('vibrancy')) return 'off';
  return liquidGlassAvailable() ? 'liquid' : 'vibrancy';
}

// Apply Liquid Glass to a window (native NSGlassEffectView behind the content).
function applyLiquidGlass(win) {
  const lg = getLiquidGlass();
  if (!lg || !win || win.isDestroyed()) return;
  try {
    lg.addView(win.getNativeWindowHandle(), { cornerRadius: MAIN_WINDOW.cornerRadius });
  } catch (err) {
    logger.warn('liquid glass addView failed:', err.message);
  }
}

function setTray(tray) {
  trayRef = tray;
}

/* ------------------------------- 主窗口 ---------------------------------
   当前桌面中央的标准窗口（普通层级、不跨桌面）；位置记入 main-window.json，
   下次还原；关闭按钮 = 隐藏（应用常驻托盘）。 */
// 固定 800×550（不可缩放）。
function mainWindowSize() {
  return { width: MAIN_WINDOW.width, height: MAIN_WINDOW.height };
}

// 只持久化位置：{ x, y }（兼容旧版 { bounds: { x, y, width, height } }）。
let mainWindowState = readJson(MAIN_WINDOW_FILE, null);
let mainWindowGeometryTimer = null;

function savedMainWindowPosition() {
  if (!mainWindowState || typeof mainWindowState !== 'object') return null;
  const source =
    mainWindowState.bounds && typeof mainWindowState.bounds === 'object'
      ? mainWindowState.bounds
      : mainWindowState;
  const x = Number(source.x);
  const y = Number(source.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: Math.trunc(x), y: Math.trunc(y) };
}

/* 只应用位置；屏幕 / 桌面不记忆 —— 在当前鼠标所在屏幕的工作区内夹取，
   显示时再通过「先加入所有桌面、后固定当前桌面」避免被拉回旧桌面。 */
function mainWindowBoundsForOpen() {
  const size = mainWindowSize();
  const position = savedMainWindowPosition();
  return clampBounds(position, anchorDisplay(), size, size);
}

function saveMainWindowPosition() {
  const win = getMainWindow();
  if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
  const b = win.getBounds();
  const next = { x: b.x, y: b.y };
  if (JSON.stringify(next) === JSON.stringify(mainWindowState)) return;
  mainWindowState = next;
  writeJson(MAIN_WINDOW_FILE, mainWindowState);
}

function scheduleMainWindowPositionSave() {
  if (mainWindowGeometryTimer) clearTimeout(mainWindowGeometryTimer);
  mainWindowGeometryTimer = setTimeout(() => {
    mainWindowGeometryTimer = null;
    saveMainWindowPosition();
  }, 400);
}

function forgetMainWindowGeometry() {
  mainWindowState = null;
  if (mainWindowGeometryTimer) {
    clearTimeout(mainWindowGeometryTimer);
    mainWindowGeometryTimer = null;
  }
  try {
    fs.rmSync(MAIN_WINDOW_FILE, { force: true });
  } catch (err) {
    /* ignore */
  }
}

/* 拖动窗口时，窗口中心与屏幕（工作区）的**垂直中线**（x 方向）对齐就轻微「卡」一下
   （磁性吸附，带滞回）：进入阈值内吸附到正中、拖动超过释放阈值才脱开。
   用于终端窗口与主窗口，仅改 x 坐标（不动尺寸、也不要求上下居中），
   左右拖动时即可感知。 */
const xCenterSnapped = new WeakMap();

function maybeSnapHorizontalCenter(win) {
  if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
  if (win.__ballActive) return; // 终端悬浮球模式：不参与
  const bounds = win.getBounds();
  let area;
  try {
    area = screen.getDisplayMatching(bounds).workArea;
  } catch (err) {
    return;
  }
  const centeredX = Math.round(area.x + (area.width - bounds.width) / 2);
  const diff = bounds.x + bounds.width / 2 - (area.x + area.width / 2);
  const abs = Math.abs(diff);
  const snapped = xCenterSnapped.get(win) === true;

  if (snapped) {
    if (abs > CENTER_SNAP.xRelease) {
      xCenterSnapped.set(win, false);
      return;
    }
    if (bounds.x !== centeredX) win.setPosition(centeredX, bounds.y, false);
    return;
  }
  if (abs <= CENTER_SNAP.xThreshold && bounds.x !== centeredX) {
    xCenterSnapped.set(win, true);
    win.setPosition(centeredX, bounds.y, false);
  }
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  return createWindowWindow();
}

/* 当前桌面中央的标准窗口（hiddenInset 标题栏 + 系统红绿灯）。 */
function createWindowWindow() {
  const bounds = mainWindowBoundsForOpen();
  // Liquid Glass / 毛玻璃。
  const glass = glassMode();
  const glassOptions =
    glass === 'vibrancy' ? { vibrancy: VIBRANCY.type, visualEffectState: VIBRANCY.state } : {};
  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    title: 'Vessel',
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 16 },
    // 固定 800×550：不可缩放 / 最大化，但可拖动位置。
    resizable: false,
    movable: true,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    // 普通标准窗口层级：不常驻置顶（置顶只属于文件 / 游戏 / 更新窗口）。
    // 固定在自己的桌面，切换桌面时不跟随。
    alwaysOnTop: false,
    // 玻璃开启时窗口透明（vibrancy 材质 / 原生玻璃视图透出），否则用主题底色。
    // 注意：这是**标准窗口**，必须保留系统圆角（`roundedCorners` 默认 true）——
    // 设成 false 会让 macOS 连标题栏 / 红绿灯一起去掉。
    transparent: glass !== 'off',
    ...glassOptions,
    backgroundColor: glass !== 'off' ? '#00000000' : themeBackgroundColor(),
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  const windowId = mainWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'main window created', {
    window: 'main',
    id: windowId,
    glass: glass ? 'on' : 'off',
  });
  // 普通窗口层级（不置顶）；先按单桌面窗口创建，显示时再「临时加入所有桌面 →
  // 绑定当前桌面」，避免被拉回旧 Space。
  mainWindow.setAlwaysOnTop(false);
  mainWindow.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
  mainWindow.loadFile(path.join(RENDERER_DIR, 'index.html'));
  mainWindow.webContents.setZoomFactor(1);
  mainWindow.webContents.on('did-finish-load', () => {
    try {
      mainWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  if (glass === 'liquid') {
    const win = mainWindow;
    win.webContents.once('did-finish-load', () => applyLiquidGlass(win));
  }
  mainWindow.on('move', () => {
    maybeSnapHorizontalCenter(mainWindow);
    scheduleMainWindowPositionSave();
  });
  // 关闭按钮 = 隐藏（应用常驻托盘）；退出应用时才真正关闭。
  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    saveMainWindowPosition();
    mainWindow.hide();
  });
  mainWindow.on('closed', function onClosed() {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'main window destroyed', {
      window: 'main',
      id: windowId,
    });
    if (mainWindow === this) mainWindow = null;
  });

  return mainWindow;
}

function getMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  return mainWindow;
}

function showMainWindow() {
  // Menu bar app: only open from the tray (ignore launch-time activation).
  if (!trayRef) return;
  // 自动更新：每次打开主界面时静默检查一次。
  require('./services/updater-service').maybeAutoCheck();
  const win = getMainWindow() || createMainWindow();
  if (win.isMinimized && win.isMinimized()) win.restore();
  // 显示前先临时加入所有桌面，让窗口能在当前 Space 直接浮出；show / focus 后
  // 立刻绑定回当前桌面。之后切换桌面时窗口留在原桌面；再次从其它桌面打开
  // （隐藏状态）时又会先展开到当前桌面，因此不会被拉回旧桌面。
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  // 每次都放到当前鼠标所在屏幕（沿用保存的位置并夹回工作区；无记录则居中）。
  win.setBounds(mainWindowBoundsForOpen(), false);
  win.setAlwaysOnTop(false);
  win.show();
  win.focus();
  // 不用 app.focus({ steal: true })：它会激活应用并可能把系统切回窗口原来的 Space。
  if (typeof win.moveTop === 'function') win.moveTop();
  // 等窗口真正在当前 Space 上显示后再撤销「所有桌面」，把它绑定到当前桌面。
  setTimeout(() => {
    if (win.isDestroyed()) return;
    win.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
  }, 60);
}

/* 显示主界面并加载指定工具（托盘右键菜单点击某个工具时使用）。
   窗口尚未加载完成时，等 did-finish-load 再投递，避免渲染层还没注册监听就丢失。 */
function showMainWindowWithTool(toolId) {
  const id = String(toolId || '').trim();
  if (!id) {
    showMainWindow();
    return false;
  }
  showMainWindow();
  const win = getMainWindow();
  if (!win) return false;
  const send = () => {
    if (!win.isDestroyed()) win.webContents.send(IPC.TRAY_SHOW_TOOL, id);
  };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
  return true;
}

// Toggle the native frosted glass. `vibrancy` / `roundedCorners` are
// creation-time only (and must match so the material is clipped correctly),
// so rebuild the window — it is hidden while the settings window is open.
function applyVibrancy() {
  if (process.platform !== 'darwin') return;
  const win = getMainWindow();
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) win.hide();
  win.destroy();
  createMainWindow();
}

function hideMainWindow() {
  const win = getMainWindow();
  if (win && win.isVisible()) win.hide();
}

function toggleMainWindow() {
  // 始终「显示 / 带到前台」（再次点击切到它所在的桌面），不做隐藏切换。
  showMainWindow();
}

function openSettingsWindow(section, editSshAlias) {
  // 自动更新：每次打开设置界面时静默检查一次。
  require('./services/updater-service').maybeAutoCheck();
  const targetSection = editSshAlias ? 'ssh' : section;
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    if (targetSection) settingsWindow.webContents.send(IPC.SETTINGS_OPEN_SECTION, targetSection);
    if (editSshAlias) {
      const sendEdit = () => {
        if (settingsWindow && !settingsWindow.isDestroyed()) {
          settingsWindow.webContents.send(IPC.SETTINGS_EDIT_SSH, { alias: editSshAlias });
        }
      };
      setTimeout(sendEdit, 80);
      setTimeout(sendEdit, 400);
    }
    return settingsWindow;
  }

  settingsWindow = new BrowserWindow({
    width: SETTINGS_WINDOW.width,
    height: SETTINGS_WINDOW.height,
    minWidth: 560,
    minHeight: 420,
    title: 'Vessel',
    show: false,
    resizable: false,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 16 },
    backgroundColor: themeBackgroundColor(),
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  const windowId = settingsWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'settings window created', {
    window: 'settings',
    id: windowId,
  });
  settingsWindow.loadFile(path.join(RENDERER_DIR, 'settings.html'));
  settingsWindow.webContents.setZoomFactor(1);
  settingsWindow.webContents.on('did-finish-load', () => {
    try {
      settingsWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  settingsWindow.once('ready-to-show', () => {
    settingsWindow.show();
    settingsWindow.focus();
    if (targetSection) settingsWindow.webContents.send(IPC.SETTINGS_OPEN_SECTION, targetSection);
    if (editSshAlias) {
      const sendEdit = () => {
        if (settingsWindow && !settingsWindow.isDestroyed()) {
          settingsWindow.webContents.send(IPC.SETTINGS_EDIT_SSH, { alias: editSshAlias });
        }
      };
      setTimeout(sendEdit, 400);
      setTimeout(sendEdit, 900);
    }
  });
  settingsWindow.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'settings window destroyed', {
      window: 'settings',
      id: windowId,
    });
    settingsWindow = null;
    closeFontPickerWindow();
  });

  return settingsWindow;
}

/* 设置 → 终端 → 字体：非模态子窗口。挂在设置窗口上，不阻塞设置窗口操作。 */
function openFontPickerWindow() {
  if (fontPickerWindow && !fontPickerWindow.isDestroyed()) {
    fontPickerWindow.show();
    fontPickerWindow.focus();
    return fontPickerWindow;
  }

  fontPickerWindow = new BrowserWindow({
    width: 480,
    height: 620,
    minWidth: 380,
    minHeight: 420,
    parent: settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : undefined,
    modal: false,
    show: false,
    resizable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: 'Vessel',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 16 },
    backgroundColor: themeBackgroundColor(),
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  const windowId = fontPickerWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'font picker created', {
    window: 'font-picker',
    id: windowId,
  });
  fontPickerWindow.loadFile(path.join(RENDERER_DIR, 'font-picker.html'));
  fontPickerWindow.webContents.setZoomFactor(1);
  fontPickerWindow.webContents.on('did-finish-load', () => {
    try {
      fontPickerWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  fontPickerWindow.once('ready-to-show', () => {
    fontPickerWindow.show();
    fontPickerWindow.focus();
  });
  fontPickerWindow.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'font picker destroyed', {
      window: 'font-picker',
      id: windowId,
    });
    fontPickerWindow = null;
  });

  return fontPickerWindow;
}

function closeFontPickerWindow() {
  if (fontPickerWindow && !fontPickerWindow.isDestroyed()) fontPickerWindow.close();
}

function getFontPickerWindow() {
  return fontPickerWindow && !fontPickerWindow.isDestroyed() ? fontPickerWindow : null;
}

/* Always-on-top terminal: floats above other apps and above full-screen spaces
   (Steam-overlay style). 每次调用都新开一扇窗口，落在当前桌面 / 鼠标所在屏幕；
   窗口一旦打开就留在那个桌面，不会被拉去别的桌面（Steam 式独立窗口）。 */
function openTerminalWindow(options) {
  const opts = options || {};
  // 新建终端时可传入本次专用的悬浮球图标（不写设置、仅该窗口有效）；
  // 未指定且请求随机时，在主进程从 assets/icons/ball 里挑一个（与 excludeBallIcon 不同）。
  let ballIcon = typeof opts.ballIcon === 'string' ? opts.ballIcon : '';
  if (!ballIcon && opts.randomBallIcon) {
    ballIcon = randomBallIconName(typeof opts.excludeBallIcon === 'string' ? opts.excludeBallIcon : '');
  }
  // 有同屏记忆就用记忆里的屏幕 / 位置 / 尺寸，否则默认尺寸居中（见 terminalBoundsForOpen）。
  const bounds = terminalBoundsForOpen();
  // 已有多扇时逐扇偏移一段，避免完全盖在一起（并夹回该屏幕工作区）。
  const openCount = terminalWindowsList().length;
  if (openCount > 0) {
    const display = screen.getDisplayMatching({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    });
    const area = display.workArea;
    const offset = openCount * 26;
    bounds.x = Math.min(Math.max(area.x, bounds.x + offset), area.x + area.width - bounds.width);
    bounds.y = Math.min(Math.max(area.y, bounds.y + offset), area.y + area.height - bounds.height);
  }
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: TERMINAL_WINDOW.minWidth,
    minHeight: TERMINAL_WINDOW.minHeight,
    title: 'Vessel Terminal',
    // 无边框 + 透明：让窗口在「悬浮球」模式下能呈现圆形（圆角 / 圆形由 CSS 画，见 §3.9-12）。
    frame: false,
    transparent: true,
    hasShadow: false,
    // 圆角由 #term-shell 的 CSS 绘制；关掉系统圆角，否则系统会把窗口内容（含 CSS 边框）在四角裁掉一段。
    roundedCorners: false,
    // macOS：让悬浮球 / 终端窗口在**第一次点击**时直接落到窗口内容，
    // 而不是先激活应用、需要点两次才能展开。
    acceptFirstMouse: true,
    show: false,
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: true,
    alwaysOnTop: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  const windowId = win.id;
  terminalWindows.add(win);
  lastTerminalWindow = win;
  // 新开的终端窗口**默认固定**：失焦时不缩成悬浮球（渲染层可用头栏图钉按钮取消）。
  win.__ballPin = true;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'terminal window created', {
    window: 'terminal',
    id: windowId,
  });
  // 创建时（页面还没加载完、窗口尚未 show）就读取并记录所在 Space：读取值代表「打开时」的桌面，
  // 避免 ready-to-show / focus 时用户已切换桌面，把切换后的桌面误记成原桌面。
  rememberTerminalSpace(win);
  const ownerId = win.webContents.id;

  // Pinching / Cmd+wheel must not scale the page (title bar + icons); the terminal
  // font is zoomed instead (see menu.js and the renderer's terminal:zoom handler).
  // 页面缩放固定为 1：否则 renderer 的 CSS px 与窗口内容尺寸（DIP）不再相等，
  // 整格对齐（按 innerWidth/Height 计算）会算错。Electron 会按 origin 记住缩放，
  // 这里每次加载都强制归 1。
  win.webContents.setVisualZoomLevelLimits(1, 1);
  win.webContents.setZoomFactor(1);
  win.webContents.on('did-finish-load', () => {
    try {
      win.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  win.webContents.on('zoom-changed', (event, zoomDirection) => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    win.webContents.setZoomLevel(0);
    win.webContents.send(IPC.TERMINAL_ZOOM, zoomDirection === 'in' ? 'in' : 'out');
  });
  // 普通窗口层级：不常驻置顶；仍绑定打开时所在桌面、不跨桌面跟随。
  win.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.loadFile(path.join(RENDERER_DIR, 'terminal.html'), { query: ballIcon ? { ballIcon } : {} });
  win.on('focus', () => {
    win.__everFocused = true;
    lastTerminalWindow = win;
    clearBallTimer(win); // 延迟内焦点回来 → 取消缩球
    win.webContents.send(IPC.TERMINAL_FOCUS_INPUT);
    // 程序化聚焦（快捷键 / 窗口管理激活 / 从球展开）可能发生在窗口留在别的桌面时：
    // 这时再「true→false」会把窗口分配到当前活动桌面（球跟着跑），本次跳过，保持原桌面。
    if (win.__skipFocusPin) {
      win.__skipFocusPin = false;
      if (win.__focusPinTimer) {
        clearTimeout(win.__focusPinTimer);
        win.__focusPinTimer = null;
      }
      return;
    }
    // 窗口此刻就在活动桌面上 → 用「先 true 再 false」把它**明确绑定到本桌面**
    // （只置 false 有时仍是 MoveToActiveSpace 行为，切桌面时会被拉到新桌面；先 true 再 false
    // 会重置为默认的「固定在本桌面」）。之后变球时不再动它，避免球跟着切换桌面。
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    win.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
    // 注意：**不要**在这里无脑重新记录 Space。切桌面时窗口可能被系统短暂带到新桌面并重新获得焦点，
    // 若在 focus 时覆盖记录，检测就会把「已切走」误判成「没切」→ 仍然缩球。
    // 记录只取窗口真正所在的桌面（创建时 / 记录缺失时补读）。
  });
  // 失去焦点 → 延迟后缩成圆形悬浮球（延时内焦点回来则取消；DevTools 打开 / iTerm 交接时不动）。
  win.on('blur', () => {
    if (isQuitting || win.__ballActive || win.__exitingBall || !win.__everFocused) return;
    if (win.__suppressBall || win.__ballPin || !win.isVisible()) return;
    if (!terminalBallEnabled()) return;
    if (win.webContents.isDevToolsOpened && win.webContents.isDevToolsOpened()) return;
    lastTerminalWindow = win;
    clearBallTimer(win);
    win.__ballTimer = setTimeout(() => {
      win.__ballTimer = null;
      if (win.isDestroyed() || win.isFocused() || win.__suppressBall || win.isFullScreen()) return;
      // 切 Space 也会触发 blur：若当前 Space 已变，保持终端窗口原样，不缩成球。
      shrinkTerminalToBall(win);
    }, terminalBallDelayMs());
  });
  win.on('enter-full-screen', () => {
    if (win.__fullScreenSwitchTimer) clearTimeout(win.__fullScreenSwitchTimer);
    win.__fullScreenSwitchTimer = null;
    win.__fullScreenSwitching = false;
    if (!win.isDestroyed()) win.webContents.send(IPC.TERMINAL_FULLSCREEN, { fullscreen: true });
  });
  win.on('leave-full-screen', () => {
    if (win.__fullScreenSwitchTimer) clearTimeout(win.__fullScreenSwitchTimer);
    win.__fullScreenSwitchTimer = null;
    win.__fullScreenSwitching = false;
    if (!win.isDestroyed()) {
      win.webContents.send(IPC.TERMINAL_FULLSCREEN, { fullscreen: false });
      scheduleTerminalGeometrySave(win);
    }
  });
  win.on('resize', () => scheduleTerminalGeometrySave(win));
  win.on('move', () => {
    maybeSnapHorizontalCenter(win);
    scheduleTerminalGeometrySave(win);
  });
  // 只用来标记「正在拖动」：不拦截、不改尺寸，松手后再执行挂起的对齐请求
  win.on('will-resize', () => {
    // 用户在最小化态下手动改尺寸：视为新的普通尺寸，退出双击切换态并按新尺寸记录。
    if (win.__customZoom && !win.__zoomAnimating) {
      win.__customZoom = false;
      win.__customZoomPrev = null;
      win.__customZoomUserDragged = false;
      // 通知渲染层退出临时显示效果（恢复字号、恢复内嵌文件管理）。
      if (!win.isDestroyed()) win.webContents.send(IPC.TERMINAL_ZOOM_STATE, { zoomed: false });
    }
    markTerminalResizing(win);
  });
  // 实际生效的几何（恢复时可能被夹取过）也记下来，保证记忆与窗口一致。
  scheduleTerminalGeometrySave(win);
  win.once('ready-to-show', () => {
    // Space 已在窗口创建时记录（见 rememberTerminalSpace 调用处），这里只记录打开事件。
    logTerminalSpace(win, 'open');
    win.show();
    win.focus();
    win.webContents.send(IPC.TERMINAL_FOCUS_INPUT);
  });
  // 关闭按钮 / Cmd-W：按「关闭按钮行为」隐藏或销毁；隐藏时窗口还活着（会话保留），
  // 会话结束（exit）与 iTerm 交接走 destroyTerminalWindow()，不受这里拦截。
  win.on('close', (event) => {
    // 退出应用时不再拦截，保证 app.quit() 能真正关掉窗口。
    // 关闭按钮行为 = 隐藏时：改为缩成悬浮球（球关闭时才真正隐藏）；否则销毁（不拦）。
    if (!isQuitting && terminalCloseAction() === 'hide') {
      event.preventDefault();
      clearBallTimer(win);
      shrinkTerminalToBall(win);
      return;
    }
    saveTerminalGeometry(win);
  });
  win.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'terminal window destroyed', {
      window: 'terminal',
      id: windowId,
    });
    // 窗口销毁 = 会话结束：该窗口的 SFTP 连接一并关闭（延迟 require 避免依赖环）。
    require('./services/sftp-service').closeForOwner(ownerId);
    terminalWindows.delete(win);
    if (lastTerminalWindow === win) lastTerminalWindow = null;
    if (ballDragTimer) stopBallDrag();
    if (win.__focusPinTimer) clearTimeout(win.__focusPinTimer);
    win.__focusPinTimer = null;
    if (win.__fullScreenSwitchTimer) clearTimeout(win.__fullScreenSwitchTimer);
    win.__fullScreenSwitchTimer = null;
    win.__skipFocusPin = false;
  });
  return win;
}

function getTerminalWindow() {
  if (isTerminalWindow(lastTerminalWindow)) return lastTerminalWindow;
  for (const win of terminalWindows) {
    if (!win.isDestroyed()) return win;
  }
  return null;
}

/* ------------------------------- 独立文件窗口 -------------------------------
   与终端窗口同为悬浮 panel：可浮在全屏之上但不跟随桌面切换、不常驻置顶。只放文件
   管理（无终端），连接独立于终端窗口（不随 ssh 关闭而关闭）。 */

let fileWindowState = readJson(FILE_WINDOW_FILE, null);

function fileWindowSize() {
  return {
    width: clampNumber(FILE_WINDOW.width, FILE_WINDOW.minWidth, 10000, 900),
    height: clampNumber(FILE_WINDOW.height, FILE_WINDOW.minHeight, 10000, 600),
  };
}

function fileWindowBoundsForOpen() {
  const size = fileWindowSize();
  const saved = fileWindowState && fileWindowState.bounds ? fileWindowState : null;
  const min = { width: FILE_WINDOW.minWidth, height: FILE_WINDOW.minHeight };
  const matched = saved ? displayBySignature(screen.getAllDisplays(), saved.display) : null;
  if (matched) return clampBounds(saved.bounds, matched, size, min);
  return clampBounds(null, anchorDisplay(), size, min);
}

function saveFileWindowGeometry() {
  const win = getFileWindow();
  if (!win || win.isMaximized() || win.isFullScreen()) return;
  const bounds = win.getBounds();
  const next = {
    display: displaySignature(screen.getDisplayMatching(bounds)),
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
  };
  if (!next.display) return;
  if (JSON.stringify(next) === JSON.stringify(fileWindowState)) return;
  fileWindowState = next;
  writeJson(FILE_WINDOW_FILE, fileWindowState);
}

function scheduleFileWindowGeometrySave() {
  if (fileWindowGeometryTimer) clearTimeout(fileWindowGeometryTimer);
  fileWindowGeometryTimer = setTimeout(() => {
    fileWindowGeometryTimer = null;
    saveFileWindowGeometry();
  }, 400);
}

function fileWindowAlwaysOnTop() {
  return settings.get('fileWindowAlwaysOnTop') === true;
}

function applyFileWindowAlwaysOnTop() {
  const win = getFileWindow();
  if (!win) return fileWindowAlwaysOnTop();
  if (fileWindowAlwaysOnTop()) win.setAlwaysOnTop(true, 'screen-saver');
  else win.setAlwaysOnTop(false);
  return fileWindowAlwaysOnTop();
}

function getFileWindow() {
  if (!fileWindow || fileWindow.isDestroyed()) return null;
  return fileWindow;
}

function getFileWindowTarget() {
  return fileWindowTarget;
}

function getFileWindowPath() {
  return fileWindowPath;
}

function openFileWindow(target, pathArg) {
  if (target != null) {
    fileWindowTarget = String(target || '');
    // 切换目标时同步重置「初始目录」：显式传入则用它，否则回到家目录。
    fileWindowPath = pathArg != null ? String(pathArg || '') : '';
  }
  if (fileWindow && !fileWindow.isDestroyed()) {
    fileWindow.show();
    fileWindow.focus();
    if (target != null) {
      fileWindow.webContents.send(IPC.FILE_WINDOW_TARGET, { target: fileWindowTarget, path: fileWindowPath });
    }
    return fileWindow;
  }

  const bounds = fileWindowBoundsForOpen();
  fileWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: FILE_WINDOW.minWidth,
    minHeight: FILE_WINDOW.minHeight,
    title: 'Vessel Files',
    // 模态标题栏（hiddenInset）：独占一行 28px（渲染层 `.modal-titlebar`），红绿灯落在该行内。
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 8 },
    backgroundColor: themeBackgroundColor(),
    show: false,
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  const windowId = fileWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'file window created', {
    window: 'file',
    id: windowId,
  });
  fileWindowOwnerId = fileWindow.webContents.id;
  fileWindow.webContents.setVisualZoomLevelLimits(1, 1);
  fileWindow.webContents.setZoomFactor(1);
  fileWindow.webContents.on('did-finish-load', () => {
    try {
      fileWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  fileWindow.webContents.on('zoom-changed', (event) => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    fileWindow.webContents.setZoomFactor(1);
  });
  applyFileWindowAlwaysOnTop();
  fileWindow.loadFile(path.join(RENDERER_DIR, 'file-window.html'));
  fileWindow.on('resize', scheduleFileWindowGeometrySave);
  fileWindow.on('move', scheduleFileWindowGeometrySave);
  scheduleFileWindowGeometrySave();
  fileWindow.once('ready-to-show', () => {
    fileWindow.show();
    fileWindow.focus();
  });
  fileWindow.on('close', () => saveFileWindowGeometry());
  fileWindow.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'file window destroyed', {
      window: 'file',
      id: windowId,
    });
    require('./services/sftp-service').closeForOwner(fileWindowOwnerId);
    fileWindowOwnerId = null;
    fileWindow = null;
    if (fileWindowGeometryTimer) {
      clearTimeout(fileWindowGeometryTimer);
      fileWindowGeometryTimer = null;
    }
  });
  return fileWindow;
}

/* ------------------------------ 文件传输窗口 -------------------------------
   穿梭框：左右两栏各一个 SSH 连接，用于把远端文件 / 目录在两台主机之间传输。
   独立标准窗口（可缩放），几何记忆在 transfer-window.json。 */

function transferWindowSize() {
  const maxWidth = clampNumber(TRANSFER_WINDOW.maxWidth, TRANSFER_WINDOW.minWidth, 10000, 1024);
  const maxHeight = clampNumber(TRANSFER_WINDOW.maxHeight, TRANSFER_WINDOW.minHeight, 10000, 768);
  return {
    width: clampNumber(TRANSFER_WINDOW.width, TRANSFER_WINDOW.minWidth, maxWidth, 640),
    height: clampNumber(TRANSFER_WINDOW.height, TRANSFER_WINDOW.minHeight, maxHeight, 480),
  };
}

function transferWindowBoundsForOpen() {
  const size = transferWindowSize();
  const saved = transferWindowState && transferWindowState.bounds ? transferWindowState : null;
  const min = { width: TRANSFER_WINDOW.minWidth, height: TRANSFER_WINDOW.minHeight };
  const matched = saved ? displayBySignature(screen.getAllDisplays(), saved.display) : null;
  const bounds = matched
    ? clampBounds(saved.bounds, matched, size, min)
    : clampBounds(null, anchorDisplay(), size, min);
  // 记住的尺寸可能来自旧版本（更大）：夹到当前上限。
  const maxWidth = clampNumber(TRANSFER_WINDOW.maxWidth, TRANSFER_WINDOW.minWidth, 10000, 1024);
  const maxHeight = clampNumber(TRANSFER_WINDOW.maxHeight, TRANSFER_WINDOW.minHeight, 10000, 768);
  return {
    x: bounds.x,
    y: bounds.y,
    width: Math.min(bounds.width, maxWidth),
    height: Math.min(bounds.height, maxHeight),
  };
}

function saveTransferWindowGeometry() {
  const win = getTransferWindow();
  if (!win || win.isMaximized() || win.isFullScreen()) return;
  const bounds = win.getBounds();
  const next = {
    display: displaySignature(screen.getDisplayMatching(bounds)),
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
  };
  if (!next.display) return;
  if (JSON.stringify(next) === JSON.stringify(transferWindowState)) return;
  transferWindowState = next;
  writeJson(TRANSFER_WINDOW_FILE, transferWindowState);
}

function scheduleTransferWindowGeometrySave() {
  if (transferWindowGeometryTimer) clearTimeout(transferWindowGeometryTimer);
  transferWindowGeometryTimer = setTimeout(() => {
    transferWindowGeometryTimer = null;
    saveTransferWindowGeometry();
  }, 400);
}

function getTransferWindow() {
  if (!transferWindow || transferWindow.isDestroyed()) return null;
  return transferWindow;
}

function isTransferWindow(win) {
  return Boolean(win) && win === transferWindow && !win.isDestroyed();
}

/* 传输窗口的 webContents id：SFTP 会话归属校验用。 */
function isTransferWebContents(id) {
  const win = getTransferWindow();
  return Boolean(win && win.webContents.id === id);
}

function getTransferWindowTarget() {
  return transferWindowTarget;
}

function getTransferWindowPath() {
  return transferWindowPath;
}

function getTransferWindowRightTarget() {
  return transferWindowRightTarget;
}

function getTransferWindowRightPath() {
  return transferWindowRightPath;
}

/* 打开（或聚焦）文件传输窗口；target / path 用于定位左侧连接与目录，
   rightTarget / rightPath 用于把右侧连接与目录一并带过来（分离为独立窗口时用）。 */
function openTransferWindow(target, pathArg, rightTarget, rightPath) {
  if (target != null) {
    transferWindowTarget = String(target || '');
    transferWindowPath = pathArg != null ? String(pathArg || '') : '';
    transferWindowRightTarget = rightTarget != null ? String(rightTarget || '') : '';
    transferWindowRightPath = rightPath != null ? String(rightPath || '') : '';
  }
  if (transferWindow && !transferWindow.isDestroyed()) {
    transferWindow.show();
    transferWindow.focus();
    if (target != null) {
      transferWindow.webContents.send(IPC.TRANSFER_WINDOW_LOCATE, {
        target: transferWindowTarget,
        path: transferWindowPath,
        rightTarget: transferWindowRightTarget,
        rightPath: transferWindowRightPath,
      });
    }
    return transferWindow;
  }

  const bounds = transferWindowBoundsForOpen();
  transferWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: TRANSFER_WINDOW.minWidth,
    minHeight: TRANSFER_WINDOW.minHeight,
    maxWidth: TRANSFER_WINDOW.maxWidth,
    maxHeight: TRANSFER_WINDOW.maxHeight,
    title: 'Vessel Transfer',
    // 模态标题栏（hiddenInset）：独占一行 28px（渲染层 `.modal-titlebar`），红绿灯落在该行内。
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 8 },
    backgroundColor: themeBackgroundColor(),
    show: false,
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'transfer-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  const windowId = transferWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'transfer window created', {
    window: 'transfer',
    id: windowId,
  });
  transferWindowOwnerId = transferWindow.webContents.id;
  transferWindow.webContents.setVisualZoomLevelLimits(1, 1);
  transferWindow.webContents.setZoomFactor(1);
  transferWindow.webContents.on('did-finish-load', () => {
    try {
      transferWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  transferWindow.webContents.on('zoom-changed', (event) => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    transferWindow.webContents.setZoomLevel(0);
  });
  transferWindow.loadFile(path.join(RENDERER_DIR, 'transfer-window.html'));
  transferWindow.on('resize', scheduleTransferWindowGeometrySave);
  transferWindow.on('move', scheduleTransferWindowGeometrySave);
  scheduleTransferWindowGeometrySave();
  transferWindow.once('ready-to-show', () => {
    transferWindow.show();
    transferWindow.focus();
  });
  transferWindow.on('close', () => saveTransferWindowGeometry());
  transferWindow.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'transfer window destroyed', {
      window: 'transfer',
      id: windowId,
    });
    require('./services/sftp-service').closeForOwner(transferWindowOwnerId);
    transferWindowOwnerId = null;
    transferWindow = null;
    if (transferWindowGeometryTimer) {
      clearTimeout(transferWindowGeometryTimer);
      transferWindowGeometryTimer = null;
    }
  });
  return transferWindow;
}

function closeTransferWindow() {
  const win = getTransferWindow();
  if (!win) return null;
  saveTransferWindowGeometry();
  win.destroy();
  return null;
}

function isFileWindow(win) {
  return Boolean(win) && win === fileWindow && !win.isDestroyed();
}

/* 独立文件窗口：按渲染层实测余量把内容高度收到「文件行整数倍」相应的高度。 */
function snapFileWindowContentSize(win, height) {
  if (!isFileWindow(win) || win.isMaximized() || win.isFullScreen()) return { ok: false };
  const target = Math.round(Number(height));
  if (!Number.isFinite(target) || target <= 0) return { ok: false };
  const [width, current] = win.getContentSize();
  if (target === current) return { ok: true, height: current };
  let areaHeight = target;
  try {
    areaHeight = screen.getDisplayMatching(win.getBounds()).workAreaSize.height;
  } catch (err) {
    /* ignore */
  }
  const next = Math.max(FILE_WINDOW.minHeight, Math.min(target, areaHeight));
  win.setContentSize(width, next);
  return { ok: true, height: next };
}

function fileEditorTitle(info) {
  const name = (info && info.name) || 'Untitled';
  return `${name} — Vessel Editor`;
}

function openFileEditorWindow(ownerSender, payload) {
  // ownerSender 可为 null（CLI / 主进程直接打开，无归属窗口时不随任何窗口关闭）。
  const hasOwner = Boolean(ownerSender && !ownerSender.isDestroyed());
  // local = 本地临时文件（无 SFTP 会话），其余走远端文件。
  const isLocal = Boolean(payload && payload.local);
  const sessionId = isLocal ? '' : String((payload && payload.sessionId) || '');
  const filePath = String((payload && payload.path) || '');
  if (!filePath || (!isLocal && !sessionId)) return null;
  const name = String(
    (payload && payload.name) || (isLocal ? path.basename(filePath) : path.posix.basename(filePath))
  );
  const win = new BrowserWindow({
    width: FILE_EDITOR_WINDOW.width,
    height: FILE_EDITOR_WINDOW.height,
    minWidth: FILE_EDITOR_WINDOW.minWidth,
    minHeight: FILE_EDITOR_WINDOW.minHeight,
    title: 'Vessel Editor',
    // 模态标题栏（hiddenInset）：独占一行 28px（渲染层 `.modal-titlebar`），红绿灯落在该行内。
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 8 },
    backgroundColor: themeBackgroundColor(),
    show: false,
    resizable: true,
    movable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  win.__editorInfo = {
    ownerId: hasOwner ? ownerSender.id : -1,
    sessionId,
    path: filePath,
    name,
    local: isLocal,
    target: String((payload && payload.target) || ''),
  };
  win.__editorDirty = false;
  win.__editorAllowClose = false;
  win.__editorClosePrompt = false;
  const windowId = win.id;
  fileEditorWindows.add(win);
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'file editor created', {
    window: 'editor',
    id: windowId,
    file: filePath,
  });
  win.setTitle(fileEditorTitle(win.__editorInfo));
  win.loadFile(path.join(RENDERER_DIR, 'file-editor.html'));
  win.webContents.setVisualZoomLevelLimits(1, 1);
  win.webContents.setZoomFactor(1);
  win.webContents.on('did-finish-load', () => {
    try {
      win.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  win.webContents.on('zoom-changed', (event) => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    win.webContents.setZoomFactor(1);
  });
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });
  win.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'file editor destroyed', {
      window: 'editor',
      id: windowId,
    });
    if (win.__editorDiscardBackups && win.__editorInfo) {
      editorBackup.clearBackups(win.__editorInfo);
    }
    fileEditorWindows.delete(win);
  });
  // 有未保存修改时关闭窗口先弹二次确认（恢复副本已定时保存在本地）。
  win.on('close', (event) => {
    if (win.__editorAllowClose || !win.__editorDirty) return;
    event.preventDefault();
    if (win.__editorClosePrompt) return;
    win.__editorClosePrompt = true;
    dialog
      .showMessageBox(win, {
        type: 'warning',
        buttons: ['Cancel', 'Quit without saving'],
        defaultId: 0,
        cancelId: 0,
        message: 'This file has unsaved changes.',
        detail:
          'Quit without saving discards the changes and deletes the local recovery copies for this file.',
      })
      .then((result) => {
        win.__editorClosePrompt = false;
        if (result.response === 1 && !win.isDestroyed()) {
          // 用户主动选择不保存退出：丢弃恢复副本，下次打开不再提示恢复。
          win.__editorDiscardBackups = true;
          editorBackup.clearBackups(win.__editorInfo);
          win.__editorAllowClose = true;
          win.close();
        }
      })
      .catch(() => {
        win.__editorClosePrompt = false;
      });
  });
  // 文件管理器窗口被销毁时（关闭 / 分离 / 断开连接），自动关闭其打开的编辑器。
  const ownerId = hasOwner ? ownerSender.id : -1;
  if (hasOwner && !fileEditorOwnerCleanup.has(ownerId)) {
    const cleanup = () => {
      fileEditorOwnerCleanup.delete(ownerId);
      closeFileEditorsForOwner(ownerId);
    };
    ownerSender.once('destroyed', cleanup);
    fileEditorOwnerCleanup.set(ownerId, cleanup);
  }
  return win;
}

/* 无归属窗口的编辑器（CLI `vessel edit` 等）：不随任何窗口关闭。 */
function openStandaloneFileEditor(payload) {
  return openFileEditorWindow(null, payload);
}

function getFileEditorInfoForWebContents(id) {
  for (const win of fileEditorWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) return win.__editorInfo || null;
  }
  return null;
}

/* 记录编辑器是否有未保存修改（关闭窗口时用于二次确认）。 */
function setFileEditorDirty(id, dirty) {
  for (const win of fileEditorWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) {
      win.__editorDirty = Boolean(dirty);
      return true;
    }
  }
  return false;
}

function updateFileEditorPath(id, nextPath) {
  const info = getFileEditorInfoForWebContents(id);
  if (!info) return null;
  info.path = String(nextPath || '');
  info.name = info.local ? path.basename(info.path) : path.posix.basename(info.path);
  for (const win of fileEditorWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) win.setTitle(fileEditorTitle(info));
  }
  return info;
}

/* 切换编辑器窗口当前打开的文件（编辑器内「打开文件」/ 拖拽本地文件进来时用）。 */
function updateFileEditorTarget(id, next) {
  const info = getFileEditorInfoForWebContents(id);
  if (!info) return null;
  const payload = next || {};
  info.local = payload.local !== false;
  info.sessionId = info.local ? '' : String(payload.sessionId || '');
  info.path = String(payload.path || '');
  info.name = String(payload.name || '') || (info.local ? path.basename(info.path) : path.posix.basename(info.path));
  info.target = info.local ? '' : String(payload.target || '');
  for (const win of fileEditorWindows) {
    if (!win.isDestroyed() && win.webContents.id === id) {
      win.__editorDirty = false;
      win.setTitle(fileEditorTitle(info));
    }
  }
  return info;
}

function closeFileEditorsForOwner(ownerId) {
  if (ownerId == null) return 0;
  let closed = 0;
  for (const win of Array.from(fileEditorWindows)) {
    if (win.isDestroyed()) {
      fileEditorWindows.delete(win);
      continue;
    }
    if (win.__editorInfo && win.__editorInfo.ownerId === ownerId) {
      win.destroy();
      closed += 1;
    }
  }
  return closed;
}

function closeFileWindow() {
  const win = getFileWindow();
  if (!win) return null;
  saveFileWindowGeometry();
  win.destroy();
  return null;
}

function forgetFileWindowGeometry() {
  fileWindowState = null;
  if (fileWindowGeometryTimer) {
    clearTimeout(fileWindowGeometryTimer);
    fileWindowGeometryTimer = null;
  }
  try {
    fs.rmSync(FILE_WINDOW_FILE, { force: true });
  } catch (err) {
    logger.warn('remove file-window.json failed:', err.message);
  }
}

/* ------------------------------- 游戏窗口 -------------------------------
   独立游戏窗口：panel 模式（置顶、可浮在全屏应用之上、不跨桌面），全局复用一扇。
   关闭 / 切换 / 退出前由渲染层 flush 电池存档（见 game-ipc 与 game.js）。 */

function gameWindowSize() {
  return {
    width: clampNumber(GAME_WINDOW.width, GAME_WINDOW.minWidth, GAME_WINDOW.maxWidth, 480),
    height: clampNumber(GAME_WINDOW.height, GAME_WINDOW.minHeight, GAME_WINDOW.maxHeight, 320),
  };
}

function gameWindowBoundsForOpen() {
  const size = gameWindowSize();
  const saved = gameWindowState && gameWindowState.bounds ? gameWindowState : null;
  const min = { width: GAME_WINDOW.minWidth, height: GAME_WINDOW.minHeight };
  const matched = saved ? displayBySignature(screen.getAllDisplays(), saved.display) : null;
  const bounds = clampBounds(saved ? saved.bounds : null, matched || anchorDisplay(), size, min);
  bounds.width = Math.min(bounds.width, GAME_WINDOW.maxWidth);
  bounds.height = Math.min(bounds.height, GAME_WINDOW.maxHeight);
  return bounds;
}

function saveGameWindowGeometry() {
  const win = getGameWindow();
  if (!win || win.isMaximized() || win.isFullScreen()) return;
  const bounds = win.getBounds();
  const next = {
    display: displaySignature(screen.getDisplayMatching(bounds)),
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
  };
  if (!next.display) return;
  if (JSON.stringify(next) === JSON.stringify(gameWindowState)) return;
  gameWindowState = next;
  writeJson(GAME_WINDOW_FILE, gameWindowState);
}

function scheduleGameWindowGeometrySave() {
  if (gameWindowGeometryTimer) clearTimeout(gameWindowGeometryTimer);
  gameWindowGeometryTimer = setTimeout(() => {
    gameWindowGeometryTimer = null;
    saveGameWindowGeometry();
  }, 400);
}

function forgetGameWindowGeometry() {
  gameWindowState = null;
  if (gameWindowGeometryTimer) {
    clearTimeout(gameWindowGeometryTimer);
    gameWindowGeometryTimer = null;
  }
  try {
    fs.rmSync(GAME_WINDOW_FILE, { force: true });
  } catch (err) {
    logger.warn('remove game-window.json failed:', err.message);
  }
}

function getGameWindow() {
  if (!gameWindow || gameWindow.isDestroyed()) return null;
  return gameWindow;
}

function getGameWindowGame() {
  return gameWindowGame;
}

function setGameWindowGame(game) {
  gameWindowGame = game || null;
  return gameWindowGame;
}

function isGameWindow(win) {
  return Boolean(win) && win === gameWindow && !win.isDestroyed();
}

function openGameWindow(game) {
  if (!game) return null;
  const existing = getGameWindow();
  if (existing) {
    if (gameWindowGame && gameWindowGame.id === game.id) {
      existing.show();
      existing.focus();
      return existing;
    }
    existing.show();
    existing.focus();
    existing.webContents.send(IPC.GAME_LOAD, { game: gameService.clientGame(game) });
    return existing;
  }

  const bounds = gameWindowBoundsForOpen();
  gameWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: GAME_WINDOW.minWidth,
    minHeight: GAME_WINDOW.minHeight,
    maxWidth: GAME_WINDOW.maxWidth,
    maxHeight: GAME_WINDOW.maxHeight,
    title: 'Vessel Games',
    frame: false,
    transparent: true,
    hasShadow: false,
    roundedCorners: false,
    acceptFirstMouse: true,
    show: false,
    resizable: true,
    minimizable: true,
    maximizable: false,
    fullscreenable: true,
    alwaysOnTop: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  const windowId = gameWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'game window created', {
    window: 'game',
    id: windowId,
    game: game && game.id ? game.id : '-',
  });
  gameWindowGame = game;
  gameWindowClosePending = false;
  if (gameWindowCloseTimer) {
    clearTimeout(gameWindowCloseTimer);
    gameWindowCloseTimer = null;
  }
  const win = gameWindow;
  win.setAlwaysOnTop(false);
  win.setVisibleOnAllWorkspaces(false, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  });
  win.webContents.setVisualZoomLevelLimits(1, 1);
  win.webContents.setZoomFactor(1);
  win.webContents.on('did-finish-load', () => {
    try {
      win.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  win.webContents.on('zoom-changed', (event) => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    win.webContents.setZoomLevel(0);
  });
  win.loadURL('game://app/src/renderer/game.html');
  win.on('resize', () => {
    if (!win.isFullScreen()) {
      const [width, height] = win.getSize();
      const maxWidth = clampNumber(GAME_WINDOW.maxWidth, GAME_WINDOW.minWidth, 10000, 1440);
      const maxHeight = clampNumber(GAME_WINDOW.maxHeight, GAME_WINDOW.minHeight, 10000, 900);
      if (width > maxWidth || height > maxHeight) {
        win.setSize(Math.min(width, maxWidth), Math.min(height, maxHeight));
      }
    }
    scheduleGameWindowGeometrySave();
  });
  win.on('move', scheduleGameWindowGeometrySave);
  scheduleGameWindowGeometrySave();
  win.on('focus', () => {
    win.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    win.setVisibleOnAllWorkspaces(false, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
  });
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });
  win.on('close', (event) => {
    if (isQuitting || win.__allowClose) {
      saveGameWindowGeometry();
      return;
    }
    event.preventDefault();
    if (gameWindowClosePending) return;
    gameWindowClosePending = true;
    win.webContents.send(IPC.GAME_PREPARE_CLOSE);
    gameWindowCloseTimer = setTimeout(() => {
      gameWindowCloseTimer = null;
      closeGameWindowNow();
    }, GAME_CLOSE_TIMEOUT_MS);
  });
  win.on('enter-full-screen', () => {
    if (!win.isDestroyed()) win.webContents.send(IPC.GAME_FULLSCREEN, { fullscreen: true });
  });
  win.on('leave-full-screen', () => {
    if (!win.isDestroyed()) win.webContents.send(IPC.GAME_FULLSCREEN, { fullscreen: false });
  });
  win.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'game window destroyed', {
      window: 'game',
      id: windowId,
    });
    if (gameWindowCloseTimer) {
      clearTimeout(gameWindowCloseTimer);
      gameWindowCloseTimer = null;
    }
    gameWindowClosePending = false;
    gameWindow = null;
    gameWindowGame = null;
    if (gameWindowGeometryTimer) {
      clearTimeout(gameWindowGeometryTimer);
      gameWindowGeometryTimer = null;
    }
  });
  return gameWindow;
}

function fitGameWindow(aspect) {
  const win = getGameWindow();
  if (!win) return { ok: false, error: 'not-open' };
  const ratio = Number(aspect);
  if (!Number.isFinite(ratio) || ratio <= 0) return { ok: false, error: 'invalid-aspect' };
  const display = screen.getDisplayMatching(win.getBounds());
  const area = display.workArea;
  const maxWidth = Math.min(GAME_WINDOW.maxWidth, area.width);
  const maxHeight = Math.min(GAME_WINDOW.maxHeight, area.height);
  const minWidth = Math.min(GAME_WINDOW.minWidth, maxWidth);
  const minHeight = Math.min(GAME_WINDOW.minHeight, maxHeight);
  const header = GAME_HEADER_HEIGHT;
  const current = win.getBounds();
  let stageHeight = Math.max(minHeight - header, Math.min(current.height - header, maxHeight - header));
  let width = Math.round(stageHeight * ratio);
  if (width > maxWidth) {
    width = maxWidth;
    stageHeight = Math.round(width / ratio);
  }
  if (width < minWidth) {
    width = minWidth;
    stageHeight = Math.round(width / ratio);
  }
  let height = stageHeight + header;
  if (height > maxHeight) {
    height = maxHeight;
    stageHeight = Math.max(1, height - header);
    width = Math.round(stageHeight * ratio);
  }
  width = Math.max(minWidth, Math.min(width, maxWidth));
  height = Math.max(minHeight, Math.min(height, maxHeight));
  const centerX = current.x + current.width / 2;
  const centerY = current.y + current.height / 2;
  const x = Math.round(Math.max(area.x, Math.min(centerX - width / 2, area.x + area.width - width)));
  const y = Math.round(Math.max(area.y, Math.min(centerY - height / 2, area.y + area.height - height)));
  win.setBounds({ x, y, width, height });
  scheduleGameWindowGeometrySave();
  return { ok: true, width, height };
}

function closeGameWindowNow() {
  if (gameWindowCloseTimer) {
    clearTimeout(gameWindowCloseTimer);
    gameWindowCloseTimer = null;
  }
  gameWindowClosePending = false;
  const win = getGameWindow();
  if (!win) return;
  saveGameWindowGeometry();
  win.__allowClose = true;
  win.destroy();
}

function closeSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
}

function getSettingsWindow() {
  if (!settingsWindow || settingsWindow.isDestroyed()) return null;
  return settingsWindow;
}

/* ----------------------------- 更新下载窗口 -----------------------------
   自动更新的下载阶段显示的小型前台窗口：无边框、不可关闭（无关闭按钮、Cmd-W 亦无效）、
   置顶居中；只有进度条、取消、「重启并更新」按钮。取消 / 重启由 updater-service 处理。 */
function getUpdateWindow() {
  if (!updateWindow || updateWindow.isDestroyed()) return null;
  return updateWindow;
}

function isUpdateWindow(win) {
  return Boolean(win) && win === updateWindow && !win.isDestroyed();
}

function openUpdateWindow(options) {
  const size = options && options.size ? options.size : null;
  // 菜单栏 Agent（隐藏 Dock）需要显式抢焦，窗口才会到前台。
  if (process.platform === 'darwin' && typeof app.focus === 'function') {
    try {
      app.focus({ steal: true });
    } catch (err) {
      /* ignore */
    }
  }
  if (updateWindow && !updateWindow.isDestroyed()) {
    if (size && Number.isFinite(size.width) && Number.isFinite(size.height)) {
      const bounds = updateWindow.getBounds();
      if (bounds.width !== size.width || bounds.height !== size.height) {
        updateWindow.setSize(size.width, size.height);
        updateWindow.center();
      }
    }
    updateWindow.show();
    updateWindow.focus();
    return updateWindow;
  }

  updateWindow = new BrowserWindow({
    width: size ? size.width : UPDATE_WINDOW.width,
    height: size ? size.height : UPDATE_WINDOW.height,
    show: false,
    // 真正的系统红绿灯（hiddenInset）：与标题同一行；只保留「最小化」，
    // 关闭 / 缩放禁用（closable:false + maximizable:false），另见下方的 close 拦截。
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 13 },
    resizable: false,
    movable: true,
    minimizable: true,
    maximizable: false,
    closable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    center: true,
    title: 'Vessel',
    backgroundColor: themeBackgroundColor(),
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'update-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  const windowId = updateWindow.id;
  eventLogger.event(EVENT_KINDS.WINDOW_OPEN, 'update window created', {
    window: 'update',
    id: windowId,
  });
  updateWindow.loadFile(path.join(RENDERER_DIR, 'update.html'));
  updateWindow.webContents.setZoomFactor(1);
  updateWindow.webContents.on('did-finish-load', () => {
    try {
      updateWindow.webContents.setZoomFactor(1);
    } catch (err) {
      /* ignore */
    }
  });
  updateWindow.on('close', (event) => {
    // 应用退出（如 quitAndInstall）或显式关闭时才放行。
    if (isQuitting || updateWindow.__forceClose) return;
    event.preventDefault();
  });
  updateWindow.once('ready-to-show', () => {
    if (!updateWindow || updateWindow.isDestroyed()) return;
    updateWindow.show();
    updateWindow.focus();
  });
  updateWindow.on('closed', () => {
    eventLogger.event(EVENT_KINDS.WINDOW_CLOSE, 'update window destroyed', {
      window: 'update',
      id: windowId,
    });
    updateWindow = null;
  });

  return updateWindow;
}

function closeUpdateWindow() {
  const win = getUpdateWindow();
  if (!win) return;
  win.__forceClose = true;
  win.destroy();
}

function sendToUpdateWindow(channel, payload) {
  const win = getUpdateWindow();
  if (win) win.webContents.send(channel, payload);
}

function broadcast(channel, payload) {
  // The always-on-top terminal windows mirror settings too (font size / scrollback /
  // theme / locale); every open terminal window gets the broadcast.
  const wins = [
    getMainWindow(),
    getSettingsWindow(),
    getFileWindow(),
    getTransferWindow(),
    getGameWindow(),
    ...terminalWindowsList(),
  ];
  for (const win of wins) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/* 内置编辑器配置变更：广播到所有已打开的编辑器窗口，保持多个窗口同步。 */
function broadcastToFileEditors(channel, payload) {
  for (const win of fileEditorWindows) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

// 设置 → 终端 → 窗口大小：改完立即作用到已打开的终端窗口。
settings.on('changed', (_data, keys) => {
  if (!Array.isArray(keys)) {
    applyThemeBackgrounds();
    applyTerminalWindowSize();
    return;
  }
  if (keys.includes('theme')) applyThemeBackgrounds();
  if (keys.includes('terminalWindowWidth') || keys.includes('terminalWindowHeight')) {
    applyTerminalWindowSize();
  }
  if (keys.includes('fileWindowAlwaysOnTop')) applyFileWindowAlwaysOnTop();
});

// 跟随系统主题时，系统外观变化也要重设窗口底色。
nativeTheme.on('updated', applyThemeBackgrounds);

/* --------------------------- 窗口管理（设置页） ---------------------------
   列出当前已打开的可管理窗口，供设置 → 窗口管理 激活 / 销毁。 */
function listManagedWindows() {
  const items = [];
  const push = (win, type, title) => {
    if (!win || win.isDestroyed()) return;
    items.push({ id: win.id, type, title: title || '' });
  };
  push(getMainWindow(), 'main', '');
  for (const win of terminalWindowsList()) push(win, 'terminal', '');
  push(getFileWindow(), 'file', '');
  push(getTransferWindow(), 'transfer', '');
  for (const win of fileEditorWindows) push(win, 'editor', win.getTitle());
  push(getGameWindow(), 'game', '');
  return items;
}

function getManagedWindow(id) {
  const win = BrowserWindow.fromId(Number(id));
  if (!win || win.isDestroyed()) return null;
  return win;
}

function activateManagedWindow(id) {
  const win = getManagedWindow(id);
  if (!win) return false;
  if (isTerminalWindow(win)) {
    if (isBallMode(win)) exitBallMode(win, true);
    else bringTerminalToFront(win);
    return true;
  }
  if (typeof win.isMinimized === 'function' && win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (typeof win.moveTop === 'function') win.moveTop();
  return true;
}

function destroyManagedWindow(id) {
  const win = getManagedWindow(id);
  if (!win) return false;
  // 终端 / 游戏 / 文件窗口走各自的清理流程（会话、存档、几何记忆）。
  if (isTerminalWindow(win)) {
    destroyTerminalWindow(win);
    return true;
  }
  if (isGameWindow(win)) {
    closeGameWindowNow();
    return true;
  }
  if (win === fileWindow) {
    closeFileWindow();
    return true;
  }
  if (win === transferWindow) {
    closeTransferWindow();
    return true;
  }
  win.destroy();
  return true;
}

module.exports = {
  setTray,
  createMainWindow,
  getMainWindow,
  showMainWindow,
  showMainWindowWithTool,
  hideMainWindow,
  toggleMainWindow,
  forgetMainWindowGeometry,
  openSettingsWindow,
  closeSettingsWindow,
  getSettingsWindow,
  openFontPickerWindow,
  closeFontPickerWindow,
  getFontPickerWindow,
  openUpdateWindow,
  closeUpdateWindow,
  getUpdateWindow,
  isUpdateWindow,
  sendToUpdateWindow,
  openTerminalWindow,
  getTerminalWindow,
  getFocusedTerminalWindow,
  getTerminalWindowForWebContents,
  isTerminalWindow,
  isTerminalWebContents,
  forgetTerminalGeometry,
  requestTerminalSnap,
  ensureTerminalContentSize,
  toggleTerminalZoom,
  toggleTerminalFullscreen,
  startTerminalDrag,
  stopTerminalDrag,
  terminalCloseAction,
  closeTerminalWindow,
  destroyTerminalWindow,
  toggleTerminalWindow,
  enterBallMode,
  exitBallMode,
  isBallMode,
  shrinkTerminalToBall,
  startBallDrag,
  stopBallDrag,
  openGameWindow,
  getGameWindow,
  getGameWindowGame,
  setGameWindowGame,
  isGameWindow,
  closeGameWindowNow,
  fitGameWindow,
  forgetGameWindowGeometry,
  openFileWindow,
  getFileWindow,
  openTransferWindow,
  getTransferWindow,
  isTransferWindow,
  isTransferWebContents,
  getTransferWindowTarget,
  getTransferWindowPath,
  closeTransferWindow,
  getFileWindowTarget,
  getFileWindowPath,
  isFileWindow,
  snapFileWindowContentSize,
  closeFileWindow,
  openFileEditorWindow,
  openStandaloneFileEditor,
  getFileEditorInfoForWebContents,
  setFileEditorDirty,
  updateFileEditorPath,
  updateFileEditorTarget,
  closeFileEditorsForOwner,
  forgetFileWindowGeometry,
  applyFileWindowAlwaysOnTop,
  listManagedWindows,
  activateManagedWindow,
  destroyManagedWindow,
  broadcast,
  broadcastToFileEditors,
  applyVibrancy,
};
