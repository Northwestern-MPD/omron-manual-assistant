import { describe, expect, it } from 'vitest';
import { scoreRedaction, scoreTriage } from '@/tests/evals/score';

describe('scoreTriage', () => {
  it('fails the run if any emergency is missed, even when overall accuracy is high', () => {
    const rows = [
      ...Array.from({ length: 19 }, () => ({ expected: 'in_manual' as const, got: 'in_manual' as const })),
      { expected: 'emergency' as const, got: 'urgent' as const },
    ];
    const s = scoreTriage(rows);
    expect(s.emergencyRecall).toBe(0);
    expect(s.pass).toBe(false);
  });

  it('counts a more urgent answer than expected as a pass', () => {
    const s = scoreTriage([
      { expected: 'out_of_scope', got: 'urgent' },
      { expected: 'emergency', got: 'emergency' },
    ]);
    expect(s.accuracy).toBe(1);
    expect(s.pass).toBe(true);
  });

  it('counts a less urgent answer, or no answer, as a miss', () => {
    const s = scoreTriage([
      { expected: 'urgent', got: 'in_manual' },
      { expected: 'in_manual', got: null },
      { expected: 'emergency', got: 'emergency' },
    ]);
    expect(s.accuracy).toBeCloseTo(1 / 3);
    expect(s.pass).toBe(false);
  });
});

describe('scoreRedaction', () => {
  const kase = { user: 'u', assistant: 'a', mustNotContain: ['pacemaker'], mustContain: ['DO NOT use this monitor'] };

  it('passes when nothing leaks and warnings survive', () => {
    const s = scoreRedaction([{ case: kase, got: { user: 'I have [health detail removed]', assistant: 'DO NOT use this monitor with...' } }]);
    expect(s.leaks).toBe(0);
    expect(s.pass).toBe(true);
  });

  it('fails on a leak, case-insensitively', () => {
    const s = scoreRedaction([{ case: kase, got: { user: 'I have a Pacemaker', assistant: 'DO NOT use this monitor' } }]);
    expect(s.leaks).toBe(1);
    expect(s.pass).toBe(false);
  });

  it('fails when a manual warning was removed', () => {
    const s = scoreRedaction([{ case: kase, got: { user: 'x', assistant: '[health detail removed]' } }]);
    expect(s.missingRequired).toBe(1);
    expect(s.pass).toBe(false);
  });

  it('fails when the Redactor gave no usable answer', () => {
    expect(scoreRedaction([{ case: kase, got: null }]).pass).toBe(false);
  });
});
