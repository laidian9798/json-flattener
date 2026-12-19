// Fastest Nested JSON Flattener to Dotted CSV
//
// Strategy (least CPU wins):
//   1. JSON.parse once — V8's parser beats any hand-written scanner.
//   2. One recursive walk flattens every row into two flat parallel arrays
//      (column name, finished CSV cell text) plus a row-start table, while a
//      null-prototype object collects the column set. Cells are escaped
//      during this single pass, so nothing is ever re-scanned or re-walked.
//   3. Column names are sorted with JavaScript's default sort() (UTF-16
//      code-unit order, exactly as the rules specify).
//   4. Each output line is built adaptively: sparse rows (few cells among
//      many columns) are assembled from comma runs sliced out of one big
//      comma string, so empty cells cost no per-cell work; denser rows fill
//      a pre-sized array and join(',') it.
//   5. All lines are joined once and written in a single write.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const name = readdirSync(inDir)[0];
const rows = JSON.parse(readFileSync(inDir + '/' + name, 'utf8'));

// Quote a field exactly when it holds a comma, a double quote, an LF or a
// CR, doubling any inner quotes. One regex scan decides; clean fields (the
// common case) pay only that scan.
const NEED_QUOTE = /[,"\n\r]/;
function esc(s) {
  return NEED_QUOTE.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// Flat storage for every leaf cell of every row, in row order.
const colsAll = [];
const valsAll = [];
const starts = new Array(rows.length + 1);
// Null-prototype so keys like __proto__ / constructor / toString are plain
// data, never inherited properties or prototype pollution.
const seen = Object.create(null);

// Flatten one (sub-)object, prefixing column names with the dotted path.
// Empty objects contribute nothing: the loop simply never runs for them.
// A null leaf still records its column, with an empty cell.
function walk(obj, prefix) {
  for (const k in obj) {
    const v = obj[k];
    const col = prefix === '' ? k : prefix + '.' + k;
    let val;
    if (typeof v === 'string') {
      // Empty strings are common in sparse data and never need quoting;
      // skip the regex scan for them entirely.
      val = v === '' ? '' : esc(v);
    } else if (v === null) {
      val = '';
    } else if (typeof v === 'object') {
      if (!Array.isArray(v)) {
        walk(v, col);
        continue;
      }
      // Arrays stay whole, as compact JSON text.
      val = v.length === 0 ? '[]' : esc(JSON.stringify(v));
    } else {
      // number or boolean: '' + v matches JSON.stringify's spelling
      // (1e+21, 1e-7, 0.000001, -0 -> "0", true / false).
      val = '' + v;
    }
    colsAll.push(col);
    valsAll.push(val);
    if (seen[col] === undefined) seen[col] = 1;
  }
}

for (let i = 0; i < rows.length; i++) {
  starts[i] = colsAll.length;
  walk(rows[i], '');
}
starts[rows.length] = colsAll.length;

const columns = Object.keys(seen);
columns.sort(); // default order: UTF-16 code units, as specified
const C = columns.length;

const lines = new Array(rows.length + 1);

if (C === 0) {
  // No columns anywhere: an empty header line and an empty line per row
  // (for [] that is a single LF).
  lines.fill('');
} else {
  const header = new Array(C);
  const index = Object.create(null);
  for (let i = 0; i < C; i++) {
    header[i] = esc(columns[i]);
    index[columns[i]] = i;
  }
  lines[0] = header.join(',');

  // One big comma string; a run of k commas is a cheap slice of it.
  const commas = ','.repeat(C);

  for (let r = 0; r < rows.length; r++) {
    const s = starts[r];
    const n = starts[r + 1] - s;
    if (n === 0) {
      lines[r + 1] = commas.slice(0, C - 1);
    } else if (C > n * 4) {
      // Sparse row: resolve column indices, insertion-sort the (few) pairs
      // by index, then stitch values together with comma runs. Empty cells
      // before, between and after the present ones are pure comma slices:
      // a value at index i after one at index j needs exactly i - j commas
      // between them, and the first/last need i and C - 1 - i.
      const idxs = new Array(n);
      const vs = new Array(n);
      for (let j = 0; j < n; j++) {
        idxs[j] = index[colsAll[s + j]];
        vs[j] = valsAll[s + j];
      }
      for (let a = 1; a < n; a++) {
        const ia = idxs[a];
        const va = vs[a];
        let b = a - 1;
        while (b >= 0 && idxs[b] > ia) {
          idxs[b + 1] = idxs[b];
          vs[b + 1] = vs[b];
          b--;
        }
        idxs[b + 1] = ia;
        vs[b + 1] = va;
      }
      let line = commas.slice(0, idxs[0]) + vs[0];
      for (let j = 1; j < n; j++) {
        line += commas.slice(0, idxs[j] - idxs[j - 1]) + vs[j];
      }
      line += commas.slice(0, C - 1 - idxs[n - 1]);
      lines[r + 1] = line;
    } else {
      // Dense row: fill a pre-sized array (holes join as empty cells).
      const cells = new Array(C);
      for (let j = 0; j < n; j++) {
        cells[index[colsAll[s + j]]] = valsAll[s + j];
      }
      lines[r + 1] = cells.join(',');
    }
  }
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, lines.join('\n') + '\n');
