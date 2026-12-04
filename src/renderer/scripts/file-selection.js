'use strict';

/* 文件列表的**多选逻辑**（纯函数，不依赖 DOM）：
   - **目录不可选中**：只有文件进入选择集合（目录行不参与选择 / 范围选择）；
   - 普通单击 = 只选这一条（替换当前选择）；
   - Shift + 单击 = 从锚点连选一段（替换当前选择）；
   - Ctrl / Cmd + 单击 = 增删这一条（保留其它已选）；
   - 点复选框 = 始终按「增删单条」处理（勾上 / 取消勾选）；
   - 表头「全选」= 选中当前目录下全部文件。

   file-manager.js（界面）与 file-selection.test.js（断言测试）共用这一份实现。 */
window.ShipsFileSelection = (function createFileSelection() {
  /* 当前目录下、按显示顺序排列的**文件**路径（目录被排除）。 */
  function filePaths(entries, toPath) {
    const list = [];
    for (const entry of entries || []) {
      if (!entry || entry.type === 'dir') continue;
      list.push(toPath(entry));
    }
    return list;
  }

  /* 按一次交互算出新的选择状态。
     opts = { paths, selection, anchor, path, shift, meta, fromCheckbox }
     返回 { selection: Set<string>, anchor: string } */
  function apply(opts) {
    const options = opts || {};
    const paths = options.paths || [];
    const path = options.path;
    const anchor = options.anchor || '';
    const selection = new Set(options.selection || []);

    // Shift：从锚点连选一段（锚点不在当前列表里时退化为「只选这一条」）。
    if (options.shift && anchor) {
      const i = paths.indexOf(anchor);
      const j = paths.indexOf(path);
      if (i >= 0 && j >= 0) {
        const lo = i <= j ? i : j;
        const hi = i <= j ? j : i;
        return { selection: new Set(paths.slice(lo, hi + 1)), anchor };
      }
      return { selection: new Set([path]), anchor: path };
    }

    // 复选框 / Ctrl / Cmd：增删这一条。
    if (options.fromCheckbox || options.meta) {
      if (selection.has(path)) selection.delete(path);
      else selection.add(path);
      return { selection, anchor: path };
    }

    // 普通单击：只选这一条。
    return { selection: new Set([path]), anchor: path };
  }

  /* 表头「全选」：全部文件已选 → 取消全选；否则全选。 */
  function toggleAll(paths, selection) {
    const list = paths || [];
    if (!list.length) return { selection: new Set(), anchor: '' };
    const allSelected = list.every((item) => selection && selection.has(item));
    if (allSelected) return { selection: new Set(), anchor: '' };
    return { selection: new Set(list), anchor: list[0] };
  }

  return { filePaths, apply, toggleAll };
})();
