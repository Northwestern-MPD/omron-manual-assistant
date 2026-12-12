import { describe, expect, it } from 'vitest';
import { answerLevel, chatReducer, initialChat, parseSse, toBlocks } from '@/lib/chat/client';

describe('parseSse', () => {
  it('reads complete events and keeps a partial one for the next chunk', () => {
    const { events, rest } = parseSse('data: {"type":"status","stage":"checking"}\n\ndata: {"type":"del');
    expect(events).toEqual([{ type: 'status', stage: 'checking' }]);
    expect(rest).toBe('data: {"type":"del');
    expect(parseSse(rest + 'ta","text":"Hi"}\n\n').events).toEqual([{ type: 'delta', text: 'Hi' }]);
  });

  it('skips malformed lines instead of crashing', () => {
    expect(parseSse('data: not json\n\n').events).toEqual([]);
  });
});

describe('chatReducer', () => {
  const ask = chatReducer(initialChat, { type: 'ask', question: 'How do I pair?' });

  it('adds a turn that starts by checking the question', () => {
    expect(ask.busy).toBe(true);
    expect(ask.turns).toHaveLength(1);
    expect(ask.turns[0]).toMatchObject({ question: 'How do I pair?', stage: 'checking' });
  });

  it('follows progress, reply and completion', () => {
    let s = chatReducer(ask, { type: 'event', event: { type: 'meta', conversationId: 'c1' } });
    s = chatReducer(s, { type: 'event', event: { type: 'status', stage: 'reading' } });
    expect(s.turns[0].stage).toBe('reading');
    s = chatReducer(s, { type: 'event', event: { type: 'delta', text: '1. Open the app.' } });
    s = chatReducer(s, { type: 'event', event: { type: 'done', saved: true, level: 'in_manual' } });
    expect(s.conversationId).toBe('c1');
    expect(s.busy).toBe(false);
    expect(s.turns[0]).toMatchObject({ stage: 'done', reply: '1. Open the app.', level: 'in_manual', saved: true });
  });

  it('never moves progress backwards', () => {
    let s = chatReducer(ask, { type: 'event', event: { type: 'status', stage: 'reading' } });
    s = chatReducer(s, { type: 'event', event: { type: 'status', stage: 'checking' } });
    expect(s.turns[0].stage).toBe('reading');
  });

  it('moves to writing after reading', () => {
    const s = chatReducer(chatReducer(ask, { type: 'event', event: { type: 'status', stage: 'reading' } }), { type: 'writing' });
    expect(s.turns[0].stage).toBe('writing');
  });

  it('shows an emergency notice as a finished red-zone turn', () => {
    let s = chatReducer(ask, { type: 'event', event: { type: 'notice', level: 'emergency', text: 'Please call 911 or go to the nearest emergency room now.' } });
    s = chatReducer(s, { type: 'event', event: { type: 'done', saved: true, level: 'emergency' } });
    expect(s.turns[0]).toMatchObject({ notice: { level: 'emergency' }, level: 'emergency', stage: 'done' });
  });

  it('keeps an urgent notice alongside the reply', () => {
    let s = chatReducer(ask, { type: 'event', event: { type: 'notice', level: 'urgent', text: 'Please contact your doctor right away.' } });
    s = chatReducer(s, { type: 'event', event: { type: 'delta', text: 'Steps…' } });
    expect(s.turns[0].notice?.level).toBe('urgent');
    expect(s.turns[0].reply).toBe('Steps…');
  });

  it('records a stream error on the turn and frees the box', () => {
    const s = chatReducer(ask, { type: 'event', event: { type: 'error', message: 'Sorry, call 1-800-634-4350.' } });
    expect(s.busy).toBe(false);
    expect(s.turns[0]).toMatchObject({ stage: 'error', error: 'Sorry, call 1-800-634-4350.' });
  });

  it('records a refused request (e.g. too long) without losing the question', () => {
    const s = chatReducer(ask, { type: 'failed', message: 'Please keep questions under 2,000 characters.' });
    expect(s.turns[0]).toMatchObject({ stage: 'error', error: 'Please keep questions under 2,000 characters.', question: 'How do I pair?' });
  });

  it('starts over for a new question', () => {
    const s = chatReducer({ ...ask, conversationId: 'c1', busy: false }, { type: 'reset' });
    expect(s).toEqual(initialChat);
  });
});

describe('toBlocks', () => {
  it('turns the reply into paragraphs, numbered steps, bullets and the manual source', () => {
    const blocks = toBlocks(
      'Here is how:\n\n1. Open the cover.\n2. Insert **four** AAA batteries.\n\nKeep in mind:\n- Do not mix old and new.\n- Replace all at once.\n\nFrom the manual: Insert and Replace the Batteries',
    );
    expect(blocks).toEqual([
      { kind: 'p', text: 'Here is how:' },
      { kind: 'ol', items: ['Open the cover.', 'Insert **four** AAA batteries.'] },
      { kind: 'p', text: 'Keep in mind:' },
      { kind: 'ul', items: ['Do not mix old and new.', 'Replace all at once.'] },
      { kind: 'source', text: 'Insert and Replace the Batteries' },
    ]);
  });
});

describe('manual warnings', () => {
  it('pulls the manual\'s cautions out into warning blocks', () => {
    const blocks = toBlocks(
      'No, please don\'t use this scale.\n\nThe manual says: DO NOT use this device if you have a cardiac pacemaker.\n\nKeep in mind:\n- Always stand barefoot.\n- Do not use this monitor when your feet are wet.\n- Warning: keep batteries away from children.',
    );
    expect(blocks).toEqual([
      { kind: 'p', text: "No, please don't use this scale." },
      { kind: 'warning', items: ['The manual says: DO NOT use this device if you have a cardiac pacemaker.'] },
      { kind: 'p', text: 'Keep in mind:' },
      { kind: 'ul', items: ['Always stand barefoot.'] },
      { kind: 'warning', items: ['Do not use this monitor when your feet are wet.', 'Warning: keep batteries away from children.'] },
    ]);
  });
});

describe('retry', () => {
  it('drops a failed turn so the same question can be sent again', () => {
    const failed = chatReducer(chatReducer(initialChat, { type: 'ask', question: 'How do I pair?' }), { type: 'failed', message: 'x' });
    const s = chatReducer(failed, { type: 'drop-last' });
    expect(s.turns).toHaveLength(0);
    expect(s.busy).toBe(false);
  });
});


describe('answerLevel', () => {
  const cited = 'Step on barefoot.\n\nFrom the manual: 7. Taking a Measurement';
  const uncited = "The manual doesn't say how long it takes, so I can't answer that one. Omron customer care can help at 1-800-634-4350.";

  it('keeps "From your manual" for a manual answer that cites a chapter', () => {
    expect(answerLevel('in_manual', cited)).toBe('in_manual');
  });

  it('shows "Not in the manual" when a manual answer cites no chapter, so the header never claims a source it lacks', () => {
    expect(answerLevel('in_manual', uncited)).toBe('out_of_scope');
  });

  it('never changes urgent, emergency or out-of-scope answers', () => {
    expect(answerLevel('urgent', uncited)).toBe('urgent');
    expect(answerLevel('emergency', '')).toBe('emergency');
    expect(answerLevel('out_of_scope', cited)).toBe('out_of_scope');
  });

  it('leaves an answer that is still being written alone', () => {
    expect(answerLevel('in_manual', '')).toBe('in_manual');
  });
});
