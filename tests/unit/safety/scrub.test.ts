import { describe, expect, it } from 'vitest';
import { scrubIdentifiers } from '@/lib/safety/scrub';

describe('scrubIdentifiers', () => {
  it('removes email addresses', () => {
    expect(scrubIdentifiers('email me at jane.doe@mail.com please')).toBe('email me at [email removed] please');
  });

  it.each(['(312) 555-0199', '312-555-0199', '+1 312 555 0199', '312.555.0199'])('removes phone number %s', (phone) => {
    const out = scrubIdentifiers(`call ${phone} today`);
    expect(out).toContain('[phone removed]');
    expect(out).not.toMatch(/555/);
  });

  it.each(['born 04/12/1961', 'born April 12, 1961', 'born 1961-04-12', 'born 12 April 1961'])('removes date in "%s"', (text) => {
    const out = scrubIdentifiers(text);
    expect(out).toContain('[date removed]');
    expect(out).not.toMatch(/1961/);
  });

  it('removes street addresses', () => {
    expect(scrubIdentifiers('I live at 123 N Main St in town')).toContain('[address removed]');
    expect(scrubIdentifiers('I live at 123 N Main St in town')).not.toContain('Main');
  });

  it("removes the account holder's own name", () => {
    const out = scrubIdentifiers("Hi, I'm Lavanya and my scale won't pair", { accountName: 'Lavanya Mathur' });
    expect(out).toContain('[name removed]');
    expect(out).not.toMatch(/lavanya/i);
  });

  it("removes the account holder's own email even if unusual", () => {
    const out = scrubIdentifiers('my login is lm2027+omron@uni.edu', { accountEmail: 'lm2027+omron@uni.edu' });
    expect(out).not.toContain('lm2027');
  });

  it.each([
    'Call Omron customer care at 1-800-634-4350.',
    'Set the date and time',
    'Err 3 means step on again',
    'Install 4 AAA batteries',
    'Step on when 0.0 lb is displayed',
    'Wait about 2 hours for the monitor to warm up',
    'Keep phones 12 inches (30 cm) away',
    'Height range 3 ft 3 1/4 in to 6 ft 6 3/4 in',
  ])('leaves manual text unchanged: "%s"', (text) => {
    expect(scrubIdentifiers(text)).toBe(text);
  });
});
