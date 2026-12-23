#!/usr/bin/env node
/* gitgit P2a icon builder: validates SVG source/manifests, checks legacy parity, emits GGDesign.icons. Zero deps. */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const SVG_DIR = resolve(HERE, 'libraries/svg-icons');
const ICONS_MANIFEST = resolve(HERE, 'libraries/icons/manifest.json');
const SVG_MANIFEST = resolve(HERE, 'libraries/svg-icons/manifest.json');
const LEGACY_APP = resolve(HERE, '../site/app.js');
const DEFAULT_OUT = resolve(HERE, 'generated/icons.js');

function fail(message) { throw new Error(message); }
function sha256(text) { return createHash('sha256').update(text).digest('hex'); }
function readJSON(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { fail('cannot read/parse ' + relative(HERE, file) + ': ' + e.message); }
}
function extractPath(svg, id) {
  const paths = [...svg.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)];
  if (paths.length !== 1) fail(id + ': expected exactly one <path d=...>, got ' + paths.length);
  return paths[0][1];
}
function parseSvg(svg, id) {
  if (!/^<svg\b[^>]*viewBox="0 0 16 16"/.test(svg)) fail(id + ': first svg must have viewBox 0 0 16 16');
  if (!/\bfill="currentColor"/.test(svg)) fail(id + ': fill must be currentColor');
  if (/<script|<style|<foreignObject|\bon[a-z]+=/i.test(svg)) fail(id + ': forbidden element/handler');
  if (/href\s*=|url\(/i.test(svg)) fail(id + ': external reference or url() not allowed');
  return extractPath(svg, id);
}
function legacyIcons() {
  if (!existsSync(LEGACY_APP)) return null;
  const app = readFileSync(LEGACY_APP, 'utf8');
  const block = app.match(/const ICONS = \{([\s\S]*?)\n\};/);
  if (!block) return null;
  const rows = [...block[1].matchAll(/^  ([a-zA-Z0-9]+): _oct\("([^"]+)"\),?$/gm)];
  const out = {};
  for (const r of rows) out[r[1]] = r[2];
  return out;
}

export function loadAndValidate() {
  const icons = readJSON(ICONS_MANIFEST), svgManifest = readJSON(SVG_MANIFEST);
  if (icons.library !== 'icons' || !Array.isArray(icons.items)) fail('icons manifest shape');
  if (svgManifest.library !== 'svg-icons' || !Array.isArray(svgManifest.items)) fail('svg-icons manifest shape');
  if (icons.items.length !== 25) fail('expected 25 semantic icons, got ' + icons.items.length);
  if (svgManifest.items.length !== 25) fail('expected 25 svg-icons entries, got ' + svgManifest.items.length);
  const svgs = new Map();
  for (const item of svgManifest.items) {
    if (!/^[a-z0-9-]+$/.test(item.id)) fail('svg id not kebab: ' + item.id);
    if (svgs.has(item.id)) fail('duplicate svg id: ' + item.id);
    if (item.viewBox !== '0 0 16 16' || item.grid !== 16) fail(item.id + ': viewBox/grid mismatch');
    if (item.kind !== 'octicons' || item.license !== 'MIT') fail(item.id + ': expected octicons/MIT');
    if (!item.source || item.source.repo !== 'primer/octicons') fail(item.id + ': missing upstream source');
    const file = resolve(SVG_DIR, item.path);
    if (!existsSync(file)) fail(item.id + ': missing file ' + item.path);
    const raw = readFileSync(file, 'utf8');
    if (sha256(raw) !== item.sha256) fail(item.id + ': sha256 mismatch vs manifest');
    if (Buffer.byteLength(raw) !== item.bytes) fail(item.id + ': bytes mismatch vs manifest');
    svgs.set(item.id, { meta: item, raw, d: parseSvg(raw, item.id) });
  }
  const onDisk = readdirSync(resolve(SVG_DIR, 'svg')).filter((f) => f.endsWith('.svg')).sort();
  const listed = svgManifest.items.map((x) => x.path.split('/').pop()).sort();
  if (JSON.stringify(onDisk) !== JSON.stringify(listed)) fail('svg/ directory and manifest differ');
  const ids = new Set(), keys = new Set(), summary = [];
  const legacy = legacyIcons();
  if (!legacy) fail('cannot read legacy ICONS from site/app.js for P2a parity');
  if (Object.keys(legacy).length !== 25) fail('legacy ICONS count != 25: ' + Object.keys(legacy).length);
  for (const item of icons.items) {
    if (!/^[a-z0-9-]+$/.test(item.id)) fail('icon id not kebab: ' + item.id);
    if (ids.has(item.id)) fail('duplicate icon id: ' + item.id); ids.add(item.id);
    if (!item.names || !item.names.zh || !item.names.en) fail(item.id + ': names.zh/en required');
    if (!item.category || !item.description || !item.defaultSize) fail(item.id + ': missing category/description/defaultSize');
    if (!svgs.has(item.svgId)) fail(item.id + ': svgId not found ' + item.svgId); const svg = svgs.get(item.svgId);
    if (!item.runtimeKey || keys.has(item.runtimeKey)) fail(item.id + ': runtimeKey missing/duplicate'); keys.add(item.runtimeKey);
    if (legacy[item.runtimeKey] !== svg.d) fail(item.id + ': legacy parity failed for ' + item.runtimeKey);
    for (const a of item.aliases || []) if (typeof a !== 'string') fail(item.id + ': bad alias');
    summary.push({ key: item.runtimeKey, d: svg.d });
  }
  for (const k of Object.keys(legacy)) if (!keys.has(k)) fail('legacy key not covered: ' + k);
  return { icons, svgManifest, summary };
}

export function render(summary, version) {
  const header = '/* AUTO-GENERATED by design-system/build-icons.mjs from libraries/{icons,svg-icons}@' + version + '; DO NOT EDIT. */\n';
  let body = '(function (root) {\n  root.GGDesign = root.GGDesign || {};\n  root.GGDesign.version = ' + JSON.stringify(version) + ';\n  root.GGDesign.icons = {\n';
  for (const row of summary) {
    const svg = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor"><path d="' + row.d + '"/></svg>';
    body += '    ' + JSON.stringify(row.key) + ': ' + JSON.stringify(svg) + ',\n';
  }
  return header + body + '  };\n})(typeof window !== "undefined" ? window : globalThis);\n';
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 && args[outIdx + 1] ? resolve(process.cwd(), args[outIdx + 1]) : DEFAULT_OUT;
  const { icons, summary } = loadAndValidate();
  const version = icons.version || '0.0.0';
  const js = render(summary, version);
  if (check) {
    if (!existsSync(out)) { console.error('design icons: missing generated file ' + relative(process.cwd(), out)); process.exit(1); }
    if (readFileSync(out, 'utf8') !== js) { console.error('design icons: generated drift at ' + relative(process.cwd(), out) + '; run node design-system/build-icons.mjs'); process.exit(1); }
    console.log('PASS design icons check: 25 icons, SVG lint + sha256 + legacy parity pass; generated file matches');
    return;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, js);
  console.log('design icons: 25 icons validated (SVG lint + sha256 + legacy parity), wrote ' + relative(process.cwd(), out));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); } catch (e) { console.error('design icons: ' + e.message); process.exit(1); }
}
