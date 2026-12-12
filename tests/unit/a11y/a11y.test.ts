/**
 * Accessibility rules found by an AudioEye scan of the live sign-in page (WCAG 2.1):
 * 1.4.11 Non-text Contrast — control boundaries need 3:1 against what they sit on.
 * 2.4.1 Bypass Blocks — a "Skip to main content" link that lands on every page's main content.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

function token(name: string): string {
  const m = read('app/globals.css').match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token ${name} not found`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(join(root, p)).isDirectory()) return sourceFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

const files = [...sourceFiles('app'), ...sourceFiles('components')];

describe('control borders (WCAG 1.4.11)', () => {
  it('the control border colour has at least 3:1 contrast on every surface it sits on', () => {
    const border = token('line-strong');
    for (const surface of ['sheet', 'ground', 'zone-green-tint']) {
      expect(contrast(border, token(surface)), `line-strong on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('no tappable row or button uses the faint hairline as its only boundary', () => {
    const offenders: string[] = [];
    for (const f of files) {
      for (const cls of read(f).match(/className="[^"]*"/g) ?? []) {
        const interactive = /\bhover:/.test(cls);
        const faint = /\bborder-line(?=[\s"])/.test(cls);
        if (interactive && faint) offenders.push(`${f}: ${cls}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('skip link (WCAG 2.4.1)', () => {
  it('the layout starts with a "Skip to main content" link to #main', () => {
    const layout = read('app/layout.tsx');
    expect(layout).toMatch(/href="#main"[^>]*>\s*Skip to main content/);
  });

  it('every page main region has id="main" so the skip link lands on it', () => {
    const mains = files.flatMap((f) => (read(f).match(/<main\b[^>]*>/g) ?? []).map((m) => `${f}: ${m}`));
    expect(mains.length).toBeGreaterThan(0);
    expect(mains.filter((m) => !/id="main"/.test(m))).toEqual([]);
  });
});
