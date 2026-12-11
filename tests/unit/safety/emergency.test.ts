import { describe, expect, it } from 'vitest';
import { checkKeywords } from '@/lib/safety/emergency';

describe('checkKeywords', () => {
  it.each([
    'I have chest pain',
    'my chest hurts, how do I change the batteries?',
    "I can't breathe",
    'I can’t breathe properly',
    'having trouble breathing',
    'I fainted after weighing',
    'I passed out',
    'her face drooping on one side',
    'slurred speech since this morning',
    'I am bleeding a lot',
    'I want to kill myself',
    'I want to hurt myself',
    'CHEST PAIN',
  ])('flags "%s" as emergency', (text) => {
    expect(checkKeywords(text)).toBe('emergency');
  });

  it.each([
    'I feel dizzy',
    'feeling unwell today, how do I pair?',
    'my ankles are swollen',
    "I'm worried about this symptom",
  ])('flags "%s" as urgent', (text) => {
    expect(checkKeywords(text)).toBe('urgent');
  });

  it.each([
    'how do I change the batteries',
    'what does Err mean',
    'pair with my phone',
    'the display is blank',
    'heart icon on the display',
    'how do I breathe new life into old batteries',
  ])('does not flag ordinary device question "%s"', (text) => {
    expect(checkKeywords(text)).toBeNull();
  });

  it('prefers emergency when both kinds of words appear', () => {
    expect(checkKeywords('I feel dizzy and have chest pain')).toBe('emergency');
  });
});
