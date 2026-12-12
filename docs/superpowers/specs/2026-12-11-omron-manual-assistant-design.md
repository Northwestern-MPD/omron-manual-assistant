# Omron BCM-500 Manual Assistant: Design

Date: December 11, 2026
Course: Northwestern MPD2, Applied AI for Product Builders, Assignment 5

## What this is and why

People who own the Omron BCM-500 Body Composition Monitor and Scale often get stuck while setting it up or using it. Common sticking points are pairing it with their phone, setting up a user profile, figuring out an error code, or standing on it the right way. The manual has the answers, but it's long and hard to search when you're standing next to the scale.

This app, which I named **Ask My Scale**, lets them ask a question in plain language and get an answer that comes only from the manual. It's an independent class project and isn't affiliated with Omron.

The people using it are patients, so their safety and privacy come before features. When the app can't help, it says so kindly and points them to someone who can.

I first built this as an n8n workflow: one Claude Sonnet agent that searched the manual in Supabase. This version rebuilds it as a real app with a team of Claude managed agents. The assignment rules out RAG (embeddings and vector search), so the agent reads the manual files directly instead.

## Guiding principle: time to trusted value

What matters most is how quickly a patient gets an answer they can trust, not just how quickly they get an answer.

Every message goes through a safety check, a hand-off between agents, and a privacy cleanup before anything is saved. Each step adds a little time. I'm choosing that on purpose. For something people use around their health, a safe answer from the manual that arrives a few seconds later is worth more than a fast one they can't rely on. When speed and trust pull in different directions, trust wins.

## What a patient can do

1. Sign in with a link sent to their email and read a short privacy notice before asking anything. (I planned Google sign-in too, but it was first on my cut list and I cut it.)
2. Ask a setup or usage question and get an answer from the manual. The answer includes any safety warnings that apply and says which part of the manual it came from.
3. Ask something the manual doesn't cover and get a kind, clear redirect.
4. Mention a worrying symptom and be told to get medical help first.
5. Come back to past conversations, which are saved with personal and health details removed, and delete all of them with one button.

The first version is a success if it passes every safety and privacy test, and if its answers are at least as good as my n8n version's.

## What's not in this version

- Reading measurements from the scale over Bluetooth.
- Other Omron devices, other languages, or voice.
- The Apple Watch report that shares the same Supabase table.
- Remembering anything about the patient other than their past conversations.
- Using the app without signing in. I'll revisit this if many people give up at the sign-in screen.

## What would count as failure, even if the app works

- Interpreting someone's readings, or giving medical advice of any kind.
- Saving personal or health information a patient typed, anywhere.
- Answering from anything other than the BCM-500 manual.
- Leaving out a safety warning the manual gives for that topic, for example about pacemakers, pregnancy, or wet feet.
- Sending someone with emergency symptoms anywhere other than 911 first.

## How the bot responds

Every message is sorted into one of four kinds. If it's unclear which kind a message is, it's treated as the more serious one.

**Emergency** (chest pain, trouble breathing, fainting, signs of a stroke, severe bleeding, thoughts of self-harm)
The bot replies with a fixed message, not one an AI writes: "Please call 911 or go to the nearest emergency room now." It says nothing else and doesn't answer any device question in that message.

**Urgent but not an emergency** (feeling unwell, dizziness, unusual swelling, worry about a symptom)
The bot starts with "Please contact your doctor right away." If the patient also asked about the device, it answers after that line.

**Not covered by the manual** (for example, "Is 32% body fat bad for me?", other products, general health)
The bot is warm and clear. It:
- says it can't answer that
- suggests Omron customer care at 1-800-634-4350 for device problems, or their doctor for health questions
- ends with two or three example questions it can answer

**Covered by the manual** (pairing, error codes, user setup, how to stand on the scale, batteries, cleaning)
The bot answers only from the manual, includes every related safety warning even if nobody asked, and names the part of the manual it used.

**Questions about a reading.** The manual includes charts that label body fat by age and sex as Low, Normal, High or Very High, which the scale shows as −, 0, + and ++. The bot can explain what those symbols mean and that the manual's charts sit behind them. It never places a patient's own number in a category or says whether a reading is good or bad, and it never asks for their age or sex. For what a reading means for them, it points them to their doctor.

The bot never tries to judge how serious a symptom is beyond these simple keyword checks. If the manual doesn't cover a device question, the bot doesn't guess.

## The options I considered

**Option A: A managed agent answers patients (chosen).** A Claude managed agent called the Manual Guide answers each question. It reads the manual files directly and hands work to two helper agents: one checks safety, the other cleans up personal details. This fits the assignment and avoids the need for RAG. The cost is that answers are a little slower, and patient messages pass briefly through Anthropic's servers. I handle that by removing identifying details first and deleting each conversation from Anthropic's side afterward.

**Option B: My own code answers, and the managed agent only works behind the scenes.** This would be faster and would keep patient messages out of the managed agent completely. But it doesn't really port the agent, which is the point of the assignment.

**Ruled out: sending the whole manual with every question.** It's expensive on every message, and it isn't really an agent.

I chose Option A.

## How it's built

### Tech stack

The app uses the tools the course recommends: Next.js, TypeScript, React and Tailwind for the website; Vercel Functions for the back end; Supabase for sign-in and the database; and Vercel for hosting. There's no OpenAI and no vector search.

### The agent team

| Agent | Model | What it does |
|---|---|---|
| **Manual Guide** (main) | Claude Sonnet 5.5 | Leads the conversation. For every message, it first asks Safety Triage what kind of message it is, then answers from the manual, then sends the exchange to the Redactor. |
| **Safety Triage** (helper) | Claude Haiku 5.5 | Decides which of the four kinds the message is. |
| **Redactor** (helper) | Claude Haiku 5.5 | Removes personal and health details before anything is saved. When unsure, it removes more rather than less. |

The main agent gets the more capable model because it does the real reasoning over the manual, and Sonnet is also what my n8n version used. The two helpers do simple, narrow jobs, so they use the faster and cheaper model. I said I'd switch the main agent to Opus if Sonnet missed safety warnings in testing. It didn't, so it stays on Sonnet.

All three run as Claude managed agents. The Manual Guide can only hand work to these two helpers. It can only read the manual files: it has no web access and can't run commands.

### Safety checks the app does itself

The main agent decides when to call its helpers, but patient safety shouldn't depend on that decision alone. So the app adds its own checks:

- **Before the agent sees the message,** the app looks for emergency words. If it finds any, it shows the 911 message right away, with no AI involved.
- **After the agent answers,** the app confirms the safety check actually ran. If it didn't, the app falls back on its own keyword check and adds "Please contact your doctor right away" when needed. If the safety check finds an emergency the keywords missed, the app throws away the agent's answer and shows the fixed 911 message instead.
- **Before saving,** the app only saves what the Redactor cleaned up. If the cleanup didn't happen or failed, nothing from that message is saved.

These checks and the hand-offs make each answer slower. That's the trade-off described under the guiding principle.

### The manual

The manual comes from the markdown version in my `Reference-document-` GitHub repo, the same file my n8n workflow used. It's split into 23 files, one per chapter. I read them against the real manual before the app used them, to make sure nothing was missing and nothing from the Apple Watch report had slipped in. The files are uploaded to Anthropic once and attached to each conversation, where the Manual Guide can search and read them.

### What happens when a patient sends a message

1. The app checks that they're signed in and have accepted the privacy notice. Messages over 2,000 characters are turned away kindly, unless they contain emergency words.
2. It removes obvious identifiers such as emails, phone numbers, dates and addresses.
3. It checks for emergency words. If it finds any, it shows the 911 message and stops.
4. It sends the cleaned message to the Manual Guide, which checks safety, answers from the manual, and has the Redactor clean up the exchange.
5. While this happens, the patient sees a short checklist: "Checking your question", "Reading your manual", "Writing your answer". The answer appears in one piece once the safety check is done. I first planned to show it word by word, but that could show text before the app knew whether the message was an emergency.
6. Only the cleaned-up version is saved. If cleanup failed, nothing is saved.
7. If anything fails, or there's no answer within about two minutes, the patient sees a short apology with the customer care number and a "Try again" button.

**What gets removed:** anything the patient revealed about themselves or someone else, such as names, contact details, dates, conditions, medications, pregnancy, devices, symptoms or readings. It's also removed when the bot's reply repeats it, so "Since you have a pacemaker…" is saved as "Since you have [health detail removed]…".

**What stays:** the manual's own words, including its warnings, such as "Do not use this scale if you have a pacemaker."

The patient's original words are never saved to the database or written to logs.

### Protecting conversations

- Each conversation has its own session with the managed agent, so follow-up questions keep their context.
- The session is deleted from Anthropic's side when the patient starts a new conversation, deletes their history, or is inactive for 30 minutes. A scheduled job in Supabase checks every 10 minutes for inactive sessions.
- When a patient reopens an old conversation, they see the cleaned-up history. If they ask something new there, a fresh session starts.

### What's stored

- Whether and when the patient accepted the privacy notice.
- Their conversations: a cleaned-up title and when they were last active.
- The cleaned-up messages, plus which of the four kinds each one was.
- A count of failed cleanups, with no text.
- A short list of Anthropic session ids still waiting to be deleted, if a deletion failed. The cleanup job retries them.

Each patient can only ever see their own data; the database itself enforces this. There's nowhere to store original, uncleaned text. Deleting history removes everything, including any open session on Anthropic's side.

### Privacy notice

Shown before the first question, in plain words:

- This assistant answers questions about using your Omron BCM-500 scale, using its manual. It can't give medical advice.
- We save your past questions and answers so you can come back to them. Before saving, we remove personal and health details. Please don't type your name, contact details or health information.
- To sign you in, we store your email address.
- Your messages are processed by Anthropic, the company that makes Claude, to generate answers.
- You can delete your history at any time.
- In an emergency, call 911.

### Screens

The screens are sign-in, the privacy notice, the chat, the history list (with a read-only view of each past conversation), and a confirmation before deleting history. I designed them with Impeccable after the back end worked. The design assumes a patient on a phone, standing next to the scale: large text, short answers, and an emergency message that looks clearly different from everything else.

The look borrows from the zone sheets heart-failure clinics give patients: yellow means call your doctor, red means call 911. Answers from the manual are marked "From your manual · Safety checked" instead of "green zone", because a manual answer can still be a warning, like the one about pacemakers. Every marker uses an icon and words as well as colour. The full design system is in `DESIGN.md`.

## Testing

- Every piece of the safety and privacy logic gets a test written before the code. There are 190 unit tests, all passing.
- A set of 34 test messages checks the safety sorting against the real model. Every emergency must be caught. Result: 34 of 34 correct, all 8 emergencies caught.
- A set of 32 test messages full of personal details checks the cleanup. Nothing may slip through, and the manual's warnings must stay intact. Result: 0 leaks and no warnings lost.
- 11 questions were sent to both my n8n bot and the new app and compared side by side (`tests/evals/comparison.md`). I had planned to reuse questions from my old n8n chats, but those were all about the Apple Watch report, so I wrote new ones. The new app matched n8n on accuracy and did better on the three safety questions. n8n was faster.
- After the screens were built, I ran a heuristic evaluation: Nielsen's 10 usability heuristics plus accessibility, judged through a patient's eyes and walked through as real patient scenarios on a phone (`docs/heuristic-evaluation.md`). Anything that could confuse, mislead or harm a patient was fixed before launch.
- Because this is a healthcare app, it has to work for people with disabilities, as the ADA expects. I scanned the live app with AudioEye's free accessibility scan, which checks against WCAG. It found two issues: control borders too faint for people with low vision, and no "Skip to main content" link for keyboard users. I fixed both across the whole app, with tests (`docs/heuristic-evaluation.md`).
- Tests are never skipped or weakened just to make them pass.

## What I'll watch after launch

- How long it takes a patient to get an answer they can act on.
- How many people give up at sign-in.
- How messages split across the four kinds.
- How often cleanup fails.
- Device questions the manual couldn't answer, which show gaps in the manual files.

## Things to know

- Claude managed agents aren't covered by HIPAA. This is a class project, and it shouldn't be offered to real patients without a proper compliance review.
- I'm reusing my existing Supabase project, "Class activity," because my account is at its project limit. The app doesn't touch the old manual table.
- There's no Anthropic API key at all. The app signs in to Claude through the course's Workload Identity Federation, using the identity Vercel gives the app. The Supabase keys and the cleanup job's secret are stored only in Vercel's private settings and Supabase's vault, never in the code.
- Due December 12, 2026. My cut list, in order, was Google sign-in, then asking new questions inside old conversations, then shrinking the test sets to 20 messages each. Only Google sign-in was cut. Safety checks, cleanup and the privacy notice were never on the list.

## Decisions made

| Decision | Why |
|---|---|
| Trust comes before speed | Patients rely on this around their health |
| A kind redirect when the manual doesn't cover something | No patient is left stuck |
| 911 for emergencies, the doctor for urgent symptoms | Calling a doctor's office can cost time in a real emergency |
| Sign-in is required | It keeps context and gives people a reason to come back |
| Only cleaned-up conversations are saved | It's a device helper, not a health record |
| Full cleaned conversations, not summaries | Nothing important is lost |
| A managed agent answers patients | It fits the assignment and reads the manual without RAG |
| The main agent hands work to the two helpers | A real agent team, with the main agent leading |
| The app adds its own safety checks | Safety can't depend only on the agent's choices |
| The emergency message is fixed text | It must never vary or fail |
| The Manual Guide can only read the manual | Answers come only from the manual |
| Sonnet for the main agent, Haiku for the helpers | Capability where it matters, speed and cost elsewhere |
| Explain the −/0/+/++ symbols, but never place a patient's own reading in a category | Helpful about the device without interpreting results or collecting age and sex |
| Show the answer whole, after the safety check, with a progress checklist | No text appears before the app knows whether it's an emergency |
| Sign-in links work in whichever browser opens them | Testing showed links failing when Gmail opened them in a different browser |
| Its own name, Ask My Scale, and "Not affiliated with Omron" on every screen | It must never pass for an official Omron product |

## Settled during the build

- **How the manual reaches the agent:** the 23 chapter files are uploaded to Anthropic once and attached to every conversation, read-only.
- **The emergency words:** the list is in the code and covered by unit tests. It's a first line of defence only. The Safety Triage agent catches what the keywords miss, and the 34-message test checks that agent.
- **Asking again in an old conversation:** a fresh session starts, and the cleaned-up history goes in with the first new message so the agent has the context.
