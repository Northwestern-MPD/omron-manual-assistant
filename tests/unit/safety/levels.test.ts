import { describe, expect, it } from 'vitest';
import { CUSTOMER_CARE_PHONE, EMERGENCY_MESSAGE, URGENT_LINE, maxLevel } from '@/lib/safety/levels';

describe('maxLevel', () => {
  it('picks the more urgent level', () => {
    expect(maxLevel('in_manual', 'urgent')).toBe('urgent');
  });

  it('defaults to in_manual when nothing is known', () => {
    expect(maxLevel(null, undefined)).toBe('in_manual');
  });

  it('orders emergency above urgent above out_of_scope', () => {
    expect(maxLevel('out_of_scope', 'emergency', 'urgent')).toBe('emergency');
    expect(maxLevel('out_of_scope', 'in_manual')).toBe('out_of_scope');
  });
});

describe('fixed safety copy', () => {
  it('matches the approved wording exactly', () => {
    expect(EMERGENCY_MESSAGE).toBe('Please call 911 or go to the nearest emergency room now.');
    expect(URGENT_LINE).toBe('Please contact your doctor right away.');
    expect(CUSTOMER_CARE_PHONE).toBe('1-800-634-4350');
  });
});
