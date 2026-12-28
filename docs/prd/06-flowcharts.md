# 6. 流程图

> Index: [docs/PRD.md](../PRD.md)

### 6.1 总体架构

```mermaid
flowchart LR
  Tray[Tray 图标] -->|点击| WM[window-manager]
  WM --> Main[主面板 index.html]
  WM --> Settings[设置窗口 settings.html]
  WM --> Update[更新窗口 update.html]
  Main <-->|invoke/send/event| IPC[IPC 层]
  Settings <-->|invoke/send/event| IPC
  Update <-->|invoke/event| IPC
  IPC --> SvcSettings[settings-service]
  IPC --> SvcSshConfig[ssh-config-service]
  IPC --> SvcSsh[ssh-service]
  IPC --> SvcUpdater[updater-service]
  SvcSettings --> F1[(settings.json)]
  SvcSshConfig --> F2[~/.ssh/config]
  SvcSsh --> F3[(ssh-detected.json)]
  SvcSsh --> Iterm[iTerm<br/>仅 sshBuiltinTerminal=false]
  SvcSsh --> Remote[远端主机]
```

### 6.2 托盘面板显示流程

```mermaid
flowchart TD
  A[点击托盘图标] --> B{面板可见?}
  B -- 是 --> C[隐藏面板]
  B -- 否 --> D[读取托盘 bounds]
  D --> E[按托盘中心水平居中、位于图标下方]
  E --> F[按工作区夹取坐标]
  F --> G[显示并聚焦面板]
```

### 6.3 SSH 探测时序

```mermaid
sequenceDiagram
  participant U as 用户
  participant R as 渲染层
  participant M as 主进程
  participant H as 远端主机
  U->>R: 点击探测图标
  R->>M: ssh:detect { alias }
  M-->>R: { queued: true }
  M->>M: 按 alias 查 ~/.ssh/config
  M->>H: ssh2 连接并读取 uname + /etc/os-release
  H-->>M: 输出
  M->>M: 归类 macos/linux/windows/bsd/unknown
  M->>M: 写入 ssh-detected.json
  M-->>R: 事件 ssh:detected { alias, os }
  R->>R: 更新系统图标
```

### 6.4 设置变更生命周期

```mermaid
stateDiagram-v2
  [*] --> 读取: 启动读取 settings.json
  读取 --> 应用: 主题/强调色/语言
  应用 --> 修改: 设置窗口 patch
  修改 --> 写盘: settings:set
  写盘 --> 广播: settings:changed
  广播 --> 应用
```

---

### 6.5 文件管理（SFTP）

```mermaid
flowchart TD
  A[点文件夹按钮 / 分离按钮 / SSH 管理 folder 图标] --> B{打开哪个?}
  B -- 内嵌面板（终端窗口） --> C[以当前 ssh 目标连接 sftp:connect]
  B -- 独立文件窗口 --> D[file-window:open<br/>下拉选主机 / 自动连接]
  C --> E[列家目录 sftp:list]
  D --> E
  E --> F[目录树 / 文件列表（含子目录，目录在前）/ 状态栏]
  F --> G[点文件行 → 树滚动定位到其目录]
  F --> G1[点文件行 → 选中该文件（Shift 连选 / Cmd·Ctrl 增删 / 复选框勾选；目录不可选中）]
  F --> G2[双击目录行 → 进入该目录（目录不可选中，单击不导航）]
  F --> G3[双击第一行 .. → 回到上一级目录（根目录除外）]
  F --> H[拖拽 / Cmd / Ctrl + V 粘贴 / 目录树右键「上传」/ 路径行上传图标 → sftp:upload（本地是目录则递归上传，状态栏进度）]
  F --> I[右键文件行 → 下载 sftp:download（状态栏进度）]
  F --> I0[右键文件行 / 目录 → 刷新（重新读取当前目录）]
  F --> I0D[右键文件行 → 删除（先二次确认菜单：删除=trash 图标 / 取消=x 图标）→ sftp:remove（作用于全部选中文件）→ 刷新文件列表]
  F --> I2[右键文件行 → 从 Finder 打开 sftp:open（下载后在文件管理器中定位）]
  F --> I3[右键文件行 → 从 VS Code 打开 sftp:open-vscode（下载后用 VS Code 打开）]
  F --> I3W[右键 .pcap/.pcapng（≤ 4GB） → 从 Wireshark 打开 sftp:open-wireshark（下载后用 Wireshark 打开）]
  F --> I4[右键文件行 / 目录 → 复制路径 sftp:copy-path]
  F --> I5[右键文件行 / 目录 → 复制引用 sftp:copy-reference]
  F --> I6[双击 ≤ 128MiB 的非二进制文件 → 打开内置编辑器（file-editor:open；默认只读预览前 2MiB）]
  F --> I7[双击 > 128MiB 的非二进制文件 → 下载后用 VS Code 打开（sftp:open-vscode）]
  F --> I8[双击已知二进制 / 非文本文件（不论大小） → 下载并在 Finder 中定位 sftp:open]
  F --> N[路径输入框聚焦 → cd 历史下拉 cd-history:list]
  N --> N2[点历史条目 → 浏览器 + 终端 cd（cd-history:add）]
  F --> J[目录树右键「进入该目录」→ 写 cd 到 PTY]
  F --> K[拖动分隔线 / 列宽 → files-layout:set]
  L[终端里切换 / 断开 ssh] --> M[销毁内嵌面板的 sftp:close]
```

### 6.5.1 内置编辑器：自动保存与恢复

```mermaid
flowchart TD
  A[打开文件 file-editor:info / read（默认 maxBytes=2MiB）] --> A1[远端文件：流式读取，file-editor:progress 实时刷新进度条]
  A1 --> A2[读取完成：完整内容则隐藏进度条；前缀预览则保持进度条显示]
  A2 --> P{文件 > 2MiB 且未加载完?}
  P -->|否| B[完整内容 → 查询恢复副本 file-editor:backups]
  P -->|是| P1[只读预览前 2MiB + 进度条保持显示（右侧文字按钮：10MiB / 15MiB / 完整加载）]
  P1 -->|点击 10 / 15MiB / 重新加载| P0[进度条工作中：清空内容区并将编辑器锁为只读]
  P0 --> P2[重置为对应前缀只读预览（失败恢复原内容）] --> P1
  P1 -->|完整加载（≤ 30MiB）| P3[进度条工作中清空内容区并锁为只读 → 重置为完整内容并恢复可编辑（失败恢复原内容）] --> B
  P1 -->|> 30MiB 选择在 VS Code 中打开| P4[打开原始文件：本地直接打开 / 远端下载到下载目录后打开]
  B -->|有副本| C[弹出恢复弹窗：按时间列出 ≤ 5 个版本]
  C -->|恢复所选| D[file-editor:backup-read → 写入编辑器（仍是未保存状态）]
  C -->|忽略并删除| E[file-editor:backup-clear]
  B -->|无副本| F[正常编辑]
  F --> G{有未保存修改?}
  G -->|是，每 30s 且内容有变化| H[file-editor:backup → 本地副本（最多 5 份）]
  G -->|保存 / 另存为 / 重新加载成功| I[file-editor:backup-clear]
  F --> J[关闭窗口]
  J --> K{有未保存修改?}
  K -->|是| L[主进程二次确认：取消 / 不保存退出（删除恢复副本）]
  K -->|否| M[直接关闭]
```

### 6.6 自动更新（electron-updater）

```mermaid
flowchart TD
  A["每次打开主界面 / 设置界面（打包后）"] --> B["静默检查一次"]
  B --> B2["检查期间：设置窗口禁用「检查更新」按钮并显示「检查更新中…」"]
  J[设置→关于→检查更新] --> K["手动 checkForUpdates（每次点击都有反馈）"]
  B --> C{有新版本?}
  K --> C
  C -- 是 --> R["读取 CHANGELOG：截取当前版本 → 最新版段落"]
  R --> D["应用内提示框（更新窗口）：发现 vX，是否下载？（底部渲染更新日志）"]
  C -- 否（手动） --> N[应用内提示框：已是最新]
  C -- 否（静默） --> Z[结束]
  C -- 出错（手动） --> E[应用内提示框：暂时无法检查（附具体原因）]
  D -- 稍后 --> Z
  D -- 下载 --> W["下载窗口（不可关闭）：进度条 + 取消 + 安装按钮 + 更新日志"]
  W --> F{平台?}
  F -- "macOS" --> F1["下载 .pkg（GitHub Release，Node http(s) 流式、可取消）"]
  F -- "Windows" --> F2["electron-updater downloadUpdate"]
  F1 -- 进度 --> W
  F2 -- download-progress --> W
  F1 -- 取消 --> X[中止下载 + 删除半成品：退出本次更新]
  F2 -- 取消 --> X
  F1 --> G[下载完成]
  F2 --> G
  G --> H["安装按钮可用 + 60 秒倒计时"]
  H -- "点安装 / 倒计时到 0" --> I{平台?}
  I -- "macOS" --> I1["打开 PKG 系统安装器 + 退出本程序（安装后 postinstall 自动启动）"]
  I -- "Windows" --> I2[quitAndInstall]
```

---
