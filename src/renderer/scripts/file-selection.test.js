'use strict';

/* file-selection 断言测试：纯 node 运行（用 vm 加载渲染层脚本），不依赖 electron 与第三方包。
 * 运行方式：node src/renderer/scripts/file-selection.test.js
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 渲染层脚本挂在 window 上：用 vm 造一个最小沙箱加载它。
const source = fs.readFileSync(path.join(__dirname, 'file-selection.js'), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'file-selection.js' });
const selection = sandbox.window.ShipsFileSelection;

let assertions = 0;

function eq(actual, expected, label) {
  assertions += 1;
  // vm 沙箱里的数组原型与当前 realm 不同：两边都先转成当前 realm 的数组再比较。
  const left = Array.isArray(actual) ? Array.from(actual) : actual;
  const right = Array.isArray(expected) ? Array.from(expected) : expected;
  assert.deepStrictEqual(left, right, label);
}

/* 目录 + 文件混合的列表（顺序 = 显示顺序）。 */
const ENTRIES = [
  { name: 'dir-a', type: 'dir' },
  { name: 'a.txt', type: 'file' },
  { name: 'dir-b', type: 'dir' },
  { name: 'b.txt', type: 'file' },
  { name: 'c.txt', type: 'file' },
];
const toPath = (entry) => `/remote/${entry.name}`;

/* 只有文件进入可选列表（目录不可选中）。 */
eq(
  selection.filePaths(ENTRIES, toPath),
  ['/remote/a.txt', '/remote/b.txt', '/remote/c.txt'],
  'directories are not selectable'
);

/* 普通单击 = 只选这一条（替换当前选择）。 */
let state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/b.txt', '/remote/c.txt']),
  anchor: '/remote/b.txt',
  path: '/remote/a.txt',
});
eq([...state.selection], ['/remote/a.txt'], 'plain click selects only that row');
eq(state.anchor, '/remote/a.txt', 'plain click moves the anchor');

/* Ctrl / Cmd + 单击 = 增删这一条（保留其它已选）。 */
state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/a.txt']),
  anchor: '/remote/a.txt',
  path: '/remote/c.txt',
  meta: true,
});
eq([...state.selection], ['/remote/a.txt', '/remote/c.txt'], 'ctrl click adds a row');

state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/a.txt', '/remote/c.txt']),
  anchor: '/remote/c.txt',
  path: '/remote/c.txt',
  meta: true,
});
eq([...state.selection], ['/remote/a.txt'], 'ctrl click removes a row');

/* 复选框 = 始终按「增删单条」处理。 */
state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/a.txt']),
  anchor: '/remote/a.txt',
  path: '/remote/b.txt',
  fromCheckbox: true,
});
eq([...state.selection], ['/remote/a.txt', '/remote/b.txt'], 'checkbox adds a row');

state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/a.txt', '/remote/b.txt']),
  anchor: '/remote/b.txt',
  path: '/remote/b.txt',
  fromCheckbox: true,
});
eq([...state.selection], ['/remote/a.txt'], 'checkbox removes a row');

/* Shift + 单击 = 从锚点连选一段（只含文件，目录被跳过）。 */
state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/a.txt']),
  anchor: '/remote/a.txt',
  path: '/remote/c.txt',
  shift: true,
});
eq(
  [...state.selection],
  ['/remote/a.txt', '/remote/b.txt', '/remote/c.txt'],
  'shift click selects the whole range (files only)'
);

/* 反向 Shift（锚点在后面）同样连选。 */
state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(),
  anchor: '/remote/c.txt',
  path: '/remote/a.txt',
  shift: true,
});
eq(
  [...state.selection],
  ['/remote/a.txt', '/remote/b.txt', '/remote/c.txt'],
  'shift click backwards selects the whole range'
);

/* 锚点不在当前列表里（换了目录 / 锚点已失效）→ 退化为「只选这一条」。 */
state = selection.apply({
  paths: selection.filePaths(ENTRIES, toPath),
  selection: new Set(['/remote/old.txt']),
  anchor: '/remote/old.txt',
  path: '/remote/b.txt',
  shift: true,
});
eq([...state.selection], ['/remote/b.txt'], 'stale anchor falls back to a single row');

/* 表头「全选」：全选 / 再点一次取消全选。 */
const files = selection.filePaths(ENTRIES, toPath);
state = selection.toggleAll(files, new Set());
eq([...state.selection], files, 'select all picks every file');
state = selection.toggleAll(files, new Set(files));
eq([...state.selection], [], 'select all again clears the selection');
state = selection.toggleAll(files, new Set(['/remote/a.txt']));
eq([...state.selection], files, 'select all completes a partial selection');
state = selection.toggleAll([], new Set(['/remote/a.txt']));
eq([...state.selection], [], 'select all on an empty list clears the selection');

console.log(`file-selection: ${assertions} assertions passed`);
