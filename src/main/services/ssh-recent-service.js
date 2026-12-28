'use strict';

const { SSH_RECENT_FILE } = require('../utils/paths');
const { readJson, writeJson } = require('../utils/json-store');
const { SSH_RECENT_MAX } = require('../../shared/constants');

/* SSH「上次使用」：记录最近连接过的主机别名（去重、越新越靠前、最多 SSH_RECENT_MAX 条），
   永久保存在本地 JSON 文件里（非机密数据）。
   终端头部的 SSH 下拉与终端右键菜单据此把「上次使用」分组排在最前。 */

function read() {
  const data = readJson(SSH_RECENT_FILE, {});
  const entries = data && Array.isArray(data.entries)
    ? data.entries.filter((item) => typeof item === 'string')
    : [];
  // 读取时也按上限截断：旧版本 / 旧数据文件里可能残留超过上限的条目，
  // 仅靠 add() 截断会导致 list() 仍把超出的条目返回给界面。
  return entries.slice(0, SSH_RECENT_MAX);
}

/* 最近使用的主机别名（越新越靠前）。 */
function list() {
  return read();
}

/* 记录一次使用：把别名移到最前（去重），超出上限的丢弃。 */
function add(alias) {
  const name = String(alias || '').trim();
  if (!name) return list();
  const entries = read().filter((item) => item !== name);
  entries.unshift(name);
  const next = entries.slice(0, SSH_RECENT_MAX);
  writeJson(SSH_RECENT_FILE, { entries: next });
  return next;
}

/* 主机从 config 里被删除后，同时清掉「上次使用」里的对应条目。 */
function remove(alias) {
  const name = String(alias || '').trim();
  if (!name) return list();
  const entries = read();
  const next = entries.filter((item) => item !== name);
  if (next.length !== entries.length) writeJson(SSH_RECENT_FILE, { entries: next });
  return next;
}

module.exports = { list, add, remove, SSH_RECENT_FILE };
