#!/usr/bin/env node
'use strict';
// Guard: falla si la salida publicada contiene marcadores de estudio
// (scripts/study-markers.txt), correos, teléfonos chilenos o RUT.
// Solo imprime conteos por marcador y por archivo; nunca la línea que coincide.
// Uso: node scripts/check-study-markers.cjs [dir ...]   (por defecto: public)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TEXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.css', '.map', '.svg', '.txt', '.webmanifest', '.xml', '.md', '.vtt', '.csv']);

function fold(s) {
  return s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

const markers = fs.readFileSync(path.join(__dirname, 'study-markers.txt'), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && l[0] !== '#')
  .map((src) => ({ name: src, re: new RegExp(fold(src), 'g') }));

const structural = [
  { name: 'email', re: /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/g, ignore: /@\d+x\.(png|jpe?g|webp|gif|svg)$/ },
  { name: 'telefono-cl', re: /\+?56\s?9\d{8}/g },
  { name: 'rut', re: /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dk]/g },
];

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (TEXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

const dirs = process.argv.slice(2);
if (!dirs.length) dirs.push('public');
const totals = {};
const perFile = {};
let files = 0;
for (const d of dirs) {
  const abs = path.resolve(ROOT, d);
  if (!fs.existsSync(abs)) { console.error('check-study-markers: no existe ' + d); process.exit(2); }
  for (const f of walk(abs, [])) {
    files++;
    // Se ignoran bloques base64/hash largos (data URIs, mapas): coincidencias al azar.
    const text = fold(fs.readFileSync(f, 'utf8')).replace(/[a-z0-9+/=_-]{120,}/g, ' ');
    for (const m of markers.concat(structural)) {
      const hits = (text.match(m.re) || []).filter((h) => !(m.ignore && m.ignore.test(h))).length;
      if (!hits) continue;
      totals[m.name] = (totals[m.name] || 0) + hits;
      const rel = path.relative(ROOT, f);
      perFile[rel] = (perFile[rel] || 0) + hits;
    }
  }
}
console.log('check-study-markers: ' + files + ' archivos revisados en ' + dirs.join(', '));
for (const m of markers.concat(structural)) console.log('  ' + m.name + ': ' + (totals[m.name] || 0));
const bad = Object.keys(totals).length;
if (bad) {
  console.error('FALLA: coincidencias por archivo (solo conteos):');
  for (const [f, n] of Object.entries(perFile)) console.error('  ' + f + ': ' + n);
  process.exit(1);
}
console.log('OK: 0 coincidencias');
