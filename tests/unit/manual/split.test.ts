import { describe, expect, it } from 'vitest';
import { splitManual } from '@/lib/manual/split';

const doc = [
  '# **INSTRUCTION MANUAL**',
  'Model BCM-500',
  '# **Introduction**',
  'Thank you for purchasing.',
  '# **1. Know Your Monitor**',
  'The display shows weight.',
  '# **2. Insert and Replace the Batteries**',
  'Open the cover.',
  '# **15. Troubleshooting**',
  'Err means step on again.',
].join('\n');

describe('splitManual', () => {
  it('splits on top-level headings, in order, grouping front matter', () => {
    const files = splitManual(doc);
    expect(files.map((f) => f.filename)).toEqual([
      '00-introduction-and-safety.md',
      '01-know-your-monitor.md',
      '02-insert-and-replace-the-batteries.md',
      '03-troubleshooting.md',
    ]);
    expect(files[0].content).toContain('Thank you for purchasing.');
    expect(files[0].content).toContain('Model BCM-500');
    expect(files[3].content).toContain('Err means step on again.');
  });

  it('strips conversion artifacts', () => {
    const files = splitManual('# **1. Know Your Monitor**\n## ~~**NOTES**~~\n<mark>Press SET</mark>\n## <mark>~~**NOTES**~~</mark>');
    const body = files.find((f) => f.filename.endsWith('know-your-monitor.md'))!.content;
    expect(body).toContain('## **NOTES**');
    expect(body).toContain('Press SET');
    expect(body).not.toMatch(/~~|<mark>|<\/mark>/);
  });

  it('keeps warnings verbatim', () => {
    const files = splitManual('# **6. How to Take a Measurement Accurately**\n### ⚠ **Caution**\n- DO NOT use this monitor with a cardiac pacemaker.');
    const body = files.find((f) => f.filename.includes('measurement-accurately'))!.content;
    expect(body).toContain('### ⚠ **Caution**');
    expect(body).toContain('- DO NOT use this monitor with a cardiac pacemaker.');
  });

  it('removes a subsection only when it is repeated word for word', () => {
    const md = [
      '# **Important Safety Information**',
      '## **Battery Usage**',
      '- Rinse with water.',
      '## **Battery Usage**',
      '- Rinse with water.',
      '## **Battery Usage**',
      '- ONLY use AAA alkaline batteries.',
    ].join('\n');
    const body = splitManual(md)[0].content;
    expect(body.match(/- Rinse with water\./g)).toHaveLength(1);
    expect(body).toContain('- ONLY use AAA alkaline batteries.');
    expect(body.match(/## \*\*Battery Usage\*\*/g)).toHaveLength(2);
  });

  it('starts each file with a plain title heading', () => {
    const files = splitManual(doc);
    expect(files[1].content.startsWith('# Know Your Monitor\n')).toBe(true);
    expect(files[0].content.startsWith('# Introduction and Safety\n')).toBe(true);
  });
});
