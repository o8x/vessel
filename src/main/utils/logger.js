'use strict';

const fs = require('fs');
const path = require('path');
const { LOG_DIR, todayLogFile } = require('./paths');
const { LOG_RETENTION_DAYS } = require('../../shared/constants');
const { isDebug } = require('./debug-mode');
const eventLogger = require('./event-logger');

/* 主日志：**技术细节**日志（SSH 探测过程、代理、错误栈、窗口几何等）。
   用户及其关联操作的事件（新增 / 删除 / 上传 / 连接 / 终端启动 …）另写事件日志
   `vessel-events.log`（见 utils/event-logger.js），两者互不掺杂。 */

const debugEnabled = isDebug();

// 日志保留天数（可由设置覆盖，默认来自 package.json 的 vessel.logRetentionDays）。
let retentionDays = LOG_RETENTION_DAYS;

function stringify(value) {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch (err) {
    return String(value);
  }
}

/* 惰性清理：每天首次写日志时删掉保留期之前的日志文件。
   文件名形如 vessel-YYYY-MM-DD.log，按文件名里的日期判断。 */
let lastPruneDay = '';
function pruneOldLogs() {
  const now = new Date();
  const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (day === lastPruneDay) return;
  lastPruneDay = day;
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let entries = [];
  try {
    entries = fs.readdirSync(LOG_DIR);
  } catch (err) {
    return;
  }
  for (const name of entries) {
    const match = /^(?:ships|vessel)-(\d{4})-(\d{2})-(\d{2})\.log$/.exec(name);
    if (!match) continue;
    const stamp = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00`).getTime();
    if (Number.isFinite(stamp) && stamp < cutoff) {
      try {
        fs.rmSync(path.join(LOG_DIR, name), { force: true });
      } catch (err) {
        /* ignore */
      }
    }
  }
}

// Append one line to today's log file (never touches the console).
function appendLine(args) {
  const line = `${new Date().toISOString()} ${args.map(stringify).join(' ')}\n`;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    pruneOldLogs();
    fs.appendFileSync(todayLogFile(), line, 'utf8');
  } catch (err) {
    /* ignore log write failures */
  }
  return line;
}

// Always appended to today's log file (used for user-requested flows like SSH detection).
// Debug mode mirrors the same line to the console exactly once.
function file(...args) {
  const line = appendLine(args);
  if (debugEnabled) console.log(line.trimEnd());
}

/* 控制台与文件统一格式：`<ISO 时间> [级别] 内容`（file() 的流程日志直接是
   `<ISO 时间> [模块] 内容`），不再出现没有时间戳的 `[vessel] ...` 行。 */
function emit(level, writeConsole, args) {
  const line = appendLine([`[${level}]`, ...args]).trimEnd();
  writeConsole(line);
}

function debug(...args) {
  if (!debugEnabled) return;
  emit('debug', (line) => console.log(line), args);
}

function info(...args) {
  emit('info', (line) => console.log(line), args);
}

function warn(...args) {
  emit('warn', (line) => console.warn(line), args);
}

function error(...args) {
  emit('error', (line) => console.error(line), args);
}

/* 设置日志保留天数（来自设置 logRetentionDays）：主日志与事件日志共用同一保留期。 */
function setRetentionDays(days) {
  const value = Number(days);
  if (Number.isFinite(value) && value > 0) retentionDays = value;
  eventLogger.setRetentionDays(days);
}

module.exports = {
  debug,
  info,
  warn,
  error,
  file,
  isDebug,
  setRetentionDays,
  LOG_DIR,
  todayLogFile,
};

// 向后兼容：logger.DEBUG 仍可读取，但每次访问都返回当前开关状态。
Object.defineProperty(module.exports, 'DEBUG', { get: isDebug, enumerable: true });
