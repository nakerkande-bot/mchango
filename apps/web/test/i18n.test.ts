import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { EN } from "../src/lib/i18n/en.ts";
import { LN } from "../src/lib/i18n/ln.ts";
import { SW } from "../src/lib/i18n/sw.ts";

const tables = { SW, LN, EN };
const variables = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort().join();

test("chaque texte de tr(…) est traduit dans les trois langues", () => {
  const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `src/${f}`);
  const keys = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\btr\(("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string));
  assert.ok(keys.length > 300);
  for (const [name, table] of Object.entries(tables)) assert.deepEqual([...new Set(keys)].filter((k) => !table[k]), [], name);
});

test("les traductions gardent les mêmes variables", () => {
  for (const table of Object.values(tables)) for (const [k, v] of Object.entries(table)) assert.equal(variables(v), variables(k), k);
});
