'use strict';

/* 正则表达式测试工具：模式匹配、捕获组、替换预览、常用片段与模式解释。
   全部在渲染层完成（纯前端、无 IPC、无第三方依赖）。 */

(function registerRegexTool() {
  const { el, section, inputField, copyText, debounce, Icons } = window.ShipsUI;
  const i18n = window.ShipsI18n;

  i18n.extend({
    zh: {
      tools: { regex: '正则测试' },
      toolDesc: { regex: '实时匹配、捕获组与常用片段' },
      regex: {
        title: '正则测试',
        hint: '输入表达式与测试文本，实时查看匹配与捕获组。',
        sectionPattern: '正则表达式',
        sectionFlags: '标志',
        sectionTest: '测试文本',
        sectionMatches: '匹配结果',
        sectionReplace: '替换',
        sectionSnippets: '常用片段',
        sectionExplain: '模式解释',
        patternPlaceholder: '例如 \\d{3}-\\d{4}',
        patternInvalid: '正则无效：{message}',
        testPlaceholder: '粘贴待测试的文本…',
        matchCount: '共 {count} 处匹配',
        matchTruncated: '仅显示前 {limit} 条（共 {count} 处）',
        noMatch: '没有匹配',
        matchIndex: '第 {index} 处',
        matchPosition: '行 {line} 列 {column}',
        groupLabel: '捕获组',
        copy: '复制',
        snippetEmail: '邮箱',
        snippetUrl: 'URL',
        snippetIpv4: 'IPv4',
        snippetHex: '十六进制',
        snippetNumber: '数字',
        snippetChinese: '中文',
        snippetDateTime: '日期时间',
        snippetWhitespace: '空白字符',
        snippetWord: '单词边界',
        flagG: '全局：匹配所有出现位置',
        flagI: '忽略大小写',
        flagM: '多行：^ 与 $ 匹配每行首尾',
        flagS: '跨行：. 也匹配换行符',
        flagU: 'Unicode：按码点处理',
        flagY: '粘性：从上次结束位置继续匹配',
      },
    },
    en: {
      tools: { regex: 'Regex tester' },
      toolDesc: { regex: 'Live matches, capture groups and snippets' },
      regex: {
        title: 'Regex tester',
        hint: 'Enter a pattern and test text to see matches and groups live.',
        sectionPattern: 'Pattern',
        sectionFlags: 'Flags',
        sectionTest: 'Test text',
        sectionMatches: 'Matches',
        sectionReplace: 'Replace',
        sectionSnippets: 'Snippets',
        sectionExplain: 'Explanation',
        patternPlaceholder: 'e.g. \\d{3}-\\d{4}',
        patternInvalid: 'Invalid pattern: {message}',
        testPlaceholder: 'Paste the text to test…',
        matchCount: '{count} match(es)',
        matchTruncated: 'showing first {limit} of {count}',
        noMatch: 'No match',
        matchIndex: 'Match {index}',
        matchPosition: 'line {line}, col {column}',
        groupLabel: 'Groups',
        copy: 'Copy',
        snippetEmail: 'Email',
        snippetUrl: 'URL',
        snippetIpv4: 'IPv4',
        snippetHex: 'Hex',
        snippetNumber: 'Number',
        snippetChinese: 'Chinese',
        snippetDateTime: 'Date & time',
        snippetWhitespace: 'Whitespace',
        snippetWord: 'Word boundary',
        flagG: 'Global: match every occurrence',
        flagI: 'Ignore case',
        flagM: 'Multiline: ^ and $ match each line',
        flagS: 'DotAll: . also matches newlines',
        flagU: 'Unicode: handle code points',
        flagY: 'Sticky: continue from the last end position',
      },
    },
  });

  /* ===================== 纯逻辑区开始（供离线断言） ===================== */

  /* 可用的标志位（顺序即按钮顺序）。 */
  const FLAG_KEYS = ['g', 'i', 'm', 's', 'u', 'y'];

  /* 常用片段：点击后填入表达式输入框。 */
  const SNIPPETS = [
    { key: 'snippetEmail', pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+' },
    { key: 'snippetUrl', pattern: 'https?:\\/\\/[^\\s]+' },
    { key: 'snippetIpv4', pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b' },
    { key: 'snippetHex', pattern: '\\b0x[0-9a-fA-F]+\\b' },
    { key: 'snippetNumber', pattern: '-?\\d+(?:\\.\\d+)?' },
    { key: 'snippetChinese', pattern: '[\\u4e00-\\u9fa5]+' },
    { key: 'snippetDateTime', pattern: '\\d{4}-\\d{2}-\\d{2}(?:[ T]\\d{2}:\\d{2}(?::\\d{2})?)?' },
    { key: 'snippetWhitespace', pattern: '\\s+' },
    { key: 'snippetWord', pattern: '\\b\\w+\\b' },
  ];

  /* 规范化标志串：去掉空白与非法字符，重复出现视为非法。 */
  function sanitizeFlags(raw) {
    const text = String(raw == null ? '' : raw);
    const used = [];
    let invalid = false;
    for (const ch of text) {
      if (/\s/.test(ch)) continue;
      if (FLAG_KEYS.indexOf(ch) === -1 || used.indexOf(ch) !== -1) {
        invalid = true;
        continue;
      }
      used.push(ch);
    }
    return { flags: used.join(''), invalid };
  }

  /* 编译表达式：非法表达式只返回错误信息，绝不抛出异常。 */
  function compilePattern(pattern, flags) {
    try {
      return { regex: new RegExp(String(pattern == null ? '' : pattern), String(flags || '')), error: null };
    } catch (err) {
      return { regex: null, error: (err && err.message) ? String(err.message) : 'unknown error' };
    }
  }

  /* 预计算每行的起始下标，用于把匹配位置换算成行列。 */
  function buildLineIndex(text) {
    const src = String(text == null ? '' : text);
    const starts = [0];
    for (let i = 0; i < src.length; i += 1) {
      if (src[i] === '\n') starts.push(i + 1);
    }
    return starts;
  }

  /* 二分查找下标所在行 / 列（均从 1 开始）。 */
  function locatePosition(lineStarts, index) {
    const starts = lineStarts && lineStarts.length ? lineStarts : [0];
    const at = Math.max(0, index | 0);
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= at) low = mid;
      else high = mid - 1;
    }
    return { line: low + 1, column: at - starts[low] + 1 };
  }

  /* 提取捕获组：编号组显示为 $1、$2…，命名组显示为组名。 */
  function extractGroups(match) {
    const groups = [];
    if (!match) return groups;
    for (let i = 1; i < match.length; i += 1) {
      groups.push({ label: '$' + i, value: match[i] === undefined ? '' : String(match[i]) });
    }
    const named = match.groups || {};
    for (const name of Object.keys(named)) {
      groups.push({ label: name, value: named[name] === undefined ? '' : String(named[name]) });
    }
    return groups;
  }

  /* 截断过长文本（按码点截断，避免拆散代理对）。 */
  function truncateText(text, max) {
    const src = String(text == null ? '' : text);
    const limit = Number.isFinite(max) && max > 0 ? max : 120;
    const chars = Array.from(src);
    if (chars.length <= limit) return src;
    return chars.slice(0, limit).join('') + '…';
  }

  /* 收集匹配：始终全局扫描（列表展示全部匹配），零长度匹配必须推进游标。 */
  function collectMatches(regex, text, options) {
    const opts = options || {};
    const limit = Number.isFinite(opts.limit) ? opts.limit : 200;
    const maxScan = Number.isFinite(opts.maxScan) ? opts.maxScan : 10000;
    const src = String(text == null ? '' : text);
    const result = { total: 0, items: [], truncated: false };
    if (!regex) return result;
    /* 扫描时强制开启 g 并去掉 y，否则无法列出全部匹配。 */
    let flags = String(regex.flags || '');
    if (flags.indexOf('g') === -1) flags += 'g';
    flags = flags.replace(/y/g, '');
    let scanner;
    try {
      scanner = new RegExp(regex.source, flags);
    } catch (err) {
      return result;
    }
    const lineStarts = buildLineIndex(src);
    let match;
    let scanned = 0;
    while ((match = scanner.exec(src)) !== null) {
      scanned += 1;
      result.total += 1;
      if (result.items.length < limit) {
        const pos = locatePosition(lineStarts, match.index);
        result.items.push({
          index: match.index,
          text: match[0],
          line: pos.line,
          column: pos.column,
          groups: extractGroups(match),
        });
      }
      /* 零长度匹配：手动推进游标，避免死循环。 */
      if (match[0] === '') scanner.lastIndex += 1;
      if (scanned >= maxScan) {
        result.truncated = true;
        break;
      }
    }
    if (result.total > result.items.length) result.truncated = true;
    return result;
  }

  /* ===================== 纯逻辑区结束 ===================== */

  /* 列表最多展示的匹配条数。 */
  const MAX_MATCH_ITEMS = 200;

  function mount(container) {
    /* ---------- 表达式 + 标志 ---------- */

    const patternInput = el('input', {
      class: 'field font-mono text-[13px]',
      type: 'text',
      spellcheck: 'false',
      autocomplete: 'off',
      placeholder: i18n.t('regex.patternPlaceholder'),
    });
    /* 错误提示紧贴表达式输入框下方（红色小字）。 */
    const patternError = el('div', { class: 'mt-1 text-[10px] text-fg-muted' }, '');

    /* ---------- 标志开关（位于原标志输入框位置） ---------- */

    const flagButtons = {};
    const flagRow = el('div', { class: 'flex min-h-[34px] flex-wrap items-center gap-1.5' });
    for (const key of FLAG_KEYS) {
      const button = el('button', {
        class: 'btn shrink-0 px-2 py-1 text-[11px]',
        type: 'button',
        'data-tip': i18n.t('regex.flag' + key.toUpperCase()),
      }, key);
      button.addEventListener('click', () => toggleFlag(key));
      flagButtons[key] = button;
      flagRow.appendChild(button);
    }

    /* 顶部对齐：表达式与标志的 Label 同一水平线，输入框与标志按钮同一水平线
       （不能用 items-end，否则表达式错误提示会把标志整体顶上去）。 */
    const patternRow = el('div', { class: 'flex flex-wrap items-start gap-2' });
    const patternField = inputField(i18n.t('regex.sectionPattern'), patternInput);
    const flagsField = inputField(i18n.t('regex.sectionFlags'), flagRow);
    patternField.classList.add('min-w-[220px]', 'flex-1');
    flagsField.classList.add('shrink-0');
    patternField.appendChild(patternError);
    patternRow.append(patternField, flagsField);

    const patternSection = section();

    /* ---------- 测试文本（左列） ---------- */

    const testInput = el('textarea', {
      class: 'field min-h-0 w-full flex-1 resize-none font-mono text-[12px]',
      spellcheck: 'false',
      placeholder: i18n.t('regex.testPlaceholder'),
    });
    const testSection = section();
    testSection.classList.add('regex-input');
    testSection.appendChild(testInput);

    /* ---------- 匹配结果（右列，内部滚动） ---------- */

    const countLabel = el('div', { class: 'text-[11px] text-fg-muted' }, '');
    const matchList = el('div', {
      class: 'regex-match-list flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1',
    });
    const matchesSection = section();
    matchesSection.classList.add('regex-matches');
    matchesSection.append(matchList, countLabel);

    /* ---------- 常用片段 ---------- */

    const snippetRow = el('div', { class: 'flex flex-wrap gap-1.5' });
    for (const snippet of SNIPPETS) {
      const button = el('button', {
        class: 'btn shrink-0 px-2 py-1 text-[11px]',
        type: 'button',
        'data-tip': snippet.pattern,
      }, i18n.t('regex.' + snippet.key));
      button.addEventListener('click', () => {
        patternInput.value = snippet.pattern;
        patternInput.focus();
        update();
      });
      snippetRow.appendChild(button);
    }
    patternSection.append(patternRow, snippetRow);

    /* ---------- 交互与渲染 ---------- */

    let activeFlags = '';

    function syncFlagButtons() {
      for (const key of FLAG_KEYS) {
        flagButtons[key].classList.toggle('btn-accent', activeFlags.indexOf(key) !== -1);
      }
    }

    function toggleFlag(key) {
      const set = activeFlags.split('');
      const at = set.indexOf(key);
      if (at === -1) set.push(key);
      else set.splice(at, 1);
      activeFlags = FLAG_KEYS.filter((item) => set.indexOf(item) !== -1).join('');
      syncFlagButtons();
      update();
    }

    function setError(input, hint, message) {
      input.style.borderColor = message ? 'var(--color-danger)' : '';
      hint.textContent = message || '';
      hint.style.color = message ? 'var(--color-danger)' : '';
    }

    function renderMatches(result) {
      matchList.innerHTML = '';
      if (!result.items.length) {
        matchList.appendChild(el('div', { class: 'text-[12px] text-fg-muted' }, i18n.t('regex.noMatch')));
        return;
      }
      result.items.forEach((item, index) => {
        const row = el('div', { class: 'rounded-card border border-border bg-surface px-2.5 py-1.5' });
        const head = el('div', { class: 'flex items-center justify-between gap-2' });
        head.appendChild(el('div', { class: 'text-[10px] uppercase tracking-wide text-fg-muted' },
          i18n.t('regex.matchIndex', { index: index + 1 }) + ' · ' + i18n.t('regex.matchPosition', { line: item.line, column: item.column })));
        const copyMatch = el('button', {
          class: 'icon-btn h-6 w-6 shrink-0',
          type: 'button',
          'data-tip': i18n.t('regex.copy'),
        });
        copyMatch.innerHTML = Icons.copy(14);
        copyMatch.addEventListener('click', async () => {
          const ok = await copyText(item.text);
          if (!ok) return;
          copyMatch.innerHTML = Icons.check(14);
          copyMatch.style.color = 'var(--color-success)';
          setTimeout(() => {
            copyMatch.innerHTML = Icons.copy(14);
            copyMatch.style.color = '';
          }, 1200);
        });
        head.appendChild(copyMatch);
        row.appendChild(head);
        row.appendChild(el('div', { class: 'result-value text-[12px]' }, truncateText(item.text, 120)));
        if (item.groups.length) {
          const groupRow = el('div', { class: 'mt-1 flex flex-wrap gap-1' });
          for (const group of item.groups) {
            groupRow.appendChild(el('span', { class: 'chip font-mono text-[10px]' },
              group.label + ' → ' + truncateText(group.value, 40)));
          }
          row.appendChild(groupRow);
        }
        matchList.appendChild(row);
      });
    }

    function update() {
      const compiled = compilePattern(patternInput.value, activeFlags);
      setError(patternInput, patternError, compiled.error ? i18n.t('regex.patternInvalid', { message: compiled.error }) : '');

      if (compiled.error) {
        countLabel.textContent = '';
        matchList.innerHTML = '';
        return;
      }

      const result = collectMatches(compiled.regex, testInput.value, { limit: MAX_MATCH_ITEMS });
      countLabel.textContent = i18n.t('regex.matchCount', { count: result.total })
        + (result.truncated ? ' · ' + i18n.t('regex.matchTruncated', { limit: result.items.length, count: result.total }) : '');
      renderMatches(result);
    }

    const scheduleUpdate = debounce(update, 180);

    patternInput.addEventListener('input', scheduleUpdate);
    testInput.addEventListener('input', scheduleUpdate);

    // 800×550 主界面：上方表达式 + 标志 + 常用片段，下方左列测试输入，
    // 右列匹配列表；fill 占满剩余高度，整个工具页无外层滚动，仅匹配列表内部滚动。
    container.classList.add('regex-root');
    const columns = el('div', { class: 'regex-columns' });
    const leftCol = el('div', { class: 'tool-col min-h-0' });
    leftCol.appendChild(testSection);
    const rightCol = el('div', { class: 'tool-col min-h-0' });
    rightCol.appendChild(matchesSection);
    columns.append(leftCol, rightCol);
    container.append(patternSection, columns);

    syncFlagButtons();
    update();
  }

  window.ShipsToolRegistry.register({ id: 'regex', icon: 'regex', mount, fill: true });
})();
