#!/usr/bin/env node
'use strict';
// Guard de la salida publicada (public/, dist/): marcadores de estudio y PII.
//
// Fuente de los marcadores: la variable de entorno STUDY_MARKERS, un token
// por línea. En CI y en el deploy se rellena desde el secreto de Actions
// del mismo nombre. Este script no crea ese secreto.
//
// Si STUDY_MARKERS falta o queda vacío (solo líneas en blanco), el proceso
// termina con código 1 (falla cerrado). Así, un job sin el secreto no publica.
//
// Normalización: NFKC, minúsculas, sin marcas diacríticas. Guiones y
// subrayados se tratan como separación de palabras, igual que en el texto.
//
// Coincidencia, sin expresiones regulares derivadas de la lista:
// - si el token termina en "$", se exige palabra o frase completa
//   (todas las partes iguales a las del texto);
// - si no, las partes previas van exactas y la última, por prefijo
//   (la palabra del texto empieza por esa parte).
// La única coincidencia por expresión regular es la de PII genérica
// (correo, teléfono chileno, RUT), definida en este archivo.
//
// Se sustituyen por un espacio las rachas de 120 o más caracteres del
// alfabeto base64/url-safe (data URIs, sourcemaps, bundles empaquetados).
// Esas rachas no son texto y pueden formar, al azar, secuencias que
// coincidirían con un token.
//
// El registro imprime solo el índice numérico (1-based, en el orden de
// las líneas no vacías) y el conteo, o el nombre de la categoría PII y
// su conteo. Nunca el token, un hash, un prefijo ni la línea que coincidió.
//
// Recorre el árbol indicado (por defecto: la raíz del repo), sin entrar en
// node_modules ni .git. Incluye dist/, tests/ y docs/ si están presentes.
//
// Uso: STUDY_MARKERS='…' node scripts/check-study-markers.cjs [dir ...]
//      Por defecto revisa "." (raíz del repo).
// PII: los únicos teléfonos sintéticos exentos son los de
// SYNTHETIC_PHONE_ALLOWLIST en qa-no-pii.mjs (misma fuente, valores exactos
// vía isAllowlisted). No se excluyen archivos enteros. Un correo solo se
// exime si el dominio es exactamente vientonorte.io.
//
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TEXT = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.css',
  '.map', '.svg', '.txt', '.webmanifest', '.xml', '.md', '.vtt', '.csv',
]);

function fold(s) {
  return s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function tokenize(s) {
  return fold(s).split(/[^a-z0-9]+/).filter(Boolean);
}

function parseMarkers(raw) {
  if (raw == null) return null;
  const markers = [];
  for (const line of String(raw).split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const whole = trimmed.endsWith('$');
    const body = whole ? trimmed.slice(0, -1).trim() : trimmed;
    const parts = tokenize(body);
    if (!parts.length) continue;
    markers.push({ parts, prefixLast: !whole });
  }
  return markers;
}

function countPhrase(words, parts, prefixLast) {
  const k = parts.length;
  if (!k || words.length < k) return 0;
  let n = 0;
  for (let i = 0; i <= words.length - k; i++) {
    let ok = true;
    for (let j = 0; j < k; j++) {
      const w = words[i + j];
      const p = parts[j];
      if (j === k - 1 && prefixLast) {
        if (!w.startsWith(p)) { ok = false; break; }
      } else if (w !== p) { ok = false; break; }
    }
    if (ok) n++;
  }
  return n;
}

// Un RUT no cuenta si el dígito verificador va seguido de otro dígito
// (evita IDs o fechas numéricas más largas).
const PII = [
  { id: 'email', re: /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/g, ignore: /@\d+x\.(png|jpe?g|webp|gif|svg)$/ },
  { id: 'telefono-cl', re: /\+?56\s?9\d{8}/g },
  { id: 'rut', re: /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dk](?!\d)/g },
];

const SKIP_DIRS = new Set(['node_modules', '.git']);

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(p, out);
    } else if (TEXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}


const ALLOWED_EMAIL_DOMAIN = 'vientonorte.io';

function isAllowedEmail(addr) {
  const at = String(addr).lastIndexOf('@');
  if (at < 0) return false;
  return String(addr).slice(at + 1).toLowerCase() === ALLOWED_EMAIL_DOMAIN;
}

async function main() {
  const { SYNTHETIC_PHONE_ALLOWLIST, isAllowlisted } = await import('./qa-no-pii.mjs');

const markers = parseMarkers(process.env.STUDY_MARKERS);
if (!markers || !markers.length) {
  console.error('check-study-markers: STUDY_MARKERS ausente o vacío; fallando cerrado');
  process.exit(1);
}

const dirs = process.argv.slice(2);
if (!dirs.length) dirs.push('.');

const markerTotals = markers.map(() => 0);
const piiTotals = Object.fromEntries(PII.map((p) => [p.id, 0]));
let files = 0;

for (const d of dirs) {
  const abs = path.resolve(ROOT, d);
  if (!fs.existsSync(abs)) {
    console.error('check-study-markers: no existe ' + d);
    process.exit(2);
  }
  for (const f of walk(abs, [])) {
    files++;
    // Rachas ≥120 del alfabeto base64/url-safe se descartan (ver cabecera).
    const text = fold(fs.readFileSync(f, 'utf8')).replace(/[a-z0-9+/=_-]{120,}/g, ' ');
    const words = tokenize(text);
    for (let i = 0; i < markers.length; i++) {
      markerTotals[i] += countPhrase(words, markers[i].parts, markers[i].prefixLast);
    }
    for (const p of PII) {
      const hits = (text.match(p.re) || []).filter((h) => {
        if (p.ignore && p.ignore.test(h)) return false;
        if (p.id === 'email' && isAllowedEmail(h)) return false;
        if (p.id === 'telefono-cl' && isAllowlisted(h.replace(/\D/g, ''), SYNTHETIC_PHONE_ALLOWLIST)) return false;
        return true;
      }).length;
      piiTotals[p.id] += hits;
    }
  }
}

console.log('check-study-markers: ' + files + ' archivos revisados en ' + dirs.join(', '));
for (let i = 0; i < markers.length; i++) console.log('  ' + (i + 1) + ': ' + markerTotals[i]);
for (const p of PII) console.log('  ' + p.id + ': ' + piiTotals[p.id]);

const failed = markerTotals.some((n) => n > 0) || Object.values(piiTotals).some((n) => n > 0);
if (failed) {
  console.error('FALLA: hay coincidencias (solo conteos por índice o categoría PII)');
  process.exit(1);
}
console.log('OK: 0 coincidencias');
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
