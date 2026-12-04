'use strict';

/* 运行模式判定（开发 / 调试模式）：由「是否打包」决定，无需设置变量：
   - pnpm start / pnpm dev / `electron .` 等未打包运行 = 开发（调试）模式；
   - pkg / .app 等安装后运行 = 生产模式。
   环境变量 VESSEL_DEBUG=1（兼容旧 SHIPS_DEBUG=1）或命令行 --debug 仅作为手动覆盖。
   主日志（logger.js）与事件日志（event-logger.js）共用这一判定，避免两处逻辑漂移。 */
let packaged = true;
try {
  const electron = require('electron');
  if (electron && electron.app && typeof electron.app.isPackaged === 'boolean') {
    packaged = electron.app.isPackaged;
  }
} catch (err) {
  /* 非 Electron 环境（离线脚本）按生产模式处理 */
}

const DEV_MODE = !packaged;
const ENV_DEBUG =
  process.env.VESSEL_DEBUG === '1' || process.env.SHIPS_DEBUG === '1' || process.argv.includes('--debug');

const debugEnabled = DEV_MODE || ENV_DEBUG;

function isDebug() {
  return debugEnabled;
}

module.exports = { isDebug, DEV_MODE, ENV_DEBUG };
