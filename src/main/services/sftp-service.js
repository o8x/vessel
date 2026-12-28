'use strict';

// SFTP sessions for the file manager (embedded in the terminal window, and in the
// detached file window). Each session has an id so several connections can live at
// once (one per window). The target is a raw ssh destination token (`user@host`,
// `alias` or `user@alias`): a matching ~/.ssh/config entry wins (host / port / user /
// IdentityFile, per the ssh-manager records), otherwise we fall back to the user in
// the command and the default private key ~/.ssh/id_ed25519. ProxyJump is not
// supported by ssh2 and is reported as such.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { Client } = require('ssh2');
const sshConfig = require('./ssh-config-service');
const sshService = require('./ssh-service');
const credentials = require('./ssh-credentials-service');
const proxyService = require('./proxy-service');
const settings = require('./settings-service');
const logger = require('../utils/logger');
const eventLogger = require('../utils/event-logger');
const { FILE_EDITOR_OPEN_MAX_BYTES, EVENT_KINDS } = require('../../shared/constants');
const { trimIncompleteUtf8 } = require('../utils/utf8');

const READY_TIMEOUT_MS = 12000;
const KEEPALIVE_MS = 15000;
const DEFAULT_DOWNLOAD_DIR = '~/Downloads';
const DEFAULT_IDENTITY = '~/.ssh/id_ed25519';
// 内置编辑器读取上限（与 shared/constants.js 的 FILE_EDITOR_OPEN_MAX_BYTES 一致，128 MiB）。
const EDITOR_READ_MAX_BYTES = FILE_EDITOR_OPEN_MAX_BYTES;
// 内置编辑器读取的分块大小（进度回调粒度）。
const EDITOR_READ_CHUNK_SIZE = 64 * 1024;

// id -> { id, client, sftp, target, resolved, home, closed }
const sessions = new Map();
let counter = 0;

function expandHome(filePath) {
  const value = String(filePath || '');
  if (!value) return value;
  if (value === '~') return os.homedir();
  if (value.startsWith('~/')) return path.join(os.homedir(), value.slice(2));
  return value;
}

function localUsername() {
  try {
    return os.userInfo().username || '';
  } catch (err) {
    return process.env.USER || '';
  }
}

function stripBrackets(host) {
  const value = String(host || '');
  if (value.startsWith('[') && value.endsWith(']')) return value.slice(1, -1);
  return value;
}

/* Raw terminal destination token -> connection fields. */
function resolveTarget(target) {
  const token = String(target || '').trim();
  if (!token) return { error: 'no-target' };
  const at = token.lastIndexOf('@');
  const typedUser = at >= 0 ? token.slice(0, at) : '';
  const hostPart = stripBrackets(at >= 0 ? token.slice(at + 1) : token);
  if (!hostPart) return { error: 'no-target' };

  let entry = null;
  try {
    entry = sshConfig.list().find((host) => host.alias === hostPart || host.hostName === hostPart) || null;
  } catch (err) {
    entry = null;
  }

  if (entry) {
    if (entry.proxyJump) return { error: 'proxyjump', target: token };
    return {
      target: token,
      host: entry.hostName,
      port: Number(entry.port) || 22,
      username: typedUser || entry.user || localUsername(),
      identityFile: entry.identityFile || DEFAULT_IDENTITY,
      alias: entry.alias,
    };
  }

  return {
    target: token,
    host: hostPart,
    port: 22,
    username: typedUser || localUsername(),
    identityFile: DEFAULT_IDENTITY,
    alias: '',
  };
}

/* 已保存的 SSH 密码（按别名 / 目标 token 查找，AES-256-GCM 解密；不存在返回空串）。 */
function savedCredentialPassword(alias) {
  const key = String(alias || '').trim();
  if (!key) return '';
  try {
    return credentials.has(key) ? String(credentials.get(key) || '') : '';
  } catch (err) {
    logger.warn('[sftp] read saved password failed:', (err && err.message) || err);
    return '';
  }
}

/* 文件窗口可以手动填「用户名 / 地址 / 端口 / 密码或密钥」。显式字段优先于
   ssh config；`target` 仍可传别名（保留 ProxyJump 等配置解析）。
   返回统一结构，供连接与会话标识使用。 */
function resolveConnection(input) {
  const request = typeof input === 'string' ? { target: input } : input || {};
  const token = String(request.target || '').trim();

  let base = {};
  if (token) {
    base = resolveTarget(token);
    if (base.error && !(request.host && request.username)) return base;
    if (base.error) base = {};
  }

  const host = stripBrackets(String(request.host || base.host || '').trim());
  if (!host) return { error: 'no-target', target: token };

  const username = String(request.username || base.username || localUsername()).trim();
  const port = Number(request.port) || Number(base.port) || 22;
  let password = typeof request.password === 'string' ? request.password : '';
  let auth =
    request.auth === 'password' || request.auth === 'key'
      ? request.auth
      : password
        ? 'password'
        : '';
  // 与 SSH 连接一致的优先级：未显式指定认证方式时，**先尝试已保存的密码**，没有才用密钥。
  // 显式选了「密钥」则尊重用户选择；显式「密码」但留空时回退到已保存密码。
  const savedPassword = savedCredentialPassword(base.alias) || savedCredentialPassword(token);
  if (auth === 'password') {
    if (!password) password = savedPassword;
  } else if (!auth && savedPassword) {
    auth = 'password';
    password = savedPassword;
  }
  const identityFile =
    auth === 'password' ? '' : String(request.identityFile || base.identityFile || DEFAULT_IDENTITY);
  const target = token || (username ? `${username}@${host}` : host);

  return {
    target,
    host,
    port,
    username,
    auth,
    password: auth === 'password' ? password : '',
    identityFile,
    alias: base.alias || '',
    proxyJump: base.proxyJump || '',
  };
}

function connectionOptions(resolved) {
  const options = {
    host: resolved.host,
    port: resolved.port,
    username: resolved.username || undefined,
    readyTimeout: READY_TIMEOUT_MS,
    keepaliveInterval: KEEPALIVE_MS,
    keepaliveCountMax: 3,
  };
  const agent = sshService.getAgentSocket();
  if (agent) options.agent = agent;
  if (resolved.password) options.password = resolved.password;
  // 密码模式不读私钥（避免 ssh2 先尝试密钥）；密钥模式读显式 / config / 默认私钥。
  const keyPath = resolved.auth === 'password' ? '' : expandHome(resolved.identityFile);
  if (keyPath) {
    try {
      if (fs.existsSync(keyPath)) options.privateKey = fs.readFileSync(keyPath);
    } catch (err) {
      logger.error(`[sftp] read identity file failed (${keyPath}): ${err.message}`);
    }
  }
  return options;
}

function connect(input, ownerId) {
  const resolved = resolveConnection(input);
  if (resolved.error) return Promise.resolve({ ok: false, error: resolved.error, code: resolved.error });

  return new Promise((resolve) => {
    const client = new Client();
    const options = connectionOptions(resolved);
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const cleanup = () => {
      try {
        client.end();
      } catch (err) {
        /* ignore */
      }
      try {
        if (options.sock) options.sock.destroy();
      } catch (err) {
        /* ignore */
      }
    };

    logger.file(
      `[sftp] connecting ${resolved.target} -> ${options.host}:${options.port} ` +
        `user=${options.username || '-'} auth=${resolved.auth || (options.privateKey ? 'key' : 'auto')} ` +
        `key=${options.privateKey ? 'yes' : 'no'} agent=${options.agent ? 'yes' : 'no'}`
    );

    client.on('ready', () => {
      client.sftp((err, sftp) => {
        if (err) {
          cleanup();
          logger.error(`[sftp] subsystem failed (${resolved.target}): ${err.message}`);
          finish({ ok: false, error: err.message, code: 'sftp' });
          return;
        }
        sftp.realpath('.', (rpErr, home) => {
          const homeDir = !rpErr && home ? home : '.';
          const id = `f${Date.now().toString(36)}-${(counter += 1)}`;
          const entry = { id, client, sftp, target: resolved.target, resolved, home: homeDir, closed: false, ownerId: ownerId || null };
          sessions.set(id, entry);
          client.on('close', () => {
            entry.closed = true;
            if (sessions.get(id) === entry) sessions.delete(id);
          });
          logger.file(`[sftp] ready ${id} (${resolved.target}) home=${homeDir}`);
          eventLogger.event(EVENT_KINDS.SFTP_CONNECT, 'sftp connected', {
            session: id,
            target: resolved.target,
            home: homeDir,
          });
          finish({ ok: true, id, home: homeDir, target: resolved.target });
        });
      });
    });

    client.on('error', (err) => {
      cleanup();
      const message = String((err && err.message) || 'error');
      const code = /authentication/i.test(message) ? 'auth' : /timed out|timeout/i.test(message) ? 'timeout' : 'connect';
      logger.error(`[sftp] connection error (${resolved.target}): ${message}`);
      finish({ ok: false, error: message, code });
    });

    (async () => {
      try {
        const socks = await proxyService.resolveSocks(resolved.host, resolved.port);
        if (socks) {
          options.sock = await proxyService.createSocksSocket(socks, resolved.host, resolved.port);
          logger.file(`[sftp] using SOCKS5 ${socks.host}:${socks.port} for ${resolved.host}:${resolved.port}`);
        }
        client.connect(options);
      } catch (err) {
        cleanup();
        finish({ ok: false, error: err.message, code: 'connect' });
      }
    })();
  });
}

function get(id) {
  const entry = sessions.get(id);
  if (!entry || entry.closed) return null;
  return entry;
}

/* 会话的稳定标识（用户名@主机），用于按 ssh 目标关联 cd 历史等本地数据。 */
function sessionKey(id) {
  const entry = get(id);
  if (!entry) return '';
  const resolved = entry.resolved || {};
  const host = String(resolved.host || entry.target || '');
  return resolved.username ? `${resolved.username}@${host}` : host;
}

function close(id) {
  const entry = sessions.get(id);
  if (!entry) return { ok: true };
  entry.closed = true;
  sessions.delete(id);
  try {
    entry.client.end();
  } catch (err) {
    /* ignore */
  }
  logger.file(`[sftp] session closed (${id})`);
  eventLogger.event(EVENT_KINDS.SFTP_DISCONNECT, 'sftp disconnected', {
    session: id,
    target: entry.target || '-',
  });
  return { ok: true };
}

function closeAll() {
  for (const id of Array.from(sessions.keys())) close(id);
}

/* Close every session owned by a window (called when that window is destroyed). */
function closeForOwner(ownerId) {
  if (ownerId == null) return;
  for (const entry of Array.from(sessions.values())) {
    if (entry.ownerId === ownerId) close(entry.id);
  }
}

/* Normalise a user-supplied path to an absolute one (expanding a leading `~`). */
function normalizeRemote(home, input) {
  const value = String(input == null ? '' : input).trim();
  if (!value) return home || '/';
  if (value === '~') return home || '/';
  if (value.startsWith('~/')) return `${home || ''}${value.slice(1)}`;
  if (value.startsWith('/')) return value;
  return `${home || ''}/${value}`;
}

function entryType(attrs) {
  if (!attrs) return 'file';
  if (typeof attrs.isDirectory === 'function' && attrs.isDirectory()) return 'dir';
  if (typeof attrs.isSymbolicLink === 'function' && attrs.isSymbolicLink()) return 'link';
  return 'file';
}

/* 解析软连接指向的目标类型（仅用于区分「指向目录的软连接」和普通软连接）：
   目标目录 → 返回 'dir'，其余 / stat 失败 → 保留 'link'。 */
function followLinkType(sftp, target) {
  return new Promise((resolve) => {
    sftp.stat(target, (err, attrs) => {
      if (err || !attrs) {
        resolve('link');
        return;
      }
      resolve(entryType(attrs) === 'dir' ? 'dir' : 'link');
    });
  });
}

function listDir(id, dir) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected', code: 'not-connected' });
  const requested = normalizeRemote(entry.home, dir);
  const sftp = entry.sftp;
  return new Promise((resolve) => {
    sftp.realpath(requested, (rpErr, real) => {
      const base = !rpErr && real ? real : requested;
      sftp.readdir(base, (err, items) => {
        if (err) {
          const code = err.code === 2 ? 'noDir' : 'listFailed';
          resolve({ ok: false, code, error: err.message });
          return;
        }
        const entries = items.map((item) => {
          const attrs = item.attrs || {};
          const isSymlink = typeof attrs.isSymbolicLink === 'function' && attrs.isSymbolicLink();
          return {
            name: item.filename,
            type: entryType(attrs),
            size: Number(attrs.size) || 0,
            mtime: (Number(attrs.mtime) || 0) * 1000,
            mode: Number(attrs.mode) || 0,
            isSymlink,
          };
        });
        // 软连接默认按 link 返回；指向目录的软连接解析为 dir（保留 isSymlink 供界面标蓝 /
        // 权限列继续显示 l）。只对软连接额外 stat，普通条目无额外开销。
        Promise.all(
          entries.map((entry) => {
            if (!entry.isSymlink || entry.type !== 'link') return null;
            return followLinkType(sftp, path.posix.join(base, entry.name)).then((type) => {
              if (type === 'dir') entry.type = 'dir';
            });
          })
        ).then(() => {
          entries.sort((a, b) => {
            const aDir = a.type === 'dir' ? 0 : 1;
            const bDir = b.type === 'dir' ? 0 : 1;
            if (aDir !== bDir) return aDir - bDir;
            return a.name.localeCompare(b.name);
          });
          const parent = base === '/' ? '/' : path.posix.dirname(base);
          resolve({ ok: true, path: base, parent, home: entry.home, entries });
        });
      });
    });
  });
}

/* 远端路径属性（类型 / 体积）：文件传输窗口判定「文件还是目录」时使用。 */
function stat(id, remotePath) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected', code: 'not-connected' });
  const target = String(remotePath || '');
  if (!target) return Promise.resolve({ ok: false, error: 'no-path' });
  return new Promise((resolve) => {
    entry.sftp.stat(target, (err, attrs) => {
      if (err) {
        resolve({ ok: false, error: err.message, code: 'stat' });
        return;
      }
      resolve({
        ok: true,
        path: target,
        name: path.posix.basename(target),
        type: entryType(attrs),
        size: Number(attrs && attrs.size) || 0,
      });
    });
  });
}

/* 递归创建远端目录（已存在则忽略）：文件传输传目录时按层级建目录。 */
function mkdir(id, remotePath) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const target = String(remotePath || '');
  if (!target || target === '/') return Promise.resolve({ ok: true, path: '/' });
  const parts = target.split('/').filter(Boolean);
  let current = '';
  const steps = parts.map((part) => {
    current = `${current}/${part}`;
    return current;
  });
  return steps.reduce(
    (promise, step) =>
      promise.then((prev) =>
        new Promise((resolve) => {
          entry.sftp.mkdir(step, (err) => {
            if (!err) {
              resolve({ ok: true, path: step });
              return;
            }
            // 已存在时 stat 一下确认（mkdir 对已存在目录会报错）。
            entry.sftp.stat(step, (statErr, attrs) => {
              if (!statErr && attrs) {
                resolve({ ok: true, path: step, existed: true });
                return;
              }
              resolve({ ok: false, error: err.message, code: 'mkdir' });
            });
          });
        })
      ),
    Promise.resolve({ ok: true, path: '/' })
  );
}

/* 下载到指定本地路径（文件传输用：先落到临时目录，再上传到目标主机）。 */
function downloadTo(id, remotePath, localPath, onProgress) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const target = String(remotePath || '');
  if (!target) return Promise.resolve({ ok: false, error: 'no-path' });
  const name = path.posix.basename(target);
  const options = {};
  if (typeof onProgress === 'function') {
    options.step = (transferred, _chunk, total) => onProgress({ direction: 'download', name, transferred, total });
  }
  return new Promise((resolve) => {
    entry.sftp.fastGet(target, localPath, options, (err) => {
      if (err) {
        logger.error(`[sftp] download failed (${target} -> ${localPath}): ${err.message}`);
        resolve({ ok: false, error: err.message });
        return;
      }
      resolve({ ok: true, path: localPath, name });
    });
  });
}

function uniqueLocalPath(baseDir, name) {
  let candidate = path.join(baseDir, name);
  if (!fs.existsSync(candidate)) return candidate;
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let i = 1; i < 1000; i += 1) {
    candidate = path.join(baseDir, `${stem} (${i})${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  return path.join(baseDir, `${stem}-${Date.now()}${ext}`);
}

function downloadDir() {
  const configured = settings.get('sftpDownloadDir') || DEFAULT_DOWNLOAD_DIR;
  const dir = expandHome(configured);
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (err) {
    logger.error(`[sftp] cannot create download dir (${dir}): ${err.message}`);
  }
  return dir;
}

function download(id, remotePath, onProgress) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const target = String(remotePath || '');
  if (!target) return Promise.resolve({ ok: false, error: 'no-path' });
  const name = path.posix.basename(target);
  const localPath = uniqueLocalPath(downloadDir(), name);
  const options = {};
  if (typeof onProgress === 'function') {
    options.step = (transferred, _chunk, total) => onProgress({ direction: 'download', name, transferred, total });
  }
  return new Promise((resolve) => {
    entry.sftp.fastGet(target, localPath, options, (err) => {
      if (err) {
        logger.error(`[sftp] download failed (${target}): ${err.message}`);
        resolve({ ok: false, error: err.message });
        return;
      }
      logger.file(`[sftp] downloaded ${target} -> ${localPath}`);
      eventLogger.event(EVENT_KINDS.FILE_DOWNLOAD, 'download file', {
        remote: target,
        local: localPath,
        target: entry.target || '-',
      });
      resolve({ ok: true, path: localPath, name });
    });
  });
}

/* 新建空的本地草稿文件（scratch-<时间戳>.txt，落在设置里的下载目录，重名自动加序号）。
   供终端内联命令 `\v edit`、CLI `vessel edit` 与托盘「打开编辑器」共用。 */
function createScratchFile() {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const filePath = uniqueLocalPath(downloadDir(), `scratch-${stamp}.txt`);
  fs.writeFileSync(filePath, '', 'utf8');
  return { path: filePath, name: path.basename(filePath) };
}

/* 编辑器「下载到本地」/「从 VS Code 打开」：把当前编辑内容写成本地文件（下载目录，
   重名自动加 ` (n)`），不依赖远端下载。 */
function saveLocalText(name, content) {
  const base = path.basename(String(name || '').trim() || 'untitled.txt');
  const localPath = uniqueLocalPath(downloadDir(), base);
  const data = Buffer.from(String(content == null ? '' : content), 'utf8');
  try {
    fs.writeFileSync(localPath, data);
  } catch (err) {
    logger.error(`[sftp] save local copy failed (${localPath}): ${err.message}`);
    return { ok: false, error: err.message };
  }
  logger.file(`[sftp] saved local copy ${localPath} (${data.length} bytes)`);
  eventLogger.event(EVENT_KINDS.FILE_CREATE, 'save local copy', {
    local: localPath,
    bytes: data.length,
  });
  return { ok: true, path: localPath, name: base };
}

function isDefaultIdentity(file) {
  const value = String(file || '').trim();
  if (!value) return false;
  return expandHome(value) === expandHome(DEFAULT_IDENTITY);
}

function shellQuote(value) {
  const text = String(value);
  if (/^[A-Za-z0-9_@%+=:,./~-]+$/.test(text)) return text;
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

/* Build an scp command to transfer one or more remote files/dirs to the local download
   dir (folder → add -r). Uses the session's resolved connection (port / user / key).
   `remotePaths` may be a single path or an array. */
function transferCommand(id, remotePaths, recursive) {
  const entry = get(id);
  if (!entry) return { ok: false, error: 'not-connected' };
  const list = (Array.isArray(remotePaths) ? remotePaths : [remotePaths])
    .map((item) => String(item || ''))
    .filter(Boolean);
  if (!list.length) return { ok: false, error: 'no-path' };
  const resolved = entry.resolved;
  const parts = ['scp'];
  if (resolved.port && Number(resolved.port) !== 22) parts.push('-P', String(resolved.port));
  if (resolved.identityFile && !isDefaultIdentity(resolved.identityFile)) {
    parts.push('-i', shellQuote(expandHome(resolved.identityFile)));
  }
  if (recursive) parts.push('-r');
  const host = resolved.username ? `${resolved.username}@${resolved.host}` : resolved.host;
  for (const remotePath of list) parts.push(`${host}:${shellQuote(remotePath)}`);
  const target = expandHome(settings.get('sftpDownloadDir') || DEFAULT_DOWNLOAD_DIR);
  parts.push(shellQuote(target));
  return { ok: true, command: parts.join(' ') };
}

/* 上传本地文件到远端目录；`remoteName` 可覆盖目标文件名（本地暂存名可能与原名不同）。 */
function uploadAs(id, localPath, remoteDir, remoteName, onProgress) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const from = String(localPath || '');
  if (!from) return Promise.resolve({ ok: false, error: 'no-file' });
  const name = String(remoteName || path.basename(from));
  const dir = normalizeRemote(entry.home, remoteDir);
  const to = dir === '/' ? `/${name}` : `${dir}/${name}`;
  const options = {};
  if (typeof onProgress === 'function') {
    options.step = (transferred, _chunk, total) => onProgress({ direction: 'upload', name, transferred, total });
  }
  return new Promise((resolve) => {
    entry.sftp.fastPut(from, to, options, (err) => {
      if (err) {
        logger.error(`[sftp] upload failed (${from} -> ${to}): ${err.message}`);
        resolve({ ok: false, error: err.message });
        return;
      }
      logger.file(`[sftp] uploaded ${from} -> ${to}`);
      eventLogger.event(EVENT_KINDS.FILE_UPLOAD, 'upload file', {
        local: from,
        remote: to,
        target: entry.target || '-',
      });
      resolve({ ok: true, name, path: to });
    });
  });
}

function upload(id, localPath, remoteDir, onProgress) {
  const from = String(localPath || '');
  // 本地是目录 → 递归上传（远端逐层建目录）；否则按单个文件上传。
  if (from && isLocalDirectory(from)) {
    return uploadTree(id, from, remoteDir, path.basename(from), onProgress);
  }
  return uploadAs(id, localPath, remoteDir, path.basename(String(localPath || '')), onProgress);
}

/* 本地路径是不是目录（不可读 / 不存在时按文件处理）。 */
function isLocalDirectory(localPath) {
  try {
    return fs.statSync(String(localPath || '')).isDirectory();
  } catch (err) {
    return false;
  }
}

/* 本地目录的文件数与总字节（上传目录时用于进度总量）。 */
function measureLocal(localPath) {
  let files = 0;
  let bytes = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(String(localPath || ''), { withFileTypes: true });
  } catch (err) {
    return { files: 0, bytes: 0 };
  }
  for (const entry of entries) {
    const child = path.join(String(localPath || ''), entry.name);
    if (entry.isDirectory()) {
      const sub = measureLocal(child);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      try {
        bytes += fs.statSync(child).size;
      } catch (err) {
        /* ignore unreadable files */
      }
    }
  }
  return { files, bytes };
}

/* 上传本地**目录**（递归）：远端逐层建目录，文件逐个 fastPut。
   进度按整个目录累计（transferred / total 为目录内所有文件的总字节）。
   返回 { ok, name, path, bytes }。 */
function uploadTree(id, localPath, remoteDir, remoteName, onProgress) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const source = String(localPath || '');
  if (!source) return Promise.resolve({ ok: false, error: 'no-file' });
  const name = String(remoteName || path.basename(source));
  const dir = normalizeRemote(entry.home, remoteDir);
  const target = dir === '/' ? `/${name}` : `${dir.replace(/\/$/, '')}/${name}`;
  const total = measureLocal(source).bytes;
  const stats = { transferred: 0 };
  const report = typeof onProgress === 'function' ? onProgress : null;

  function walk(current, remoteCurrent) {
    let children = [];
    try {
      children = fs.readdirSync(current, { withFileTypes: true });
    } catch (err) {
      return Promise.resolve({ ok: false, error: err.message });
    }
    return children.reduce(
      (promise, child) =>
        promise.then((prev) => {
          if (!prev || !prev.ok) return prev;
          const childPath = path.join(current, child.name);
          const childRemote = `${remoteCurrent.replace(/\/$/, '')}/${child.name}`;
          if (child.isDirectory()) {
            return mkdir(id, childRemote).then((made) => {
              if (!made || !made.ok) return { ok: false, error: (made && made.error) || 'mkdir-failed' };
              return walk(childPath, childRemote);
            });
          }
          if (!child.isFile()) return { ok: true };
          let size = 0;
          try {
            size = fs.statSync(childPath).size;
          } catch (err) {
            size = 0;
          }
          const base = stats.transferred;
          return uploadAs(id, childPath, remoteCurrent, child.name, (progress) => {
            const current2 = Math.min(Number(progress.transferred) || 0, size);
            if (report) {
              report({ direction: 'upload', name: child.name, transferred: base + current2, total });
            }
          }).then((uploaded) => {
            if (!uploaded || !uploaded.ok) {
              return { ok: false, error: (uploaded && uploaded.error) || 'upload-failed', name: child.name };
            }
            stats.transferred = base + size;
            return { ok: true };
          });
        }),
      Promise.resolve({ ok: true })
    );
  }

  return mkdir(id, target)
    .then((made) => {
      if (!made || !made.ok) return { ok: false, error: (made && made.error) || 'mkdir-failed' };
      return walk(source, target);
    })
    .then((result) => {
      if (!result || !result.ok) return result;
      logger.file(`[sftp] uploaded tree ${source} -> ${target} (${stats.transferred} bytes)`);
      eventLogger.event(EVENT_KINDS.FILE_UPLOAD, 'upload directory', {
        local: source,
        remote: target,
        bytes: stats.transferred,
      });
      return { ok: true, name, path: target, bytes: stats.transferred };
    });
}

/* 删除远端文件 / 目录（目录递归删除子项后再 rmdir）。
   返回 { ok, path }；失败时带 error / code。 */
function remove(id, remotePath) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected' });
  const target = String(remotePath || '');
  if (!target || target === '/') return Promise.resolve({ ok: false, error: 'bad-path' });
  const sftp = entry.sftp;

  return new Promise((resolve) => {
    sftp.stat(target, (statErr, attrs) => {
      if (statErr) {
        resolve({ ok: false, error: statErr.message, code: 'stat' });
        return;
      }
      const isDir = typeof attrs.isDirectory === 'function' && attrs.isDirectory();
      if (!isDir) {
        sftp.unlink(target, (unlinkErr) => {
          if (unlinkErr) {
            resolve({ ok: false, error: unlinkErr.message, code: 'unlink' });
            return;
          }
          logger.file(`[sftp] removed ${target}`);
          eventLogger.event(EVENT_KINDS.FILE_DELETE, 'delete file', {
            remote: target,
            type: 'file',
            target: entry.target || '-',
          });
          resolve({ ok: true, path: target });
        });
        return;
      }
      sftp.readdir(target, (readErr, items) => {
        if (readErr) {
          resolve({ ok: false, error: readErr.message, code: 'readdir' });
          return;
        }
        const children = (items || []).map((item) => item.filename);
        children
          .reduce(
            (promise, child) =>
              promise.then((prev) => {
                if (!prev || !prev.ok) return prev;
                return remove(id, `${target.replace(/\/$/, '')}/${child}`).then((res) =>
                  res && res.ok ? { ok: true } : res
                );
              }),
            Promise.resolve({ ok: true })
          )
          .then((result) => {
            if (!result || !result.ok) {
              resolve(result);
              return;
            }
            sftp.rmdir(target, (rmdirErr) => {
              if (rmdirErr) {
                resolve({ ok: false, error: rmdirErr.message, code: 'rmdir' });
                return;
              }
              logger.file(`[sftp] removed dir ${target}`);
              eventLogger.event(EVENT_KINDS.FILE_DELETE, 'delete directory', {
                remote: target,
                type: 'dir',
                target: entry.target || '-',
              });
              resolve({ ok: true, path: target });
            });
          });
      });
    });
  });
}


/* 会话拥有者（open / close 的窗口 webContents id），用于校验编辑器请求来源。 */
function ownerId(id) {
  const entry = get(id);
  return entry ? entry.ownerId : null;
}

/* 「复制引用」：用户名@地址:远端绝对路径（多条按数组返回）。 */
function reference(id, remotePaths) {
  const entry = get(id);
  if (!entry) return { ok: false, error: 'not-connected' };
  const list = (Array.isArray(remotePaths) ? remotePaths : [remotePaths])
    .map((item) => String(item || ''))
    .filter(Boolean);
  if (!list.length) return { ok: false, error: 'no-path' };
  const resolved = entry.resolved || {};
  const host = resolved.username ? `${resolved.username}@${resolved.host}` : String(resolved.host || entry.target || '');
  return { ok: true, references: list.map((item) => `${host}:${item}`) };
}

/* 内置编辑器读取：拒绝目录 / 超过 128MiB 的文件；二进制内容也允许打开，
   但以带 `binary` 标记的有损 UTF-8 文本返回，由渲染层按只读处理。
   `onProgress`（可选）：按已读字节数回调 `{ transferred, total }`，
   供渲染层在打开 / 重新加载远端文件时显示实时进度条。
   `options.maxBytes`（可选）：只读取前 N 字节（超过时按 UTF-8 字符边界截断），
   返回 `truncated: true` 与完整文件大小 `size`。 */
function readText(id, remotePath, onProgress, options) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected', code: 'not-connected' });
  const target = String(remotePath || '');
  if (!target) return Promise.resolve({ ok: false, error: 'no-path' });
  const sftp = entry.sftp;
  const report = typeof onProgress === 'function' ? onProgress : null;
  const opts = options || {};
  const rawLimit = Number(opts.maxBytes);
  const maxBytes = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 0;
  return new Promise((resolve) => {
    sftp.stat(target, (statErr, attrs) => {
      if (statErr) {
        resolve({ ok: false, error: statErr.message, code: 'stat' });
        return;
      }
      if (attrs && typeof attrs.isDirectory === 'function' && attrs.isDirectory()) {
        resolve({ ok: false, error: 'not-a-file', code: 'notAFile' });
        return;
      }
      const size = Number(attrs && attrs.size) || 0;
      if (size > EDITOR_READ_MAX_BYTES) {
        resolve({ ok: false, error: 'too-large', code: 'tooLarge', size });
        return;
      }
      const mtime = (Number(attrs && attrs.mtime) || 0) * 1000;
      const limit = maxBytes > 0 ? Math.min(size, maxBytes) : size;
      const truncated = limit < size;
      // 先回报一次 0 / 本次读取总量：渲染层据此立刻切到确定进度（不必等第一块数据）。
      if (report) report({ transferred: 0, total: limit });
      if (!size) {
        resolve({ ok: true, content: '', size: 0, bytesRead: 0, truncated: false, mtime, binary: false });
        return;
      }
      // 流式读取：按块累计并回报进度（readFile 一次性返回、没有中间进度）。
      const chunks = [];
      let transferred = 0;
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      let stream = null;
      try {
        const streamOptions = { highWaterMark: EDITOR_READ_CHUNK_SIZE };
        if (truncated) {
          streamOptions.start = 0;
          // ssh2 的 end 为闭区间：读前 limit 字节。
          streamOptions.end = limit - 1;
        }
        stream = sftp.createReadStream(target, streamOptions);
      } catch (err) {
        finish({ ok: false, error: err.message, code: 'read' });
        return;
      }
      stream.on('data', (chunk) => {
        // 复制一份：底层复用缓冲区，避免后续读取覆盖已收下的数据。
        let buf = Buffer.isBuffer(chunk) ? Buffer.from(chunk) : Buffer.from(chunk || '');
        if (!buf.length) return;
        const remaining = limit - transferred;
        if (remaining <= 0) return;
        if (buf.length > remaining) buf = buf.subarray(0, remaining);
        chunks.push(buf);
        transferred += buf.length;
        if (report) report({ transferred, total: limit });
      });
      stream.on('error', (err) => {
        finish({ ok: false, error: err.message, code: 'read' });
      });
      stream.on('end', () => {
        let data = Buffer.concat(chunks, transferred);
        if (truncated) data = trimIncompleteUtf8(data);
        const binary = data.subarray(0, 8192).includes(0);
        logger.file(`[sftp] read ${target} (${data.length}${truncated ? ` / ${size}` : ''} bytes)`);
        finish({
          ok: true,
          content: data.toString('utf8'),
          size,
          bytesRead: data.length,
          truncated,
          mtime,
          binary,
        });
      });
    });
  });
}

/* 内置编辑器 Hex 视图读取原始字节：返回 base64（只读、按块收集，拒绝目录 / 超过 128MiB 的文件）。
   `onProgress`（可选）：按已读字节数回调 `{ transferred, total }`，供渲染层在切换 Hex 视图时
   显示实时进度条（与 readText 同一套事件）。 */
function readBytes(id, remotePath, onProgress) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected', code: 'not-connected' });
  const target = String(remotePath || '');
  if (!target) return Promise.resolve({ ok: false, error: 'no-path' });
  const sftp = entry.sftp;
  const report = typeof onProgress === 'function' ? onProgress : null;
  return new Promise((resolve) => {
    sftp.stat(target, (statErr, attrs) => {
      if (statErr) {
        resolve({ ok: false, error: statErr.message, code: 'stat' });
        return;
      }
      if (attrs && typeof attrs.isDirectory === 'function' && attrs.isDirectory()) {
        resolve({ ok: false, error: 'not-a-file', code: 'notAFile' });
        return;
      }
      const size = Number(attrs && attrs.size) || 0;
      if (size > EDITOR_READ_MAX_BYTES) {
        resolve({ ok: false, error: 'too-large', code: 'tooLarge' });
        return;
      }
      if (report) report({ transferred: 0, total: size });
      if (!size) {
        resolve({ ok: true, data: '', size: 0 });
        return;
      }
      const chunks = [];
      let transferred = 0;
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      let stream = null;
      try {
        stream = sftp.createReadStream(target, { highWaterMark: EDITOR_READ_CHUNK_SIZE });
      } catch (err) {
        finish({ ok: false, error: err.message, code: 'read' });
        return;
      }
      stream.on('data', (chunk) => {
        const buf = Buffer.isBuffer(chunk) ? Buffer.from(chunk) : Buffer.from(chunk || '');
        if (!buf.length) return;
        chunks.push(buf);
        transferred += buf.length;
        if (report) report({ transferred, total: size });
      });
      stream.on('error', (err) => {
        finish({ ok: false, error: err.message, code: 'read' });
      });
      stream.on('end', () => {
        const data = Buffer.concat(chunks, transferred);
        if (report) report({ transferred: data.length, total: data.length || size });
        finish({ ok: true, data: data.toString('base64'), size: data.length });
      });
    });
  });
}

/* 内置编辑器保存文本（覆盖写入远端原文件）。 */
function writeText(id, remotePath, content) {
  const entry = get(id);
  if (!entry) return Promise.resolve({ ok: false, error: 'not-connected', code: 'not-connected' });
  const target = String(remotePath || '');
  if (!target.startsWith('/')) return Promise.resolve({ ok: false, error: 'bad-path' });
  const data = Buffer.from(String(content == null ? '' : content), 'utf8');
  return new Promise((resolve) => {
    entry.sftp.writeFile(target, data, (err) => {
      if (err) {
        logger.error(`[sftp] write failed (${target}): ${err.message}`);
        resolve({ ok: false, error: err.message });
        return;
      }
      logger.file(`[sftp] saved ${target} (${data.length} bytes)`);
      eventLogger.event(EVENT_KINDS.FILE_MODIFY, 'save remote file', {
        remote: target,
        bytes: data.length,
        target: entry.target || '-',
      });
      resolve({ ok: true, path: target, bytes: data.length });
    });
  });
}

module.exports = {
  connect,
  get,
  listDir,
  stat,
  mkdir,
  download,
  downloadTo,
  downloadDir,
  uniqueLocalPath,
  upload,
  uploadAs,
  uploadTree,
  remove,
  transferCommand,
  createScratchFile,
  saveLocalText,
  reference,
  readText,
  readBytes,
  writeText,
  ownerId,
  close,
  closeAll,
  closeForOwner,
  sessionKey,
  _resolveTarget: resolveTarget,
  _normalizeRemote: normalizeRemote,
};
