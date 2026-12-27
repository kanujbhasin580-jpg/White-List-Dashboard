// Prepares the White List Dashboard's data for the website.
//
// GitHub runs this each time the site is published (see .github/workflows/static.yml). It reads
// data/portfolios.xlsx with the very same reading and extraction code that is inside index.html, and writes
// the result to data/portfolios.json, which the dashboard downloads instead of the much larger Excel file.
// The Excel file stays the only source: data/portfolios.json is never stored in the repository, only
// published next to it. If this script fails, the site is still published and the dashboard reads the Excel
// file itself, exactly as before.
//
// Run it locally with:  node tools/build-data.mjs   (Node 20 or later, from the repository's top folder)
import fs from 'node:fs';
import vm from 'node:vm';

const page = fs.readFileSync('index.html', 'utf8');
const part = (from, to) => {
  const a = page.indexOf(`/* ---- ${from} ---- */`), b = page.indexOf(`/* ---- ${to} ---- */`);
  if (a < 0 || b < a) throw new Error(`index.html does not have the ${from} part this script needs.`);
  return page.slice(a, b);
};
const colLetter = /\n {2}U\.colLetter = \(n\) => \{[\s\S]*?\n {2}\};/.exec(page);
const source = /<script id="hpi-source" type="application\/json">([\s\S]*?)<\/script>/.exec(page);
if (!colLetter || !source) throw new Error('index.html is not the White List Dashboard.');

// the few browser objects the reading code looks at
const HPI = { util: { int: (v) => String(v) } };
const ctx = vm.createContext({
  window: { HPI }, HPI, console, performance, setTimeout, clearTimeout, URL, TextEncoder, TextDecoder, TextDecoderStream,
  DecompressionStream, TransformStream, Blob, Response, crypto: globalThis.crypto,
  document: { getElementById: (id) => (id === 'hpi-source' ? { textContent: source[1] } : null) },
  location: { href: 'https://localhost/', protocol: 'https:' },
});
vm.runInContext(`(function () { const U = HPI.util; ${colLetter[0]} })();`, ctx);
vm.runInContext(part('09_import.js', '09b_sheet.js'), ctx);
vm.runInContext(part('09b_sheet.js', '10_overview.js'), ctx);

const xlsx = 'data/portfolios.xlsx';
const bytes = new Uint8Array(fs.readFileSync(xlsx));
const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
const t0 = performance.now();
const raw = await HPI.sheet.prepare(bytes, { name: 'portfolios.xlsx', sha256: hash, commit: process.env.GITHUB_SHA || null });
const out = 'data/portfolios.json';
fs.writeFileSync(out, JSON.stringify(raw));
console.log(`${out}: ${raw.rows.length} rows, ${raw.months.length} months (${raw.months[0]} to ${raw.months[raw.months.length - 1]}), ` +
  `${raw.issues.length} import issues, fingerprint ${raw.source.sha256.slice(0, 16)}, ${(fs.statSync(out).size / 1048576).toFixed(2)} MB, ` +
  `read in ${Math.round(performance.now() - t0)} ms`);
