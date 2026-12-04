'use strict';

/* event-logger 断言测试：纯 node 运行，不依赖 electron 与第三方包。
 * 运行方式：node src/main/utils/event-logger.test.js
 * 测试用临时目录作为日志目录（VESSEL_LOG_DIR），不碰用户真实的日志目录。 */

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vessel-event-log-'));
process.env.VESSEL_LOG_DIR = LOG_DIR;

const eventLogger = require('./event-logger');
const { todayLogFile } = require('./paths');

let assertions = 0;

function eq(actual, expected, label) {
  assertions += 1;
  assert.deepStrictEqual(actual, expected, label);
}

function ok(value, label) {
  assertions += 1;
  assert.ok(value, label);
}

function dayKey(date) {
  const d = date instanceof Date ? date : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const EVENT_FILE = path.join(LOG_DIR, 'vessel-events.log');

/* 1. 事件写入 vessel-events.log，格式为 `<ISO 时间> [event] <类型> <描述> key=value`。 */
eventLogger.event('file.delete', 'delete file', { remote: '/tmp/a.txt', count: 1 });
let content = fs.readFileSync(EVENT_FILE, 'utf8');
ok(content.includes('[event] file.delete delete file'), 'event line has kind and message');
ok(content.includes('remote=/tmp/a.txt'), 'event line carries fields');
ok(content.includes('count=1'), 'event line carries numeric fields');
ok(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z \[event\]/.test(content.trim()), 'event line starts with an ISO timestamp');

/* 2. 含空格的字段用引号包裹；空值字段被跳过。 */
eventLogger.event('ssh.connect', 'ssh connect', { alias: 'my host', port: 22, note: '', skip: null });
content = fs.readFileSync(EVENT_FILE, 'utf8');
ok(content.includes('alias="my host"'), 'fields with spaces are quoted');
ok(!content.includes('note='), 'empty fields are skipped');
ok(!content.includes('skip='), 'null fields are skipped');

/* 3. 跨天归档：把当天文件的修改时间改成昨天，再写一条 → 昨天归档为
 *    vessel-events-YYYY-MM-DD.log，当天重新生成 vessel-events.log。 */
const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
fs.utimesSync(EVENT_FILE, yesterday, yesterday);
eventLogger.event('app.start', 'restarted');
const archive = path.join(LOG_DIR, `vessel-events-${dayKey(yesterday)}.log`);
ok(fs.existsSync(archive), 'the previous day is archived');
ok(fs.readFileSync(archive, 'utf8').includes('[event] file.delete'), 'archived file keeps its events');
ok(fs.readFileSync(EVENT_FILE, 'utf8').includes('[event] app.start'), 'the current day file is recreated');

/* 4. 保留期清理（与主日志一致：每天首次写事件时清一次，因此在独立进程里验证）：
 *    超过保留天数的归档文件会被删除，保留期内的保留。 */
const PRUNE_SCRIPT = `
const fs = require('fs');
const path = require('path');
const dir = process.env.VESSEL_LOG_DIR;
const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
const pad = (n) => String(n).padStart(2, '0');
const name = 'vessel-events-' + old.getFullYear() + '-' + pad(old.getMonth() + 1) + '-' + pad(old.getDate()) + '.log';
fs.writeFileSync(path.join(dir, name), 'old event\\n');
const eventLogger = require(process.env.VESSEL_EVENT_LOGGER);
eventLogger.setRetentionDays(Number(process.env.VESSEL_TEST_RETENTION || 7));
eventLogger.event('app.quit', 'quitting');
process.stdout.write(fs.existsSync(path.join(dir, name)) ? 'kept' : 'removed');
`;

function pruneInChild(retentionDays) {
  return execFileSync(process.execPath, ['-e', PRUNE_SCRIPT], {
    env: {
      ...process.env,
      VESSEL_LOG_DIR: LOG_DIR,
      VESSEL_EVENT_LOGGER: path.join(__dirname, 'event-logger.js'),
      VESSEL_TEST_RETENTION: String(retentionDays),
    },
    encoding: 'utf8',
  });
}

eq(pruneInChild(7), 'removed', 'archives older than the retention period are removed');
eq(pruneInChild(60), 'kept', 'archives within a longer retention period are kept');

/* 5. 事件只进事件日志文件，不影响主日志。 */
ok(!fs.existsSync(todayLogFile()), 'the main log file is not created by events');

fs.rmSync(LOG_DIR, { recursive: true, force: true });
console.log(`event-logger: ${assertions} assertions passed`);
