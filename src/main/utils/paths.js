'use strict';

const os = require('os');
const path = require('path');

let DATA_DIR;
try {
  DATA_DIR = require('electron').app.getPath('userData');
} catch (err) {
  DATA_DIR = process.env.VESSEL_DATA_DIR || process.env.SHIPS_DATA_DIR || path.join(os.homedir(), '.vessel');
}
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const SSH_DETECTED_FILE = path.join(DATA_DIR, 'ssh-detected.json');
// SSH 密码加密存储：数据（AES-256-GCM，仅密文）+ 加密密钥（随机 32 字节、0600）。
const SSH_CREDENTIALS_FILE = path.join(DATA_DIR, 'ssh-credentials.json');
const SSH_CREDENTIALS_KEY_FILE = path.join(DATA_DIR, 'ssh-credentials.key');
// 2FA（TOTP）账号：密钥以 AES-256-GCM 加密存储（数据 + 随机密钥，均 0600）。
const TOTP_ACCOUNTS_FILE = path.join(DATA_DIR, 'totp-accounts.json');
const TOTP_ACCOUNTS_KEY_FILE = path.join(DATA_DIR, 'totp-accounts.key');
const MAIN_WINDOW_FILE = path.join(DATA_DIR, 'main-window.json');
const TERMINAL_WINDOW_FILE = path.join(DATA_DIR, 'terminal-window.json');
const FILE_WINDOW_FILE = path.join(DATA_DIR, 'file-window.json');
const GAME_WINDOW_FILE = path.join(DATA_DIR, 'game-window.json');
// 文件传输窗口（穿梭框）的屏幕 / 位置 / 尺寸记忆。
const TRANSFER_WINDOW_FILE = path.join(DATA_DIR, 'transfer-window.json');
const FILE_LAYOUT_FILE = path.join(DATA_DIR, 'file-layout.json');
const FILE_WINDOW_LAYOUT_FILE = path.join(DATA_DIR, 'file-window-layout.json');
// 文件面板按 ssh 目标（用户名@主机）记录最近 cd 到的目录（见 cd-history-service）。
const CD_HISTORY_FILE = path.join(DATA_DIR, 'cd-history.json');
// SSH「上次使用」：最近连接过的主机别名（见 ssh-recent-service）。
const SSH_RECENT_FILE = path.join(DATA_DIR, 'ssh-recent.json');
// 内置编辑器用户配置（字号 / 行号 / 自动换行 / 缩进），独立 JSON 文件。
const EDITOR_SETTINGS_FILE = path.join(DATA_DIR, 'editor-settings.json');
// 内置编辑器的本地恢复副本：每个文件一个 JSON（最多 5 份，见 file-editor-ipc）。
const EDITOR_BACKUP_DIR = path.join(DATA_DIR, 'editor-backups');
// 营养成分 / TDEE 工具保存的商品记录与 TDEE 输入（非机密 JSON）。
const NUTRIENT_FILE = path.join(DATA_DIR, 'nutrient-records.json');
// 日志按天写入 LOG_DIR 下的 vessel-YYYY-MM-DD.log（见 logger.js）。
// macOS 放到 ~/Library/Logs/Vessel：Console.app 的「日志报告」会收录该目录（与 JetBrains/CLion 一致），
// 与用户数据目录分离；其它平台退回应用数据目录下的 logs/。
// 环境变量 VESSEL_LOG_DIR（兼容旧 SHIPS_LOG_DIR）可覆盖目录位置（测试 / 自定义用）。
const LOG_DIR = process.env.VESSEL_LOG_DIR || process.env.SHIPS_LOG_DIR
  ? path.resolve(process.env.VESSEL_LOG_DIR || process.env.SHIPS_LOG_DIR)
  : process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Logs', 'Vessel')
    : path.join(DATA_DIR, 'logs');
const SSH_CONFIG_FILE = process.env.VESSEL_SSH_CONFIG || process.env.SHIPS_SSH_CONFIG || path.join(os.homedir(), '.ssh', 'config');

function pad2(value) {
  return String(value).padStart(2, '0');
}

function logFileForDate(date) {
  const d = date instanceof Date ? date : new Date();
  return path.join(LOG_DIR, `vessel-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.log`);
}

function todayLogFile() {
  return logFileForDate(new Date());
}

/* 事件日志（只记用户及其关联操作的事件，见 utils/event-logger.js）：
   当天的事件写在固定文件 vessel-events.log；跨天时归档为 vessel-events-YYYY-MM-DD.log。
   维护规则与主日志一致（按天滚动 + 保留期内自动删除）。 */
const EVENT_LOG_FILE = path.join(LOG_DIR, 'vessel-events.log');

function eventLogArchiveFile(date) {
  const d = date instanceof Date ? date : new Date();
  return path.join(
    LOG_DIR,
    `vessel-events-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.log`
  );
}

const DATA_FILES = [
  SETTINGS_FILE,
  SSH_DETECTED_FILE,
  SSH_CREDENTIALS_FILE,
  SSH_CREDENTIALS_KEY_FILE,
  TOTP_ACCOUNTS_FILE,
  TOTP_ACCOUNTS_KEY_FILE,
  MAIN_WINDOW_FILE,
  TERMINAL_WINDOW_FILE,
  FILE_WINDOW_FILE,
  GAME_WINDOW_FILE,
  TRANSFER_WINDOW_FILE,
  FILE_LAYOUT_FILE,
  FILE_WINDOW_LAYOUT_FILE,
  CD_HISTORY_FILE,
  SSH_RECENT_FILE,
  NUTRIENT_FILE,
  EDITOR_SETTINGS_FILE,
  EDITOR_BACKUP_DIR,
  LOG_DIR,
];

function describeDataFiles() {
  return DATA_FILES.map((file) => ({ file, dir: path.dirname(file) }));
}

module.exports = {
  DATA_DIR,
  SETTINGS_FILE,
  SSH_DETECTED_FILE,
  SSH_CREDENTIALS_FILE,
  SSH_CREDENTIALS_KEY_FILE,
  TOTP_ACCOUNTS_FILE,
  TOTP_ACCOUNTS_KEY_FILE,
  MAIN_WINDOW_FILE,
  TERMINAL_WINDOW_FILE,
  FILE_WINDOW_FILE,
  GAME_WINDOW_FILE,
  TRANSFER_WINDOW_FILE,
  FILE_LAYOUT_FILE,
  FILE_WINDOW_LAYOUT_FILE,
  CD_HISTORY_FILE,
  SSH_RECENT_FILE,
  NUTRIENT_FILE,
  EDITOR_SETTINGS_FILE,
  EDITOR_BACKUP_DIR,
  LOG_DIR,
  EVENT_LOG_FILE,
  todayLogFile,
  logFileForDate,
  eventLogArchiveFile,
  SSH_CONFIG_FILE,
  DATA_FILES,
  describeDataFiles,
};
