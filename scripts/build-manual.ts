/**
 * Builds the cleaned BCM-500 manual files the Manual Guide agent reads.
 * Source: scripts/source/bcm500-manual.md (from the Reference-document- repo).
 * Output: manual/NN-<slug>.md, one file per chapter.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { splitManual } from '../lib/manual/split';

const root = path.resolve(__dirname, '..');
const source = readFileSync(path.join(root, 'scripts/source/bcm500-manual.md'), 'utf8');
const outDir = path.join(root, 'manual');

mkdirSync(outDir, { recursive: true });
for (const old of readdirSync(outDir)) if (old.endsWith('.md')) rmSync(path.join(outDir, old));

const files = splitManual(source);
let total = 0;
for (const file of files) {
  writeFileSync(path.join(outDir, file.filename), file.content);
  total += file.content.length;
}
console.log(`Wrote ${files.length} files, ${total} characters, to manual/`);
