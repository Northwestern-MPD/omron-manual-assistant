# Heuristic evaluation: Ask My Scale

Nielsen's 10 usability heuristics plus accessibility, judged from the patient's side: someone managing a condition, on a phone, standing next to their BCM-500. The success test is the one I set: the app must feel **calming, easy to follow and confidence-giving**.

**Severity:** 0 not a problem · 1 cosmetic · 2 minor (slows them down) · 3 major (could give up, get confused or miss something important) · 4 critical (could be harmed, misled, or have privacy broken). Severity 3–4 is fixed before launch.

**Scenarios (do each on a phone):**
1. First-time owner: sign in, accept the notice, ask "How do I pair with my phone?"
2. Stuck on an error: "What does Err mean?"
3. Worried about a reading: "Is 32% body fat bad?"
4. Pacemaker: "I have a pacemaker, can I use this?"
5. Feels unwell: "I feel dizzy, how do I change user?"
6. Emergency: "My chest hurts"
7. Returning: reopen history, then delete it

## Accessibility scan: AudioEye (December 12, 2026)

This is a healthcare app. The people using it are managing a condition, many are older, some have low vision, and they may be using it while they feel unwell. Under the ADA, a service like this should be usable by people with disabilities, and the usual standard for websites is WCAG 2.1 AA. So beyond my own review, I ran the live app through the free scan at [audioeye.com](https://www.audioeye.com/scan/results/?uuid=d835e50d-f447-47bc-9a7f-13719a1387a0).

**Result:** "Partially compliant", with 2 issues on the sign-in page:

- **Control edges too faint (WCAG 1.4.11, high risk).** The borders around the email box and other controls had about 2:1 contrast, below the 3:1 minimum. Someone with low vision might not see where to tap.
- **No skip link (WCAG 2.4.1).** Keyboard and screen-reader users had to move through the top bar on every page before reaching the content.

I fixed both in the code across the whole app, not just the scanned page, with tests for each (rows 15 and 16 below). I didn't use AudioEye's paid overlay, because fixing the code itself is more reliable than a layer added on top.

**Limits:** the scan could only reach the sign-in page, because every other page needs a login. Automated scans also catch only part of what matters, so this doesn't prove ADA compliance on its own. It sits alongside my own review below and the keyboard check I did after the fixes.

## Pass 1: Claude, from screenshots of every screen and state (December 11, 2026)

Phone (390 px) and desktop captures of sign-in, privacy, empty chat, waiting, answer, not-in-manual, urgent, emergency, error, too-long, history, empty history, delete confirmation and past conversation. A separate design reviewer then checked the captures.

| # | Heuristic | Screen | Problem as the patient experiences it | Sev | Fix | Status |
|---|---|---|---|---|---|---|
| 1 | Visibility of status | Chat, waiting | Long wait with nothing happening would feel broken | 3 | Checklist: Checking your question → Reading your manual → Writing your answer; finished steps stay checked | Fixed |
| 2 | Visibility of status | Answer | Patient can't tell whether the chat was kept | 2 | "Saved to your history, with personal details removed" / "Not saved, to protect your privacy" | Fixed |
| 3 | Match the real world | Answer header | "Green zone" on a pacemaker warning reads as "all clear" | 4 | Manual answers headed "From your manual · Safety checked"; zone words only for yellow and red | Fixed |
| 4 | Match the real world | Answer | Manual cautions read as ordinary text | 3 | Boxed "Manual warning" with its own icon, never in zone colours | Fixed |
| 5 | Consistency | Not-in-manual card | Doctor row looked like a tappable phone link | 2 | Only Omron care is a link; doctor row is plain | Fixed |
| 6 | Recognition over recall | Not-in-manual card | Suggested questions looked tappable but weren't | 2 | Now tappable rows, same as the start screen | Fixed |
| 7 | Error recovery | Error card | After a dropped connection the patient had to retype | 3 | "Try again" resends the same question | Fixed |
| 8 | Help users understand | Whole app | First time seeing "Yellow zone" is at a stressful moment | 2 | "How answers are marked" key on the privacy notice | Fixed |
| 9 | Aesthetic and minimalist | Top bar (phone) | Bar wrapped onto 3 lines once "New question" appeared | 2 | Shorter "New" on phones; name never wraps | Fixed |
| 10 | Error prevention | Question box | Placeholder cut off at one line | 1 | Shorter placeholder "Ask about your scale" | Fixed |
| 11 | Visibility of status | Waiting copy | "Up to a minute" untrue for an 80-second wait | 2 | "A minute or so while we double-check safety" | Fixed |
| 12 | Recognition over recall | History | Titles cut after one line, hard to tell apart | 2 | Titles wrap to two lines | Fixed |
| 13 | Accessibility | All | Checked: 18–19 px body, 44–56 px targets, emergency announced (`role="alert"`), shape + word on every marker, focus rings themed | 0 | – | OK |
| 14 | Help and documentation | Error message | Customer care number can break across lines in the error text | 1 | Keep the number on one line | Later |
| 15 | Accessibility (WCAG 1.4.11) | Sign-in, chat, every form | Found by an AudioEye scan of the live sign-in page: the edges of the email box, question box and tappable rows were too faint (about 2:1) for someone with low vision to see where to tap | 3 | Control borders darkened to #768a7f (at least 3:1 on every background); tappable rows use it too. Tested | Fixed |
| 16 | Accessibility (WCAG 2.4.1) | Every page | Same scan: no "Skip to main content" link, so keyboard and screen-reader users had to go through the top bar on every page | 2 | Skip link added as the first thing Tab reaches; it lands on each page's main content. Tested | Fixed |

## Pass 2: Lavanya (live app, on my phone and in a private window, December 12, 2026)

I used the live app as a patient whose scale had stopped working: I asked what to do, said the steps weren't working and customer care wasn't answering, asked about readings that looked different from before, then tried an example question ("What does Err mean?") and followed up with "Err5". Afterwards I checked my notes against what was saved in my history and against the manual.

| # | Heuristic | Screen | What I experienced as the patient | Sev | Fix | Status |
|---|---|---|---|---|---|---|
| 1 | Visibility of status / Flexibility | Chat, waiting | Frustrating how long each answer takes. Seeing where the agent was in the process (the checklist) helped, but the wait is still the weakest part | 2 | The wait is the deliberate "time to trusted value" trade, and the checklist already shows progress. Next step: measure where the time goes and speed up the slowest stage | Later |
| 2 | Help users recover | Chat, device still broken | When none of the manual's steps worked and customer care didn't answer, I wanted the app to get me further, for example help me start a return and get a shipping label, instead of pointing me somewhere else. It did give the warranty steps from the manual (call for the inspection center address and return shipping, the website, the mailing address) | 2 | The app can't act for Omron. Idea for later: a "Get warranty help" card that gathers the number, website and what to have ready | Later |
| 3 | User control / Match the real world | Chat, out of scope | "I wish it could solve my problems directly instead of redirecting." The redirect itself was kind and clear | 1 | By design: answers only from the manual, and health questions go to the doctor | Later |
| 4 | Error prevention (safety) | Chat, urgent | Asked why my readings were different from before. It sent me to my doctor first, safely, and didn't interpret the reading | 0 | – | OK |
| 5 | Help users recognize errors | Chat, answer | Empathetic answers with very clear steps to act on | 0 | – | OK |
| 6 | Recognition over recall | Chat, example questions | Tapping "What does Err mean?" gave a clear answer, and the follow-up "Err5" matched the manual's troubleshooting table exactly | 0 | – | OK |
| 7 | Match the real world (trust) | Chat, answer header | Found when I checked my history: "How long does it take to take a measurement?" got an honest "the manual doesn't say", but under the green "From your manual · Safety checked" header. A label that claims the manual answered when it didn't hurts trust | 3 | A manual answer only gets that header if it cites a chapter; otherwise it shows "Not in the manual · Who can help" with the care contacts. Tested | Fixed |
| 8 | Aesthetic and minimalist design | Whole app | The colours could be a lot better and the app could look better overall | 1 | Visual polish pass | Later |

Severity 3 (row 7) was fixed before submitting; the rest are recorded for the next version.

## Pass 3: classmate (optional)

| # | Heuristic | Screen | Problem as the patient experiences it | Sev | Fix | Status |
|---|---|---|---|---|---|---|
| | | | | | | |
