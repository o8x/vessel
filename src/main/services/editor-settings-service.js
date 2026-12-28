'use strict';

// Built-in editor user preferences persisted to <data dir>/editor-settings.json.
// Flat JSON object: { fontSize, hexFontSize, lineNumbers, wordWrap, tabSize }.
// fontSize controls the text editor; hexFontSize is independent (default 15px).

const { EDITOR_SETTINGS_FILE } = require('../utils/paths');
const { readJson, writeJson } = require('../utils/json-store');

const FONT_SIZE_MIN = 10;
const FONT_SIZE_MAX = 28;
const FONT_SIZE_DEFAULT = 13;
const HEX_FONT_SIZE_DEFAULT = 15;

const DEFAULTS = Object.freeze({
  fontSize: FONT_SIZE_DEFAULT,
  hexFontSize: HEX_FONT_SIZE_DEFAULT,
  lineNumbers: true,
  wordWrap: true,
  tabSize: 2,
});

function clampFontSize(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(num)));
}

function normalize(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    fontSize: clampFontSize(src.fontSize, DEFAULTS.fontSize),
    hexFontSize: clampFontSize(src.hexFontSize, DEFAULTS.hexFontSize),
    lineNumbers: typeof src.lineNumbers === 'boolean' ? src.lineNumbers : DEFAULTS.lineNumbers,
    wordWrap: typeof src.wordWrap === 'boolean' ? src.wordWrap : DEFAULTS.wordWrap,
    tabSize: Number(src.tabSize) === 4 ? 4 : DEFAULTS.tabSize,
  };
}

let cache = null;

function load() {
  if (!cache) cache = normalize(readJson(EDITOR_SETTINGS_FILE, {}));
  return cache;
}

function get() {
  return Object.assign({}, load());
}

function set(patch) {
  if (!patch || typeof patch !== 'object') return get();
  const current = load();
  const next = normalize(Object.assign({}, current, patch));
  if (JSON.stringify(next) !== JSON.stringify(current)) {
    cache = next;
    writeJson(EDITOR_SETTINGS_FILE, next);
  }
  return get();
}

function reset() {
  cache = normalize(DEFAULTS);
  writeJson(EDITOR_SETTINGS_FILE, cache);
  return get();
}

module.exports = {
  FONT_SIZE_MIN,
  FONT_SIZE_MAX,
  HEX_FONT_SIZE_DEFAULT,
  DEFAULTS,
  normalize,
  get,
  set,
  reset,
};
