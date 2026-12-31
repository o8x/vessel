# 更新日志

> 记录面向用户的功能变化，技术细节不在此展开。

## v6.19.0 - 2026-12-31

### 新增

- Merge password length and class type rows and dropdown options
- Heading to nutrient input section
- Remove recommended foreground and set list item height to 40px
- Combine random string options row and add password multi-select
- Adjust ID generator options and 2FA heading
- Remove alpha formats and align color format labels
- Move ID generator to right column and remove batch buttons
- Refine color converter contrast layout and foreground sync
- Replace random color with copy RGB and fix button widths
- Remove regex explanation feature
- Remove regex replace feature and use fill layout
- Move regex flags to toggle buttons and remove clear/copy buttons
- Make subnet count an independent module on the right column
- Refine code preview options layout and hover download button
- Use single-column label-input rows in unit converter
- File drag support to hash tool and editor
- Resize main window to 800x550 and adapt tool layouts
- Show QR and Data Matrix in text tools result panel

### 修复

- Restore random color button alongside copy buttons
- Align regex flags field with pattern input
- Prevent unit conversion drift on blur
- Remove Kbps from unit converter
- Default both code borders to 2
- Hide image code options when input is empty
- Keep normal header and non-scrollable full-height layout in text tools
- Persist dragged terminal position during mini zoom

## v6.18.0 - 2026-12-29

### 新增

- Redesign text tools with combined codecs and highlighted result editor
- Merge preview actions into editor progress bar
- Decouple hex font size and adjust file manager typography
- Preview large files before full editor load
- Persist editor settings and improve word wrap
- Show loading progress while switching to hex view
- Highlight symlink directories and soften selected row background
- Apply temporary mini mode on terminal titlebar double-click

### 修复

- Disable terminal context menu in mini zoom and lower min size to 260x150
- Route Cmd +/- to editor font size and lock page zoom
- Match hex view icon stroke width to other icons
- Refit terminal after double-click mini zoom
- Enforce ssh recent host limit and lower max to 3
- Enlarge file list text and icons and strengthen dark hover

## v6.17.0 - 2026-12-25

### 新增

- Restyle terminal search as floating panel
- Open editor item to tray menu
- Hex view and visible scrollbars to built-in editor
- Toggle terminal fullscreen via green traffic light
- Toggle terminal window between minimum and current size on title double-click

## v6.16.0 - 2026-12-04

### 新增

- Multi-select in the file manager and split user events into a separate log
- Ssh recent hosts, saved password autofill and remote file delete
- WHOIS lookup section below DNS query in the IP tool
- Chinaz IP lookup link to geolocation shortcuts

## v6.15.1 - 2026-11-26

### 修复

- Keep the terminal ball on its original desktop when toggled from another desktop

## v6.15.0 - 2026-11-26

### 新增

- Open files up to 20M in the built-in editor and skip known binary formats
- Move duplicate session into the window submenu and rename it
- Show a live progress bar when opening remote files in the built-in editor
- Fuzzy search to vess json
- Jq-style filters in vess json
- Group the terminal window menu and add duplicate terminal
- Change terminal transparency defaults and apply them to panels
- Colorize vess json output like jq
- Markdown image export dialog with options

## v6.14.0 - 2026-11-21

### 新增

- Vess restart and check-update commands
- Vess main to open the main window
- Vess upgrade to reinstall the CLI
- Vess json with files, text and stdin
- Per-command CLI help and remove examples from usage
- Merge 2FA into the IDs and passwords tool
- Id command with random and password generation
- Improve CLI, editor recovery, markdown export and tool UX
- Merge text tools into the encoding tool and overhaul the CLI
- Enhance the built-in editor and add vessel edit
- Regex tester, color converter and ID/password generator tools
- Close the terminal search bar with Esc
- DNS record lookup to the IP tool
- Sha384, sha512, crc32, fnv and xxhash/cityhash to the hash tool
- Text processing tool
- Unfocused transparency setting for the terminal window

### 修复

- Restore accent bar on compact section labels
- Flatten the regex tool into a single content flow
- Flatten nested tool section headings
- Compact the text tools layout
- Show 2FA section at the top of the IDs tool
- Hide color tool hint text
- Place color actions under the input field
- Discard recovery copies when quitting without saving
- Copy markdown image via ClipboardItem on Electron 44
- Repair color contrast layout and remove duplicate color headings

## v6.13.0 - 2026-11-19

### 新增

- CLI vessel 命令支持 
- 调整嵌入式面板布局

## v6.12.0 - 2026-11-18

### 新增

- Embedded file transfer panel to terminal
- Dedupe quick connect, refine tray menu and normalize ssh labels
- Refine inline command usage and save local files via the built-in editor
- Show ssh connection in centered terminal title and add inline \v commands

## v6.11.0 - 2026-11-17

### 新增

- Download folder setting, two-stage transfer progress, and tray settings entry

## v6.10.0 - 2026-11-17

### 新增

- Terminal file transfer menu item and editor find/replace
- Give file, transfer and editor windows a dedicated modal title bar
- Use modal hidden-inset title bars for file, transfer and editor windows
- Refine tray menu, ssh dropdown sizes and file tree double-click handling
- Polish transfer window layout, ssh dropdown sizing and split snapping
- Rework transfer window with folder tree, sync toggle and dedicated icon
- Pin terminal windows by default so they do not shrink into a ball
- Dual-pane file transfer window with sync and shuttle transfer
- Rebuild tray menu with terminal, ssh hosts and tool shortcuts
- Release download button to update window and tighten padding

### 修复

- Set modal title bar left padding to 85px
- Increase modal title bar left padding to clear traffic lights
- Unify row and control heights in file windows
- Match ssh dropdown trigger height with connection inputs
- Match ssh dropdown row height with path row in file windows
- Use 32px ssh dropdown trigger and 25px items in file windows

## v6.9.0 - 2026-11-12

### 新增

- Toggle terminal window to 1024x768 on title bar double click
- Hide terminal header SSH, iTerm and files icons
- Show loading spinner on file tree folders while loading

### 修复

- Keep terminal context menu off the window edges
- Refine terminal search panel to icon buttons and full-width input

## v6.8.0 - 2026-11-11

### 新增

- Terminal search with Command+F and context menu

## v6.7.0 - 2026-11-11

### 新增

- Open file-manager folder in a new terminal

### 修复

- Follow app theme in the detached file window

## v6.6.1 - 2026-11-10

### 修复

- Prefer saved SSH password for SFTP connections

## v6.6.0 - 2026-11-10

### 新增

- Highlight the cursor line in the active terminal
- Toggle split layout to terminal context menu
- Terminal split toggle to header
- Restart app to tray menu
- In-window terminal split panes

### 修复

- Narrow terminal line-number gutter to two digits
- Keep line numbers on the leftmost pane after split
- Restore random terminal ball icon on new windows
- Use distinct new-window icon in terminal header
- Keep quick connect open on window blur

## v6.5.1 - 2026-11-09

### 修复

- Size update window by content type

## v6.5.0 - 2026-11-09

### 新增

- Official WHOIS and ping lookup links
- Local address lookup to IP/subnet tool
- Restore radix conversion alongside unit conversion

## v6.4.0 - 2026-11-07

### 新增

- Split data and logs into separate settings sections

### 修复

- Show update check failure reason and shrink prompt window

## v6.3.0 - 2026-11-07

### 新增

- Vessel://open/terminal protocol
- Icons to file manager context menus
- Rework terminal shortcut and context menu
- Window management settings
- Replace radix tool with unit conversion
- SSH quick connect that opens a new terminal

### 修复

- Re-record terminal space after bringing it to front

## v6.2.0 - 2026-11-04

### 新增

- Show changelog in update window and add release notes automation

## v6.1.1 - 2026-11-03

### 修复

- 网段拆分结果改为每行一个，长列表更易阅读。
- 完善 IPv6 地址展开 / 压缩的补零显示，并正确隐藏当前不可用的协议区块。

## v6.1.0 - 2026-11-03

### 新增

- 子网计算支持 IPv6 地址的展开 / 压缩、完整 IPv6 子网计算与按数量拆分。

## v6.0.0 - 2026-11-02

### 新增

- 拖入终端窗口的文件 / 文件夹路径可直接插入终端。
- 打开主界面或设置窗口时自动检查更新。
- 支持终端背景透明、终端右键菜单。

### 修复

- 终端窗口不再始终置顶。
- 「网络测试」功能已移除。

## v5.5.0 - 2026-10-28

### 新增

- 文件管理支持粘贴本地文件。
- 8M 以内的文件可直接在内置编辑器打开，二进制文件以只读方式处理。
- 非文本文件支持仅下载，并可用 Wireshark 打开抓包文件。
- 编辑器新增「从 VS Code 打开」「下载到本地」按钮，并支持 8–128M 文件改用 VS Code 打开。

### 修复

- 编辑器工具栏占满宽度，保存状态移至底部状态栏。
- 文件列表单元格与表头补充水平留白。
- 父目录需双击进入。

## v5.0.0 - 2026-10-26

### 新增

- 文件管理显示目录，支持内嵌编辑器与更顺畅的文件操作。
- 终端窗口支持背景透明度与右键菜单。

### 变更

- 移除悬浮球模式。
