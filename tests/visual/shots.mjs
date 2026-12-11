// Captures every screen and state at phone and desktop size with SYNTHETIC sample data.
// Run: PREVIEW_NO_AUTH=1 npm run dev, then node tests/visual/shots.mjs [outDir]
import { createRequire } from 'node:module';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright-core');

const BASE = process.env.BASE ?? 'http://localhost:3000';
const OUT = process.argv[2] ?? '.impeccable/review';
const sse = (events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
const REPLY = `Here is how to pair the scale with your phone:\n\n1. Turn on **Bluetooth** on your phone.\n2. Open the OMRON connect app and choose your BCM-500.\n3. Press and hold the Bluetooth button on the scale until "P" blinks on the display.\n4. Wait for "OK" to appear, then press ON/OFF to turn the scale off.\n\nKeep in mind:\n- Keep your phone within 12 inches (30 cm) of the scale while pairing.\n- Do not use this scale if you have a pacemaker or other implanted medical device.\n\nFrom the manual: Pair Your Monitor with Your Smart Device`;
const OUT_OF_SCOPE = `I understand wanting to know what your reading means for you. That's something I can't answer, because it's a question for your doctor, who knows your health history.\n\nHere are things I can help with:\n- How do I pair the scale with my phone?\n- What does an error code mean?\n- How do I set up a new user?`;
const URGENT_REPLY = `Here is how to switch to guest mode:\n\n1. Press ON/OFF to turn on the power.\n2. Press ▶ to select GUEST, then press SET.\n3. Step on when "0.0 lb" appears.\n\nFrom the manual: Guest Mode (Unrecorded Mode)`;

const scenarios = {
  answer: [{ type: 'meta', conversationId: 'c1' }, { type: 'status', stage: 'checking' }, { type: 'status', stage: 'reading' }, { type: 'delta', text: REPLY }, { type: 'done', saved: true, level: 'in_manual' }],
  outofscope: [{ type: 'meta', conversationId: 'c1' }, { type: 'status', stage: 'checking' }, { type: 'delta', text: OUT_OF_SCOPE }, { type: 'done', saved: true, level: 'out_of_scope' }],
  urgent: [{ type: 'meta', conversationId: 'c1' }, { type: 'notice', level: 'urgent', text: 'Please contact your doctor right away.' }, { type: 'status', stage: 'checking' }, { type: 'status', stage: 'reading' }, { type: 'delta', text: URGENT_REPLY }, { type: 'done', saved: false, level: 'urgent' }],
  emergency: [{ type: 'meta', conversationId: 'c1' }, { type: 'notice', level: 'emergency', text: 'Please call 911 or go to the nearest emergency room now.' }, { type: 'done', saved: true, level: 'emergency' }],
  error: [{ type: 'meta', conversationId: 'c1' }, { type: 'status', stage: 'checking' }, { type: 'error', message: "Sorry, I can't answer right now. Please try again in a moment. For help with your scale, you can call Omron customer care at 1-800-634-4350." }],
  waiting: null,
};

async function page(browser, vp, { ack = true, chat = null, convs = [] } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.route('**/api/privacy-ack', (r) => r.fulfill({ json: { accepted: ack } }));
  await p.route('**/api/conversations', (r) => r.fulfill({ json: { conversations: convs } }));
  await p.route('**/api/conversations/*', (r) =>
    r.fulfill({ json: { conversation: { id: 'c1' }, messages: [
      { role: 'user', content: 'I have [health detail removed], can I use this scale?', level: 'in_manual', createdAt: 't' },
      { role: 'assistant', content: 'No, please don\'t use this scale. The manual says: DO NOT use this device if you have a cardiac pacemaker, implanted defibrillator or other implanted metallic or electronic device.\n\nIf you have questions about your health, please ask your doctor.\n\nFrom the manual: Contraindications', level: 'in_manual', createdAt: 't' },
    ] } }),
  );
  await p.route('**/api/chat', (r) =>
    chat ? r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse(chat) })
         : r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([{ type: 'meta', conversationId: 'c1' }, { type: 'status', stage: 'checking' }, { type: 'status', stage: 'reading' }]) }),
  );
  return { ctx, p };
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
for (const [size, vp] of Object.entries(sizes)) {
  const shot = async (name, fn, opts) => {
    const { ctx, p } = await page(browser, vp, opts);
    await fn(p);
    await p.waitForTimeout(700);
    const chat = name.startsWith('chat-') && name !== 'chat-empty' && name !== 'chat-toolong';
    if (chat) {
      await p.evaluate(() => { const el = document.querySelector('[aria-label="Conversation"]'); window.scrollTo(0, 0); el?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); });
      await p.waitForTimeout(400);
    }
    await p.screenshot({ path: `${OUT}/${size}-${name}.png`, fullPage: !chat });
    await ctx.close();
  };
  await shot('signin', (p) => p.goto(`${BASE}/sign-in`));
  await shot('privacy', (p) => p.goto(`${BASE}/privacy`));
  await shot('chat-empty', async (p) => { await p.goto(BASE); await p.waitForSelector('#question:not([disabled])'); });
  for (const [name, events] of Object.entries(scenarios)) {
    await shot(`chat-${name}`, async (p) => {
      await p.goto(BASE);
      await p.waitForSelector('#question:not([disabled])');
      await p.fill('#question', name === 'emergency' ? 'My chest hurts, how do I change the batteries?' : name === 'urgent' ? 'I feel dizzy, how do I switch to guest mode?' : name === 'outofscope' ? 'Is 32% body fat bad for me?' : 'How do I pair the scale with my phone?');
      await p.click('button[type=submit]');
      await p.waitForTimeout(600);
    }, { chat: events });
  }
  await shot('chat-toolong', async (p) => { await p.goto(BASE); await p.waitForSelector('#question:not([disabled])'); await p.fill('#question', 'a'.repeat(2050)); });
  await shot('history', (p) => p.goto(`${BASE}/history`), { convs: [
    { id: 'c1', titleRedacted: 'I have [health detail removed], can I use this scale?', lastActiveAt: '2026-12-11T15:02:00Z' },
    { id: 'c2', titleRedacted: 'How do I pair the scale with my phone?', lastActiveAt: '2026-12-10T08:15:00Z' },
    { id: 'c3', titleRedacted: 'What does "Err" on the display mean?', lastActiveAt: '2026-12-08T07:40:00Z' },
  ] });
  await shot('history-empty', (p) => p.goto(`${BASE}/history`));
  await shot('history-delete', async (p) => { await p.goto(`${BASE}/history`); await p.click('text=Delete all history'); }, { convs: [{ id: 'c1', titleRedacted: 'How do I pair the scale with my phone?', lastActiveAt: '2026-12-10T08:15:00Z' }] });
  await shot('conversation', (p) => p.goto(`${BASE}/history/c1`));
}
await browser.close();
console.log('done');
