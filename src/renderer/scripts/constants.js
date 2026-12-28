'use strict';

window.ShipsConstants = {
  // ssh 退出标记（需与 src/shared/constants.js 的 SSH_EXIT_MARKER 保持一致）。
  SSH_EXIT_MARKER: '\u001b]777;VesselSshExit\u0007',
  // ssh 退出标记的 shell 片段；从 shell 回显中删除，避免在前台显示。
  SSH_EXIT_MARKER_COMMAND: "; printf '\\033]777;VesselSshExit\\007'",
  FALLBACK_VERSION: '0.0.0',
  COPY_FEEDBACK_MS: 1200,
  // 终端字号范围（Cmd +/- 与 设置 → 终端 共用）。
  TERMINAL_FONT_MIN: 8,
  TERMINAL_FONT_MAX: 64,
  TERMINAL_FONT_DEFAULT: 14,
  // 终端窗口背景透明度（0 = 不透明，100 = 完全透明）：
  // 聚焦时用 TERMINAL_OPACITY_DEFAULT，失焦时自动切到 TERMINAL_BLUR_OPACITY_DEFAULT。
  TERMINAL_OPACITY_DEFAULT: 10,
  TERMINAL_BLUR_OPACITY_DEFAULT: 80,
  // 聚焦 / 失焦切换底色透明度时的淡入淡出时长（毫秒）。
  TERMINAL_OPACITY_FADE_MS: 150,
  // 终端窗口标题栏：字号 = 终端字号（完全一致，不再夹取）；
  // 高度按字号线性映射（字号 × 1.6），仅保留下限，避免小字号时压扁红绿灯。
  TERMINAL_HEADER_HEIGHT_RATIO: 1.6,
  TERMINAL_HEADER_HEIGHT_MIN: 16,
  // 历史值（保留兼容，已不再用于夹取字号 / 高度上限）。
  TERMINAL_HEADER_FONT_MIN: 10,
  TERMINAL_HEADER_FONT_MAX: 20,
  TERMINAL_HEADER_HEIGHT_MAX: 32,
  // 双击标题栏缩到最小窗口期间的临时终端字号（仅本次临时显示，不写回设置）。
  TERMINAL_ZOOM_MINI_FONT_SIZE: 12,
  // 内嵌文件面板（文件管理 / 文件传输）的「设计基准字号」：面板里的 px 布局值
  // （目录树宽、各列列宽、目录树缩进等）都是按这个字号设计的；
  // 终端字号变化时按「实际字号 ÷ 基准字号」等比换算，放大后比例不变。
  FILE_PANEL_BASE_FONT_SIZE: 12,
  // 终端字号变化事件：terminal.js 在改写 CSS 变量后派发，内嵌面板据此重算布局。
  FONT_SIZE_EVENT: 'vessel:font-size',
  // 终端查找（@xterm/addon-search）：高亮配色由当前主题强调色（--color-accent）压深得到，
  // 以下为压深比例（0 = 原色，1 = 全黑）。
  TERMINAL_SEARCH_MATCH_DARKEN: 0.45,
  TERMINAL_SEARCH_ACTIVE_DARKEN: 0.25,
  TERMINAL_SEARCH_BORDER_DARKEN: 0.6,
  // 多行查找时最多标记的命中数量（与 @xterm/addon-search 默认 highlightLimit 一致）。
  TERMINAL_SEARCH_HIGHLIGHT_LIMIT: 1000,
  // 终端查找关键词写回 settings.json 的防抖时长（毫秒）。
  TERMINAL_SEARCH_PERSIST_MS: 400,
  // 终端查找：输入后自动执行查找的延迟（毫秒）。
  TERMINAL_SEARCH_DEBOUNCE_MS: 100,
  // 终端右键菜单与窗口边缘的最小间距（px，避免菜单贴边）。
  TERMINAL_MENU_EDGE_MARGIN: 10,
  // 工具标题收起动画期间先锁住内容滚动，动画完成后再滚动内容。
  HEADER_COLLAPSE_LOCK_MS: 190,
  // Liquid Glass 表面透明度：glassOpacity(0–100，越大越透明) 映射到表面填充 alpha。
  // base = (100 - glassOpacity)/100 * GLASS_MAX_ALPHA，默认 80 → 0.08（现有观感）。
  GLASS_DEFAULT_OPACITY: 80,
  GLASS_MAX_ALPHA: 0.4,
  // 文件管理状态栏：所有提示的保留时长（到点惰性清除）。
  FILE_STATUS_TTL_MS: 30000,
  // 内置编辑器体积策略（与 shared/constants.js 的同名常量保持一致）：
  // ≤ 128MiB 用内置编辑器打开，> 128MiB 默认下载后用 VS Code 打开；
  // 编辑器默认只读预览前 3MiB，可切换到 10 / 15MiB 预览；≤ 30MiB 可完整加载编辑，> 30MiB 改为在 VS Code 中打开。
  FILE_EDITOR_OPEN_MAX_BYTES: 128 * 1024 * 1024,
  FILE_EDITOR_FULL_LOAD_MAX_BYTES: 30 * 1024 * 1024,
  FILE_EDITOR_PREVIEW_BYTES: 3 * 1024 * 1024,
  FILE_EDITOR_PREVIEW_10M_BYTES: 10 * 1024 * 1024,
  FILE_EDITOR_PREVIEW_15M_BYTES: 15 * 1024 * 1024,
  // Hex 视图：每行字节数 / 分组字节数 / 编辑区字体行高倍率（与 CSS line-height 一致）。
  HEX_VIEW_BYTES_PER_ROW: 16,
  HEX_VIEW_GROUP_SIZE: 8,
  // Hex 视图切换时异步分块转换的块大小：避免大文件一次性编码 / 解码阻塞界面。
  HEX_DECODE_CHUNK_CHARS: 1024 * 1024, // base64 字符数（必须为 4 的倍数）
  HEX_TEXT_ENCODE_CHUNK_CHARS: 512 * 1024, // 文本字符数
  // 内置编辑器：有未保存修改时，每隔该时长在本地保存一份恢复副本（仅保留最近 5 份）。
  EDITOR_BACKUP_INTERVAL_MS: 30000,
  // 内置编辑器用户配置（<数据目录>/editor-settings.json）默认值与字号范围。
  EDITOR_FONT_MIN: 10,
  EDITOR_FONT_MAX: 28,
  EDITOR_FONT_DEFAULT: 13,
  // Hex 视图独立字号：默认 / 重置基准为 15px，不与文本编辑器字号同步。
  EDITOR_HEX_FONT_DEFAULT: 15,
  EDITOR_DEFAULTS: Object.freeze({
    fontSize: 13,
    hexFontSize: 15,
    lineNumbers: true,
    wordWrap: true,
    tabSize: 2,
  }),
  // 编辑器调整字号后标题栏临时显示字号的时长（毫秒）。
  EDITOR_FONT_HINT_MS: 900,
  // 已知非文本 / 二进制类型：无论体积多大都**不**在内置编辑器里打开（直接下载到本地、
  // 在系统文件管理器中定位），也不允许用 VS Code 打开。
  NON_TEXT_EXTENSIONS: [
    // 图片 / 设计稿
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'icns', 'cur', 'tif', 'tiff',
    'heic', 'avif', 'raw', 'cr2', 'nef', 'arw', 'dng', 'psd', 'psb', 'ai', 'sketch', 'fig', 'xcf',
    // 文档（Word / Excel / PPT / PDF / 电子书等）
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf',
    'pages', 'numbers', 'key', 'epub', 'mobi', 'azw', 'azw3', 'djvu', 'chm', 'one', 'vsd', 'vsdx',
    // 音视频
    'mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus', 'ape', 'aiff', 'wma',
    'mp4', 'mov', 'mkv', 'avi', 'webm', 'mpg', 'mpeg', 'm4v', '3gp', 'm2ts', 'vob', 'flv', 'wmv',
    'f4v', 'rm', 'rmvb', 'asf', 'mxf', 'ogv', 'dv',
    // 压缩 / 镜像 / 虚拟磁盘
    'zip', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'tar', '7z', 'rar', 'dmg', 'iso', 'img',
    'vmdk', 'vdi', 'qcow2', 'ova', 'ovf',
    // 其它压缩格式（lz4 / lzma 等）与磁盘 / 镜像容器
    'lz4', 'lzma', 'lz', 'lzo', 'br', 'sz', 'rz', 'zstd', 'tlz', 'tbz', 'tbz2', 'txz', 'tzst',
    'cpio', 'arj', 'cab', 'arc', 'ace', 'zoo', 'lha', 'lzh', 'sit', 'wim', 'esd', 'swm',
    'vhd', 'vhdx', 'qcow', 'sparseimage', 'udf', 'squashfs', 'erofs', 'romfs', 'cramfs', 'jffs2',
    'appimage', 'snap', 'flatpak',
    // 可执行 / 二进制 / 包
    'exe', 'dll', 'so', 'dylib', 'bin', 'app', 'pkg', 'deb', 'rpm', 'msi', 'msix', 'appx',
    'apk', 'xapk', 'ipa', 'jar', 'war', 'ear', 'class', 'dex', 'pyc', 'pyo', 'o', 'a', 'lib',
    'obj', 'ko', 'wasm', 'crx', 'xpi', 'vsix',
    'nupkg', 'whl', 'gem', 'egg', 'pyz', 'pyd', 'rlib', 'rmeta', 'pch', 'gch', 'lo', 'la',
    'elf', 'axf', 'uf2', 'msixbundle', 'appxbundle', 'bundle', 'pak', 'pck',
    // 数据 / 数据库 / 抓包 / 3D / 模型
    'db', 'sqlite', 'sqlite3', 'mdb', 'dat', 'pcap', 'pcapng',
    'accdb', 'frm', 'dbf', 'sav', 'sas7bdat', 'rdata', 'rds', 'bson', 'msgpack', 'cbor',
    'feather', 'parquet', 'arrow', 'orc', 'avro', 'pickle', 'pkl', 'npy', 'npz', 'pt', 'pth',
    'pb', 'onnx', 'tflite', 'safetensors', 'gguf', 'ggml', 'ckpt', 'weights', 'caffemodel',
    'h5', 'hdf5', 'mat', 'nii', 'dcm',
    'blend', '3ds', 'stl', 'glb', 'gltf', 'fbx', 'usdz', 'usdc', '3mf',
    // 字体
    'ttf', 'ttc', 'otf', 'woff', 'woff2', 'eot',
  ],
  // 右键「从 Wireshark 打开」：仅 pcap / pcapng 且体积不超过 4GB。
  WIRESHARK_EXTENSIONS: ['pcap', 'pcapng'],
  WIRESHARK_MAX_BYTES: 4 * 1024 * 1024 * 1024,
  DEBOUNCE_MS: 120,
  // 事件日志（vessel-events.log）的事件类型：与 src/shared/constants.js 的 EVENT_KINDS 一致，
  // 渲染层只用到「工具调用」这一类（上报给主进程写入事件日志）。
  EVENT_KINDS: {
    TOOL_CALL: 'tool.call',
    SSH_DISCONNECT: 'ssh.disconnect',
  },
  // 游戏列表分批渲染：每批 tile 数量（几千个 ROM 时避免一次性建满 DOM）。
  GAME_TILE_CHUNK_SIZE: 120,
  // 占位封面文字：忽略括号内容，取前两个有效单词；连接字符不计入长度；
  // 汉字按 2 个单位、其它字母 / 数字按 1 个单位，上限 16 个单位（= 8 个汉字）。
  GAME_COVER_LABEL_WORDS: 2,
  GAME_COVER_LABEL_MAX_UNITS: 16,
  GAME_COVER_HAN_UNITS: 2,
  ACCENT_PRESETS: ['#2e6bfc', '#7c3aed', '#e5484d', '#f59e0b', '#10b981', '#0ea5e9', '#ec4899'],
  JSON_HIGHLIGHT_MAX_BYTES: 1024 * 1024,
  LANGUAGES: [
    { value: 'zh', label: '简体中文' },
    { value: 'en', label: 'English' },
  ],
  ANSI_COLORS: {
    reset: '\u001b[0m',
  },
  // SSH 目录浏览：文件按扩展名 / 文件名映射到 assets/icons 里的图标。
  // 目录固定用 folder，未命中的文件用 DEFAULT_FILE_ICON。
  FILE_TYPE_ICONS: {
    // 代码
    js: 'code', mjs: 'code', cjs: 'code', ts: 'code', jsx: 'code', tsx: 'code', vue: 'code',
    py: 'code', rb: 'code', go: 'code', rs: 'code', c: 'code', h: 'code', cc: 'code',
    cpp: 'code', hpp: 'code', cs: 'code', java: 'code', kt: 'code', swift: 'code',
    php: 'code', pl: 'code', lua: 'code', html: 'code', htm: 'code', css: 'code',
    scss: 'code', less: 'code', sql: 'code',
    // 脚本
    sh: 'terminal', bash: 'terminal', zsh: 'terminal', fish: 'terminal', ps1: 'terminal', bat: 'terminal',
    // 结构化数据 / 配置
    json: 'braces', jsonc: 'braces', yml: 'braces', yaml: 'braces', toml: 'braces', ini: 'braces',
    conf: 'braces', cfg: 'braces', env: 'braces', properties: 'braces', xml: 'braces',
    // 文本 / 文档
    md: 'doc', markdown: 'doc', txt: 'doc', log: 'doc', rst: 'doc', csv: 'doc', tsv: 'doc',
    doc: 'doc', docx: 'doc', pdf: 'doc', rtf: 'doc',
    // 图片
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image',
    svg: 'image', ico: 'image', tif: 'image', tiff: 'image', heic: 'image', avif: 'image',
    // 音视频
    mp3: 'play', wav: 'play', flac: 'play', aac: 'play', m4a: 'play', ogg: 'play',
    mp4: 'play', mov: 'play', mkv: 'play', avi: 'play', webm: 'play', mpg: 'play',
    // 压缩包 / 镜像
    zip: 'archive', gz: 'archive', tgz: 'archive', bz2: 'archive', xz: 'archive', zst: 'archive',
    tar: 'archive', '7z': 'archive', rar: 'archive', dmg: 'archive', iso: 'archive',
  },
  FILE_NAME_ICONS: {
    makefile: 'code',
    dockerfile: 'code',
    license: 'doc',
    readme: 'doc',
  },
  DEFAULT_FILE_ICON: 'file',
};
