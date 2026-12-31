'use strict';

/* ID 与密码生成工具：UUID v4 / UUID v7 / ULID / 随机字符串 / 随机密码。
   全部逻辑在渲染层完成（无 IPC、无新依赖）；随机数一律取自系统密码学随机源
   crypto.getRandomValues，并用「拒绝采样」保证每个字符均匀分布（不使用 Math.random）。 */

(function registerIdsTool() {
  const { el, section, resultRow, createSelect, segmented, Icons } = window.ShipsUI;
  const i18n = window.ShipsI18n;

  i18n.extend({
    zh: {
      tools: { ids: 'ID 与密码' },
      toolDesc: { ids: '生成 UUID v4 / v7、ULID、随机字符串与随机密码，并管理 2FA 动态验证码' },
      ids: {
        type: '生成选项',
        twofaSection: '2FA 验证码',
        twofaHint: '粘贴 otpauth:// 链接或 Base32 密钥即可添加，验证码每 30 秒自动刷新。',
        typeUuid4: 'UUID v4',
        typeUuid7: 'UUID v7',
        typeUlid: 'ULID',
        typeRandom: '随机字符串',
        typePassword: '密码',
        hint: '随机数来自系统密码学随机源（CSPRNG），可用于密钥、令牌与密码。',
        length: '长度',
        lengthHintRandom: '4 - 64 位',
        lengthHintPassword: '8 - 64 位',
        alphabet: '字符集',
        alphabetLower: '小写字母',
        alphabetUpper: '大写字母',
        alphabetAlnum: '字母 + 数字',
        alphabetDigits: '数字',
        alphabetHex: '十六进制',
        classes: '密码字符类型',
        classesPlaceholder: '选择字符类型',
        classLower: '小写字母',
        classUpper: '大写字母',
        classDigits: '数字',
        classSymbols: '符号',
        excludeAmbiguous: '排除易混淆字符',
        excludeAmbiguousHint: '去掉 I l 1 O 0',
        result: '生成结果',
        item: '第 {n} 个',
        empty: '暂无结果',
        strength: '强度',
        strengthWeak: '弱',
        strengthMedium: '中',
        strengthStrong: '强',
      },
    },
    en: {
      tools: { ids: 'IDs & passwords' },
      toolDesc: { ids: 'Generate UUID v4 / v7, ULID, random strings and passwords, plus 2FA codes' },
      ids: {
        type: 'Options',
        twofaSection: '2FA codes',
        twofaHint: 'Paste an otpauth:// link or Base32 secret to add an account; codes refresh every 30 seconds.',
        typeUuid4: 'UUID v4',
        typeUuid7: 'UUID v7',
        typeUlid: 'ULID',
        typeRandom: 'Random string',
        typePassword: 'Password',
        hint: 'Randomness comes from the system CSPRNG; safe for keys, tokens and passwords.',
        length: 'Length',
        lengthHintRandom: '4 - 64 chars',
        lengthHintPassword: '8 - 64 chars',
        alphabet: 'Alphabet',
        alphabetLower: 'Lowercase letters',
        alphabetUpper: 'Uppercase letters',
        alphabetAlnum: 'Letters + digits',
        alphabetDigits: 'Digits',
        alphabetHex: 'Hexadecimal',
        classes: 'Character classes',
        classesPlaceholder: 'Select character classes',
        classLower: 'Lowercase',
        classUpper: 'Uppercase',
        classDigits: 'Digits',
        classSymbols: 'Symbols',
        excludeAmbiguous: 'Exclude look-alikes',
        excludeAmbiguousHint: 'Drops I l 1 O 0',
        result: 'Results',
        item: 'No. {n}',
        empty: 'Nothing generated yet',
        strength: 'Strength',
        strengthWeak: 'Weak',
        strengthMedium: 'Medium',
        strengthStrong: 'Strong',
      },
    },
  });

  /* ===================== 纯逻辑区（可独立测试） ===================== */
  /* 说明：本区不依赖 DOM / i18n，可被离线脚本整段抽出跑断言。 */

  const IDGEN = {
    /* 字符集 */
    ALPHABETS: {
      lower: 'abcdefghijklmnopqrstuvwxyz',
      upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      alnum: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
      digits: '0123456789',
      hex: '0123456789abcdef',
    },
    /* 密码的字符类别（符号不含引号 / 反斜杠，便于复制粘贴） */
    PASSWORD_CLASSES: {
      lower: 'abcdefghijklmnopqrstuvwxyz',
      upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      digits: '0123456789',
      symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?/~',
    },
    /* 易混淆字符（排除用） */
    AMBIGUOUS: 'Il1O0',
    /* Crockford base32（不含 I / L / O / U） */
    CROCKFORD: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
    /* ULID 随机部分上限：80 位 */
    ULID_MAX_RANDOM: (1n << 80n) - 1n,
    /* 单调 ULID 状态：同一毫秒内随机部分自增，保证「字符串顺序 = 生成顺序」 */
    ulidState: { lastTime: -1, lastRandom: 0n },
    UUID_RE: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    ULID_RE: /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$/,

    /* 取值裁剪：非数字用兜底值，越界截断 */
    clamp(value, min, max, fallback) {
      const num = Number(value);
      if (!Number.isFinite(num)) return fallback;
      return Math.min(max, Math.max(min, Math.floor(num)));
    },

    /* 取随机字节（CSPRNG） */
    randomBytes(length) {
      const size = Math.max(0, Math.floor(Number(length) || 0));
      const bytes = new Uint8Array(size);
      if (size) crypto.getRandomValues(bytes);
      return bytes;
    },

    /* 取 [0, max) 的均匀随机整数：拒绝采样（丢弃超出整除范围的字节） */
    randomIndex(maxExclusive) {
      const max = Math.floor(Number(maxExclusive));
      if (!Number.isFinite(max) || max <= 1) return 0;
      if (max <= 256) {
        const limit = 256 - (256 % max);
        const buf = new Uint8Array(1);
        let value = 0;
        do {
          crypto.getRandomValues(buf);
          value = buf[0];
        } while (value >= limit);
        return value % max;
      }
      const limit = 65536 - (65536 % max);
      const buf = new Uint8Array(2);
      let value = 0;
      do {
        crypto.getRandomValues(buf);
        value = buf[0] * 256 + buf[1];
      } while (value >= limit);
      return value % max;
    },

    /* 从字符集里取 length 个字符：批量取字节 + 拒绝采样，分布均匀 */
    randomFrom(alphabet, length) {
      const chars = String(alphabet == null ? '' : alphabet);
      const size = Math.max(0, Math.floor(Number(length) || 0));
      if (!chars.length || !size) return '';
      if (chars.length > 256) {
        let wide = '';
        for (let i = 0; i < size; i += 1) wide += chars[IDGEN.randomIndex(chars.length)];
        return wide;
      }
      const limit = 256 - (256 % chars.length);
      let out = '';
      while (out.length < size) {
        const need = size - out.length;
        const bytes = IDGEN.randomBytes(need * 2 + 8);
        for (let i = 0; i < bytes.length && out.length < size; i += 1) {
          if (bytes[i] < limit) out += chars[bytes[i] % chars.length];
        }
      }
      return out;
    },

    /* 16 字节转标准 8-4-4-4-12 形式 */
    formatUuid(bytes) {
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
    },

    /* UUID v4：优先用 crypto.randomUUID()，否则手工拼装（版本位 4 + 变体位 10） */
    uuidV4() {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
      const bytes = IDGEN.randomBytes(16);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      return IDGEN.formatUuid(bytes);
    },

    /* UUID v7：48 位大端毫秒时间戳 + 4 位版本 + 12 位 rand_a + 2 位变体 + 62 位 rand_b */
    uuidV7(timestamp) {
      const ts = Number.isFinite(timestamp) ? Math.floor(timestamp) : Date.now();
      const bytes = IDGEN.randomBytes(16);
      bytes[0] = Math.floor(ts / 2 ** 40) & 0xff;
      bytes[1] = Math.floor(ts / 2 ** 32) & 0xff;
      bytes[2] = Math.floor(ts / 2 ** 24) & 0xff;
      bytes[3] = Math.floor(ts / 2 ** 16) & 0xff;
      bytes[4] = Math.floor(ts / 2 ** 8) & 0xff;
      bytes[5] = ts & 0xff;
      bytes[6] = (bytes[6] & 0x0f) | 0x70; // 版本位 7 + rand_a 高 4 位
      bytes[8] = (bytes[8] & 0x3f) | 0x80; // 变体位 10 + rand_b 高 6 位
      return IDGEN.formatUuid(bytes);
    },

    /* 取 UUID v7 内嵌的时间戳（毫秒） */
    uuidTimestamp(value) {
      const hex = String(value == null ? '' : value).replace(/-/g, '');
      if (hex.length < 12) return NaN;
      return parseInt(hex.slice(0, 12), 16);
    },

    /* BigInt 转定长 Crockford base32 */
    encodeBase32(value, length) {
      let v = BigInt(value);
      let out = '';
      for (let i = 0; i < length; i += 1) {
        out = IDGEN.CROCKFORD[Number(v & 31n)] + out;
        v >>= 5n;
      }
      return out;
    },

    /* 字节数组转 BigInt（大端） */
    randomBig(bytes) {
      let v = 0n;
      for (let i = 0; i < bytes.length; i += 1) v = (v << 8n) | BigInt(bytes[i]);
      return v;
    },

    /* ULID：10 位时间戳 + 16 位随机数（共 26 位，可按时间排序） */
    ulid(timestamp) {
      const explicit = Number.isFinite(timestamp);
      let time = explicit ? Math.floor(timestamp) : Date.now();
      let random;
      if (explicit) {
        random = IDGEN.randomBig(IDGEN.randomBytes(10));
      } else {
        // 同一毫秒（或时钟回拨）时随机部分自增，保证单调可排序
        if (time <= IDGEN.ulidState.lastTime) {
          time = IDGEN.ulidState.lastTime;
          random = IDGEN.ulidState.lastRandom + 1n;
          if (random > IDGEN.ULID_MAX_RANDOM) {
            time += 1;
            random = 0n;
          }
        } else {
          random = IDGEN.randomBig(IDGEN.randomBytes(10));
        }
        IDGEN.ulidState.lastTime = time;
        IDGEN.ulidState.lastRandom = random;
      }
      return IDGEN.encodeBase32(time, 10) + IDGEN.encodeBase32(random, 16);
    },

    /* 取 ULID 前 10 位里的时间戳（毫秒） */
    ulidTimestamp(value) {
      const text = String(value == null ? '' : value);
      if (text.length < 10) return NaN;
      let v = 0n;
      for (const ch of text.slice(0, 10)) {
        const index = IDGEN.CROCKFORD.indexOf(ch);
        if (index < 0) return NaN;
        v = v * 32n + BigInt(index);
      }
      return Number(v);
    },

    /* 随机密码：每个启用的类别至少出现一次，其余字符均匀抽取，最后洗牌 */
    password(length, options) {
      const opts = options || {};
      const useLower = opts.lower !== false;
      const useUpper = opts.upper !== false;
      const useDigits = opts.digits !== false;
      const useSymbols = opts.symbols !== false;
      const excludeAmbiguous = Boolean(opts.excludeAmbiguous);
      const size = IDGEN.clamp(length, 8, 64, 20);
      const groups = [];
      if (useLower) groups.push(IDGEN.PASSWORD_CLASSES.lower);
      if (useUpper) groups.push(IDGEN.PASSWORD_CLASSES.upper);
      if (useDigits) groups.push(IDGEN.PASSWORD_CLASSES.digits);
      if (useSymbols) groups.push(IDGEN.PASSWORD_CLASSES.symbols);
      const cleaned = groups
        .map((set) =>
          excludeAmbiguous
            ? set.split('').filter((ch) => IDGEN.AMBIGUOUS.indexOf(ch) < 0).join('')
            : set
        )
        .filter((set) => set.length);
      if (!cleaned.length) cleaned.push(IDGEN.PASSWORD_CLASSES.lower);
      const alphabet = cleaned.join('');
      const chars = cleaned.map((set) => set[IDGEN.randomIndex(set.length)]);
      while (chars.length < size) chars.push(alphabet[IDGEN.randomIndex(alphabet.length)]);
      // Fisher–Yates 洗牌（索引同样来自 CSPRNG）
      for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = IDGEN.randomIndex(i + 1);
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
      }
      return chars.join('');
    },

    /* 粗略强度：按实际用到的字符类别估算熵（长度 × log2(类别规模)） */
    strength(value) {
      const text = String(value == null ? '' : value);
      if (!text.length) return 'weak';
      let pool = 0;
      if (/[a-z]/.test(text)) pool += 26;
      if (/[A-Z]/.test(text)) pool += 26;
      if (/[0-9]/.test(text)) pool += 10;
      if (/[^a-zA-Z0-9]/.test(text)) pool += IDGEN.PASSWORD_CLASSES.symbols.length;
      if (!pool) return 'weak';
      const entropy = text.length * Math.log2(pool);
      if (entropy < 40) return 'weak';
      if (entropy < 70) return 'medium';
      return 'strong';
    },

    /* 生成单个值 */
    generateOne(type, options) {
      const opts = options || {};
      switch (type) {
        case 'uuid4':
          return IDGEN.uuidV4();
        case 'uuid7':
          return IDGEN.uuidV7();
        case 'ulid':
          return IDGEN.ulid();
        case 'random':
          return IDGEN.randomFrom(
            IDGEN.ALPHABETS[opts.alphabet] || IDGEN.ALPHABETS.alnum,
            IDGEN.clamp(opts.length, 4, 64, 16)
          );
        case 'password':
          return IDGEN.password(IDGEN.clamp(opts.length, 8, 64, 20), opts);
        default:
          return '';
      }
    },

    /* 批量生成 */
    generate(type, options) {
      const opts = options || {};
      const count = IDGEN.clamp(opts.count, 1, 100, 5);
      const out = [];
      for (let i = 0; i < count; i += 1) out.push(IDGEN.generateOne(type, opts));
      return out;
    },
  };
  /* ===================== 纯逻辑区结束 ===================== */

  /* 多选下拉（复用自绘 select 样式）：点击选项切换选中状态，菜单保持展开，点击外部关闭。 */
  function createMultiSelect(config) {
    const options = (config.options || []).slice();
    const selected = new Set(config.values || []);
    const placeholder = config.placeholder || '';
    const separator = i18n.getLocale() === 'en' ? ', ' : '、';
    const trigger = el('button', { type: 'button', class: 'select-trigger w-full' });
    const label = el('span', { class: 'select-label' }, '');
    const chevron = el('span', { class: 'select-chevron inline-flex' }, Icons.chevronDown(14));
    trigger.append(label, chevron);
    let menu = null;

    function selectedOptions() {
      return options.filter((item) => selected.has(item.value));
    }

    function syncLabel() {
      const chosen = selectedOptions();
      label.textContent = chosen.length ? chosen.map((item) => item.label).join(separator) : placeholder;
    }

    function close() {
      if (!menu) return;
      menu.remove();
      menu = null;
      trigger.classList.remove('open');
      document.removeEventListener('mousedown', onDocDown, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', onScroll, true);
    }

    function onDocDown(event) {
      if (menu && !menu.contains(event.target) && !trigger.contains(event.target)) close();
    }

    function onScroll(event) {
      if (menu && event.target && (event.target === menu || menu.contains(event.target))) return;
      close();
    }

    function buildMenu() {
      menu.innerHTML = '';
      for (const item of options) {
        const active = selected.has(item.value);
        const opt = el('button', {
          type: 'button',
          class: `select-option${active ? ' active' : ''}`,
          dataset: { value: item.value },
        });
        opt.appendChild(el('span', { class: 'select-option-label truncate' }, item.label));
        if (active) opt.appendChild(el('span', { class: 'inline-flex' }, Icons.check(14)));
        opt.addEventListener('click', () => {
          if (selected.has(item.value)) selected.delete(item.value);
          else selected.add(item.value);
          syncLabel();
          buildMenu();
          config.onChange(selectedOptions().map((entry) => entry.value));
        });
        menu.appendChild(opt);
      }
    }

    function open() {
      if (menu) return;
      menu = el('div', { class: 'select-menu' });
      buildMenu();
      document.body.appendChild(menu);
      trigger.classList.add('open');
      const rect = trigger.getBoundingClientRect();
      menu.style.width = `${rect.width}px`;
      menu.style.minWidth = `${rect.width}px`;
      menu.style.maxWidth = `${rect.width}px`;
      const menuWidth = menu.offsetWidth;
      const menuHeight = menu.offsetHeight;
      let left = rect.left;
      left = Math.max(6, Math.min(left, window.innerWidth - menuWidth - 6));
      let top = rect.bottom + 4;
      if (top + menuHeight > window.innerHeight - 6) top = Math.max(6, rect.top - menuHeight - 4);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      document.addEventListener('mousedown', onDocDown, true);
      window.addEventListener('resize', close);
      window.addEventListener('scroll', onScroll, true);
    }

    trigger.addEventListener('click', () => (menu ? close() : open()));
    syncLabel();
    return { el: trigger, getValues: () => selectedOptions().map((entry) => entry.value) };
  }

  function mount(container) {
    const state = {
      type: 'uuid4',
      length: 16,
      alphabet: 'alnum',
      lower: true,
      upper: true,
      digits: true,
      symbols: true,
      excludeAmbiguous: false,
      values: [],
    };

    /* ---- 生成类型 ---- */
    const typeSegment = segmented(
      [
        { value: 'uuid4', label: i18n.t('ids.typeUuid4') },
        { value: 'uuid7', label: i18n.t('ids.typeUuid7') },
        { value: 'ulid', label: i18n.t('ids.typeUlid') },
        { value: 'random', label: i18n.t('ids.typeRandom') },
        { value: 'password', label: i18n.t('ids.typePassword') },
      ],
      state.type,
      (value) => {
        state.type = value;
        syncOptions();
        generate();
      },
      { className: 'segment-compact' }
    );

    const typeSection = section(i18n.t('ids.type'));
    typeSection.append(
      el('div', { class: 'mb-2 text-[11px] text-fg-muted' }, i18n.t('ids.hint')),
      typeSegment.root
    );

    /* ---- 长度 ---- */
    const lengthInput = el('input', {
      class: 'field font-mono',
      type: 'number',
      min: '4',
      max: '64',
      step: '1',
      spellcheck: 'false',
    });
    lengthInput.value = String(state.length);
    const lengthLabel = el('div', { class: 'tool-label' }, i18n.t('ids.length'));
    const lengthHint = el('div', { class: 'mt-1 text-[10px] text-fg-muted' }, i18n.t('ids.lengthHintRandom'));
    const lengthBox = el('div', { class: 'min-w-0 flex-1' });
    lengthBox.append(lengthLabel, lengthInput, lengthHint);
    lengthInput.addEventListener('change', () => {
      const min = state.type === 'password' ? 8 : 4;
      state.length = IDGEN.clamp(lengthInput.value, min, 64, state.length);
      lengthInput.value = String(state.length);
      generate();
    });

    /* ---- 字符集（随机字符串） ---- */
    const alphabetSelect = createSelect({
      options: [
        { value: 'lower', label: i18n.t('ids.alphabetLower') },
        { value: 'upper', label: i18n.t('ids.alphabetUpper') },
        { value: 'alnum', label: i18n.t('ids.alphabetAlnum') },
        { value: 'digits', label: i18n.t('ids.alphabetDigits') },
        { value: 'hex', label: i18n.t('ids.alphabetHex') },
      ],
      value: state.alphabet,
      onChange: (value) => {
        state.alphabet = value;
        generate();
      },
    });
    alphabetSelect.el.style.width = '100%';
    const alphabetWrap = el('div', { class: 'min-w-0 flex-1' });
    alphabetWrap.appendChild(alphabetSelect.el);

    /* 随机字符串：长度与字符集同一行、不显示 Label。 */
    const optionsRow = el('div', { class: 'flex items-start gap-2' });
    optionsRow.append(lengthBox, alphabetWrap);

    /* ---- 密码字符类型（支持多选的下拉） ---- */
    const ambiguousInput = el('input', { type: 'checkbox', class: 'accent-[var(--color-accent)]' });
    const ambiguousLabel = el('label', { class: 'chip cursor-pointer select-none' });
    ambiguousLabel.setAttribute('data-tip', i18n.t('ids.excludeAmbiguousHint'));
    ambiguousLabel.append(ambiguousInput, el('span', {}, i18n.t('ids.excludeAmbiguous')));
    ambiguousInput.addEventListener('change', () => {
      state.excludeAmbiguous = ambiguousInput.checked;
      generate();
    });

    const classSelect = createMultiSelect({
      options: [
        { value: 'lower', label: i18n.t('ids.classLower') },
        { value: 'upper', label: i18n.t('ids.classUpper') },
        { value: 'digits', label: i18n.t('ids.classDigits') },
        { value: 'symbols', label: i18n.t('ids.classSymbols') },
      ],
      values: ['lower', 'upper', 'digits', 'symbols'].filter((key) => state[key]),
      placeholder: i18n.t('ids.classesPlaceholder'),
      onChange: (values) => {
        for (const key of ['lower', 'upper', 'digits', 'symbols']) state[key] = values.indexOf(key) !== -1;
        generate();
      },
    });

    const classBlock = el('div', {});
    const classExtras = el('div', { class: 'mt-2 flex flex-wrap items-center gap-1.5' });
    classExtras.appendChild(ambiguousLabel);
    classBlock.append(el('div', { class: 'tool-label' }, i18n.t('ids.classes')), classSelect.el, classExtras);

    /* ---- 选项区（无独立小标题，归入「生成选项」模块） ---- */
    const optionSection = section();
    optionSection.append(optionsRow, classBlock);

    /* ---- 结果区 ---- */
    const resultList = el('div', { class: 'flex flex-col gap-1.5' });
    const resultSection = section(i18n.t('ids.result'));
    resultSection.appendChild(resultList);

    /* ---- 强度标记（仅密码类型） ---- */
    function strengthText(level) {
      if (level === 'strong') return i18n.t('ids.strengthStrong');
      if (level === 'medium') return i18n.t('ids.strengthMedium');
      return i18n.t('ids.strengthWeak');
    }

    function strengthColor(level) {
      if (level === 'strong') return 'var(--color-success)';
      if (level === 'medium') return 'var(--color-json-num)';
      return 'var(--color-danger)';
    }

    /* ---- 渲染 ---- */
    function render() {
      resultList.innerHTML = '';
      if (!state.values.length) {
        resultList.appendChild(
          el('div', { class: 'py-6 text-center text-[12px] text-fg-muted' }, i18n.t('ids.empty'))
        );
        return;
      }
      const withStrength = state.type === 'password';
      state.values.forEach((value, index) => {
        const row = resultRow(i18n.t('ids.item', { n: index + 1 }));
        if (withStrength) {
          const valueEl = row.root.querySelector('.result-value');
          if (valueEl) {
            const badge = el('span', { class: 'chip shrink-0' }, '');
            const line = el('div', { class: 'flex items-center gap-2' });
            valueEl.parentNode.replaceChild(line, valueEl);
            line.append(valueEl, badge);
            const level = IDGEN.strength(value);
            badge.textContent = `${i18n.t('ids.strength')} · ${strengthText(level)}`;
            badge.style.color = strengthColor(level);
          }
        }
        row.set(value);
        resultList.appendChild(row.root);
      });
    }

    function generate() {
      state.values = IDGEN.generate(state.type, {
        count: 3,
        length: state.length,
        alphabet: state.alphabet,
        lower: state.lower,
        upper: state.upper,
        digits: state.digits,
        symbols: state.symbols,
        excludeAmbiguous: state.excludeAmbiguous,
      });
      render();
    }

    /* ---- 类型切换时同步可见选项 ---- */
    function syncOptions() {
      const isRandom = state.type === 'random';
      const isPassword = state.type === 'password';
      lengthBox.classList.toggle('hidden', !isRandom && !isPassword);
      lengthLabel.classList.toggle('hidden', isRandom);
      alphabetWrap.classList.toggle('hidden', !isRandom);
      classBlock.classList.toggle('hidden', !isPassword);
      optionSection.classList.toggle('hidden', !isRandom && !isPassword);
      if (isRandom) {
        lengthInput.min = '4';
        lengthHint.textContent = i18n.t('ids.lengthHintRandom');
        if (state.length < 4) {
          state.length = 4;
          lengthInput.value = '4';
        }
      } else if (isPassword) {
        lengthInput.min = '8';
        lengthHint.textContent = i18n.t('ids.lengthHintPassword');
        if (state.length < 8) {
          state.length = 8;
          lengthInput.value = '8';
        }
      }
    }

    /* ---- 2FA 验证码（原独立工具并入本工具，独立占据左列，带小标题） ---- */
    const twofaSection = section(i18n.t('ids.twofaSection'));
    let disposeTwofa = null;
    if (window.ShipsTwofaTool && typeof window.ShipsTwofaTool.mount === 'function') {
      disposeTwofa = window.ShipsTwofaTool.mount(twofaSection);
    }

    // 800×550 主界面：左列 2FA；右列生成类型 / 生成选项 / 生成结果。
    container.classList.add('tool-cols');
    const leftCol = el('div', { class: 'tool-col' });
    const rightCol = el('div', { class: 'tool-col' });
    leftCol.appendChild(twofaSection);
    rightCol.append(typeSection, optionSection, resultSection);
    container.append(leftCol, rightCol);

    syncOptions();
    generate();

    return () => {
      if (typeof disposeTwofa === 'function') disposeTwofa();
    };
  }

  window.ShipsToolRegistry.register({ id: 'ids', icon: 'ids', mount });
})();
