'use strict';

const fs = require('fs');
const path = require('path');
const { LOG_DIR, EVENT_LOG_FILE, eventLogArchiveFile } = require('./paths');
const { LOG_RETENTION_DAYS } = require('../../shared/constants');
const { isDebug } = require('./debug-mode');

/* 事件日志：**只记录用户及其关联操作的事件**（新增 / 删除 / 修改 / 连接 / 断开 /
   上传 / 下载 / 启动 / 重启 / 终端启动·销毁·复制 / SSH 连接·断开 / 工具调用 …）。
   与主日志（vessel-YYYY-MM-DD.log）**分离**：主日志记技术细节（SSH 探测过程、
   代理、错误栈…），事件日志记「用户做了什么」——两者互不掺杂，便于回溯操作轨迹。

   文件：当天的事件写入固定文件 `vessel-events.log`；跨天时把当天文件归档为
   `vessel-events-YYYY-MM-DD.log`（与主日志同格式的日期后缀）。
   维护规则与主日志一致：按天滚动 + 超过保留期（设置 `logRetentionDays`，默认 7 天）
   的归档文件自动删除（惰性清理：每天首次写事件时执行）。 */

const EVENT_ARCHIVE_RE = /^vessel-events-(\d{4})-(\d{2})-(\d{2})\.log$/;

// 日志保留天数（可由设置覆盖，默认来自 package.json 的 vessel.logRetentionDays）。
let retentionDays = LOG_RETENTION_DAYS;

// 已完成惰性清理的日期（同主日志：每天只清一次）。
let lastPruneDay = '';

function pad2(value) {
  return String(value).padStart(2, '0');
}

/* 本地日期（YYYY-MM-DD）：日志文件名与保留期判断都用本地时区的日期。 */
function dayKey(date) {
  const d = date instanceof Date ? date : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/* 字段序列化：`key=value`，含空格的用双引号包裹；空值字段跳过。 */
function formatFields(fields) {
  if (!fields || typeof fields !== 'object') return '';
  const parts = [];
  for (const key of Object.keys(fields)) {
    const value = fields[key];
    if (value === undefined || value === null || value === '') continue;
    const text = String(value);
    parts.push(`${key}=${/\s/.test(text) ? JSON.stringify(text) : text}`);
  }
  return parts.join(' ');
}

/* 一行事件的完整格式：`<ISO 时间> [event] <类型> <描述> [key=value …]`。 */
function formatEvent(kind, message, fields) {
  const parts = ['[event]', String(kind || 'event')];
  const text = String(message == null ? '' : message).trim();
  if (text) parts.push(text);
  const details = formatFields(fields);
  if (details) parts.push(details);
  return `${new Date().toISOString()} ${parts.join(' ')}\n`;
}

/* 惰性清理：删掉保留期之前的事件日志归档文件（文件名里的日期早于截止日）。
   与主日志的清理规则一致（同样按文件名日期判断、同样每天只清一次）。 */
function pruneOldEventLogs() {
  const today = dayKey();
  if (today === lastPruneDay) return;
  lastPruneDay = today;
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let entries = [];
  try {
    entries = fs.readdirSync(LOG_DIR);
  } catch (err) {
    return;
  }
  for (const name of entries) {
    const match = EVENT_ARCHIVE_RE.exec(name);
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

/* 跨天归档：当天文件里的内容属于「文件最后写入那天」，按 mtime 还原该日期后改名。
   归档后当天的新事件继续写回 vessel-events.log。 */
function rotateIfNeeded() {
  const today = dayKey();
  let stat = null;
  try {
    stat = fs.statSync(EVENT_LOG_FILE);
  } catch (err) {
    return; // 文件还不存在：直接写今天的
  }
  const fileDay = dayKey(new Date(stat.mtimeMs));
  if (fileDay === today) return;
  const target = eventLogArchiveFile(new Date(stat.mtimeMs));
  try {
    fs.renameSync(EVENT_LOG_FILE, target);
  } catch (err) {
    /* ignore */
  }
}

/* 写一条事件：追加到 vessel-events.log；调试模式下同时输出到控制台（同一条只输出一次）。 */
function event(kind, message, fields) {
  const line = formatEvent(kind, message, fields);
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    rotateIfNeeded();
    pruneOldEventLogs();
    fs.appendFileSync(EVENT_LOG_FILE, line, 'utf8');
  } catch (err) {
    /* ignore event write failures */
  }
  if (isDebug()) console.log(line.trimEnd());
  return line;
}

/* 设置日志保留天数（来自设置 logRetentionDays）。 */
function setRetentionDays(days) {
  const value = Number(days);
  if (Number.isFinite(value) && value > 0) retentionDays = value;
}

module.exports = {
  event,
  setRetentionDays,
  EVENT_LOG_FILE,
  EVENT_ARCHIVE_RE,
};
