'use strict';

/* WHOIS 查询（主进程）：
   - 优先执行系统 whois 命令：`whois -h whois.apnic.net <IP>`，输出原始文本；
   - 系统没有 whois 命令（或命令执行失败）时，回退到 APNIC 的 RDAP 服务
     `https://rdap.apnic.net/ip/<IP>`，输出格式化后的 JSON。
   渲染层「IP / 网段与掩码」工具里的「WHOIS 查询」分区调用。 */

const net = require('net');
const http = require('http');
const https = require('https');
const { execFile } = require('child_process');
const logger = require('../utils/logger');

// WHOIS 服务器与 RDAP 回退地址。
const WHOIS_SERVER = 'whois.apnic.net';
const RDAP_BASE_URL = 'https://rdap.apnic.net/ip/';
// 超时（ms）：whois 走 43 端口，容易被防火墙拖住，给得比 HTTP 宽松一些。
const WHOIS_TIMEOUT_MS = 15000;
const RDAP_TIMEOUT_MS = 10000;
// RDAP 可能把不属于 APNIC 的地址 302 到对应 RIR（见 rdap.apnic.net → rdap.arin.net）。
const RDAP_MAX_REDIRECTS = 3;
const WHOIS_MAX_BUFFER = 4 * 1024 * 1024;

/* IPv6 的冒号在 URL 路径里合法，保持原样（percent-encode 后部分 RDAP 服务不认）。 */
function encodeIp(ip) {
  return encodeURIComponent(ip).replace(/%3A/gi, ':');
}

function isIpAddress(value) {
  const text = String(value || '').trim();
  if (net.isIPv4(text)) return true;
  // IPv6：去掉 zone id 后再判断
  return net.isIPv6(text.split('%')[0]);
}

/* 代理是可选依赖：拿不到就直连。 */
function proxyAgent(parsed) {
  try {
    // 延迟 require：便于离线逻辑验证时替换该模块。
    const proxyService = require('./proxy-service');
    return Promise.resolve(proxyService.agentForUrl(parsed)).catch(() => null);
  } catch (err) {
    return Promise.resolve(null);
  }
}

/* 执行系统 whois 命令。
   返回 { ok: true, output } / { ok: false, missing: true } / { ok: false, error }。 */
function runWhois(ip) {
  return new Promise((resolve) => {
    execFile(
      'whois',
      ['-h', WHOIS_SERVER, ip],
      { timeout: WHOIS_TIMEOUT_MS, maxBuffer: WHOIS_MAX_BUFFER, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({ ok: true, output: String(stdout || '').trim() });
          return;
        }
        // 系统没有 whois 命令 → 交给调用方回退 RDAP。
        if (error.code === 'ENOENT') {
          resolve({ ok: false, missing: true, error: 'whois command not found' });
          return;
        }
        const out = String(stdout || '').trim();
        // 部分 whois 服务器以非 0 退出码返回，但仍带回了内容。
        if (out) {
          resolve({ ok: true, output: out });
          return;
        }
        const message = error.killed
          ? 'whois timeout'
          : String(stderr || error.message || 'whois failed').trim();
        resolve({ ok: false, error: message });
      }
    );
  });
}

/* GET 一个文本（跟随重定向），供 RDAP 使用。 */
function requestText(url, redirectsLeft) {
  const parsed = new URL(url);
  const mod = parsed.protocol === 'http:' ? http : https;
  return proxyAgent(parsed).then(
    (agent) =>
      new Promise((resolve, reject) => {
        const options = {
          headers: { 'User-Agent': 'Vessel', Accept: 'application/rdap+json, application/json' },
        };
        if (agent) options.agent = agent;
        const req = mod.get(parsed, options, (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            if (redirectsLeft <= 0) {
              reject(new Error('too many redirects'));
              return;
            }
            const next = new URL(res.headers.location, parsed).toString();
            resolve(requestText(next, redirectsLeft - 1));
            return;
          }
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            if (status !== 200) {
              reject(new Error(`HTTP ${status}`));
              return;
            }
            resolve(text);
          });
        });
        req.on('error', reject);
        req.setTimeout(RDAP_TIMEOUT_MS, () => req.destroy(new Error('timeout')));
      })
  );
}

/* RDAP 回退：取 JSON 并格式化（两空格缩进）。 */
async function fetchRdap(ip) {
  const body = await requestText(`${RDAP_BASE_URL}${encodeIp(ip)}`, RDAP_MAX_REDIRECTS);
  let data;
  try {
    data = JSON.parse(body);
  } catch (err) {
    throw new Error('invalid RDAP response');
  }
  return JSON.stringify(data, null, 2);
}

/* 查询入口：返回 { ok, source, server, output?, error? }。
   source：'whois'（系统命令）或 'rdap'（HTTP 回退）。 */
async function lookup(ip) {
  const address = String(ip || '').trim();
  if (!address) return { ok: false, error: 'ip required' };
  if (!isIpAddress(address)) return { ok: false, error: 'invalid ip' };

  const command = await runWhois(address);
  if (command.ok) {
    if (!command.output) return { ok: false, error: 'empty whois response' };
    return { ok: true, source: 'whois', server: WHOIS_SERVER, output: command.output };
  }

  // 没有 whois 命令（或命令失败）→ 回退 RDAP。
  try {
    const output = await fetchRdap(address);
    return {
      ok: true,
      source: 'rdap',
      server: 'rdap.apnic.net',
      reason: command.missing ? 'missing-command' : 'command-failed',
      output,
    };
  } catch (err) {
    logger.file(`[whois] rdap fallback failed for ${address}: ${err.message}`);
    return { ok: false, error: (err && err.message) || String(err) };
  }
}

module.exports = {
  lookup,
  runWhois,
  fetchRdap,
  isIpAddress,
  encodeIp,
  WHOIS_SERVER,
  RDAP_BASE_URL,
  WHOIS_TIMEOUT_MS,
  RDAP_TIMEOUT_MS,
};
