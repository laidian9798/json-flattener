# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/laidian9798/json-flattener/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/laidian9798/json-flattener/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the [Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce) bounty on [make.fun](https://make.fun): flatten a JSON array of (possibly nested) objects into one dotted-column CSV table, as fast as possible. Least CPU time wins.

## How it runs

`main.ts` (plain JavaScript, Node.js 22 standard library only) reads the single `<id>.in` file from `MAKEFUN_INPUT_DIR` (default `/input`) and writes `<id>.out` to `MAKEFUN_OUTPUT_DIR` (default `/output`).

## Algorithm

1. **Parse once.** `JSON.parse` is V8's native parser; no hand-written scanner beats it, so the input is decoded in one call.
2. **One flattening walk.** A recursive walk (nesting is at most 32 deep) visits every leaf exactly once and appends it to two flat parallel arrays — column name and finished CSV cell text — while a row-start table remembers where each row's cells begin. A null-prototype object collects the column set, so keys like `__proto__`, `constructor` or `toString` are ordinary data. Cells are converted and CSV-escaped during this same pass (strings as-is, numbers/booleans via `'' + v`, which matches `JSON.stringify`'s spelling, arrays via `JSON.stringify`, `null` as an empty cell that still names its column, empty objects naming no column), so nothing is ever re-scanned or re-walked.
3. **Sort columns** with JavaScript's default `sort()` — UTF-16 code-unit order, exactly as specified — and build a column-name → index map (also null-prototype).
4. **Build each line adaptively.** A sparse row (few present cells among many columns, e.g. the practice test's ~11 cells over 912 columns) insertion-sorts its few column indices and stitches the values together with comma runs sliced from one pre-built comma string, so hundreds of empty cells cost a slice instead of per-cell work. A denser row fills a pre-sized array (holes join as empty cells) and `join(',')`s it.
5. **Write once.** All lines are joined with LF (a trailing LF after the last line) and written in a single `writeFileSync`. Fields are quoted exactly when they contain a comma, a double quote, an LF or a CR, with inner quotes doubled.

## Complexity

Let *L* be the total number of leaf cells, *C* the number of distinct columns, *R* the number of rows and *B* the output size in bytes. The walk is O(*L*), sorting is O(*C* log *C*), and line building is O(*B*) overall — sparse rows pay O(*n*²) for *n* present cells (tiny in practice, and only chosen when *C* > 4*n*) instead of O(*C*) per row, which is where a naive table fill spends most of its time on wide inputs. Memory is O(*L* + *B*).

## License

MIT
