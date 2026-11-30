'use strict';

/* WHOIS 查询（主进程）：优先执行系统 whois 命令，没有该命令时回退 RDAP。
   渲染层「IP / 网段与掩码」工具里的「WHOIS 查询」分区调用。 */

const { IPC } = require('../../shared/constants');
const whoisService = require('../services/whois-service');
const logger = require('../utils/logger');

function registerWhoisIpc(ipcMain) {
  ipcMain.handle(IPC.WHOIS_LOOKUP, async (_event, payload) => {
    const ip = payload && payload.ip;
    const result = await whoisService.lookup(ip);
    if (!result.ok) logger.file(`[whois] lookup failed: ${result.error}`);
    return result;
  });
}

module.exports = { registerWhoisIpc };
