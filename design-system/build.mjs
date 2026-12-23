#!/usr/bin/env node
/* gitgit design-system P1 seed builder: zero dependencies; Node >= 18. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = resolve(HERE, 'tokens/semantic.tokens.json');
const DEFAULT_OUT = resolve(HERE, 'generated/tokens.css');

function fail(message) { throw new Error(message); }

export function loadData(file = TOKEN_FILE) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { fail('cannot read/parse ' + file + ': ' + e.message); }
  if (!data || typeof data !== 'object') fail('token root must be an object');
  if (!data.tokens || typeof data.tokens !== 'object') fail('missing tokens');
  if (!Array.isArray(data.contrast?.required)) fail('missing contrast.required');
  if (!Array.isArray(data.contrast?.knownGaps)) fail('missing contrast.knownGaps');
  return data;
}

export function cssVar(group, name) {
  return '--gg-' + group.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase() + '-' + name;
}

export function tokenValue(token, mode) {
  if (!token || typeof token !== 'object') return undefined;
  const v = token.$value;
  if (v && typeof v === 'object' && !Array.isArray(v)) return v[mode];
  return v;
}

export function resolveColor(data, path) {
  const parts = String(path).split('.');
  if (parts.length !== 2) fail('color ref must be group.name: ' + path);
  const token = data.tokens[parts[0]] && data.tokens[parts[0]][parts[1]];
  if (!token) fail('unknown color ref: ' + path);
  if (token.$type !== 'color') fail('not a color token: ' + path);
  return token;
}

export function parseHex(value) {
  if (typeof value !== 'string') return null;
  let h = value.trim();
  if (!/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(h)) return null;
  h = h.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function luminance(rgb) {
  const c = rgb.map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrast(a, b) {
  const la = luminance(parseHex(a));
  const lb = luminance(parseHex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function validate(data) {
  const errors = [];
  const seen = new Set();
  const names = [];
  for (const [group, tokens] of Object.entries(data.tokens)) {
    for (const [name, token] of Object.entries(tokens)) {
      const label = group + '.' + name;
      if (!token || typeof token !== 'object') { errors.push(label + ': not an object'); continue; }
      if (!token.$type) errors.push(label + ': missing $type');
      if (!token.$description) errors.push(label + ': missing $description');
      if (token.$value === undefined) errors.push(label + ': missing $value');
      const v = token.$value;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (!(typeof v.dark === 'string' && v.dark) || !(typeof v.light === 'string' && v.light)) errors.push(label + ': requires non-empty dark/light');
      } else if (typeof v !== 'string' || !v) errors.push(label + ': value must be string or {dark,light}');
      if (token.$type === 'color') {
        for (const mode of ['dark', 'light']) {
          const val = tokenValue(token, mode);
          if (typeof val === 'string' && !/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))$/.test(val)) errors.push(label + ' ' + mode + ': invalid color ' + val);
        }
      }
      const prop = cssVar(group, name);
      if (seen.has(prop)) errors.push(label + ': duplicate CSS var ' + prop); else seen.add(prop);
      names.push(label + ' -> ' + prop);
    }
  }
  const pairs = [];
  for (const pair of data.contrast.required) {
    try {
      const fg = resolveColor(data, pair.fg), bg = resolveColor(data, pair.bg);
      for (const mode of ['dark', 'light']) {
        const a = tokenValue(fg, mode), b = tokenValue(bg, mode);
        if (!parseHex(a) || !parseHex(b)) { errors.push(pair.id + ' ' + mode + ': contrast needs hex colors'); continue; }
        const ratio = contrast(a, b);
        pairs.push({ id: pair.id, mode, ratio, min: pair.min, pass: ratio + 1e-9 >= pair.min });
        if (ratio + 1e-9 < pair.min) errors.push(pair.id + ' ' + mode + ': ' + ratio.toFixed(2) + ' < ' + pair.min);
      }
    } catch (e) { errors.push(pair.id + ': ' + e.message); }
  }
  const gaps = [];
  for (const gap of data.contrast.knownGaps) {
    try {
      const fg = resolveColor(data, gap.fg), bg = resolveColor(data, gap.bg);
      for (const mode of ['dark', 'light']) {
        const a = tokenValue(fg, mode), b = tokenValue(bg, mode);
        if (!parseHex(a) || !parseHex(b)) continue;
        const ratio = contrast(a, b);
        if (ratio + 1e-9 < gap.min) gaps.push({ id: gap.id, mode, ratio, min: gap.min, pass: false, note: gap.note || '' });
      }
    } catch (e) { errors.push(gap.id + ': ' + e.message); }
  }
  return { errors, names, pairs, gaps };
}

function themeValues(data, mode) {
  const out = [];
  for (const [group, tokens] of Object.entries(data.tokens)) {
    for (const [name, token] of Object.entries(tokens)) {
      const value = tokenValue(token, mode);
      if (typeof value === 'string') out.push([cssVar(group, name), value]);
    }
  }
  return out;
}

function block(selector, declarations, indent = '  ') {
  return selector + ' {\n' + declarations.map(([k, v]) => indent + k + ': ' + v + ';').join('\n') + '\n}\n';
}

export function render(data, sourceText = '') {
  const hash = createHash('sha256').update(sourceText).digest('hex').slice(0, 16);
  const header = '/* AUTO-GENERATED by design-system/build.mjs from tokens/semantic.tokens.json@' + (data.version || '0.0.0') + '; DO NOT EDIT. source-sha256:' + hash + ' */\n';
  const dark = [['color-scheme', 'dark']].concat(themeValues(data, 'dark'));
  const light = [['color-scheme', 'light']].concat(themeValues(data, 'light'));
  let css = header + '\n/* Default + explicit dark. Values come from live html[data-theme="dark"] cascade. */\n';
  css += block(':root, html[data-theme="dark"]', dark);
  css += '\n/* System light only when no explicit dark override. */\n@media (prefers-color-scheme: light) {\n';
  css += block('  :root:not([data-theme="dark"])', light, '    ');
  css += '}\n\n/* Explicit light. */\n' + block('html[data-theme="light"]', light);
  return css;
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 && args[outIdx + 1] ? resolve(process.cwd(), args[outIdx + 1]) : DEFAULT_OUT;
  const sourceText = readFileSync(TOKEN_FILE, 'utf8');
  const data = loadData(TOKEN_FILE);
  const report = validate(data);
  for (const gap of report.gaps) console.log('KNOWN-GAP ' + gap.id + ' [' + gap.mode + '] ' + gap.ratio.toFixed(2) + ' < ' + gap.min + (gap.note ? ' — ' + gap.note : ''));
  if (report.errors.length) { for (const e of report.errors) console.error('ERROR ' + e); console.error('design tokens: ' + report.errors.length + ' error(s)'); process.exit(1); }
  const css = render(data, sourceText);
  if (check) {
    if (!existsSync(out)) { console.error('design tokens: missing generated file ' + relative(process.cwd(), out)); process.exit(1); }
    const actual = readFileSync(out, 'utf8');
    if (actual !== css) {
      console.error('design tokens: generated drift at ' + relative(process.cwd(), out) + '; run node design-system/build.mjs');
      process.exit(1);
    }
    console.log('PASS design tokens check: ' + report.names.length + ' tokens, ' + report.pairs.length + ' contrast pairs (dark+light), ' + report.gaps.length + ' known gaps; generated file matches');
    return;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, css);
  console.log('design tokens: ' + report.names.length + ' tokens generated, ' + report.pairs.length + ' contrast pairs passed, ' + report.gaps.length + ' known gaps reported; wrote ' + relative(process.cwd(), out));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); } catch (e) { console.error('design tokens: ' + e.message); process.exit(1); }
}
