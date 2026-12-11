---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: ["app/history/page.tsx","app/sign-in/page.tsx","app/privacy/page.tsx"]
---

# Surface brief: Ask My Scale app (all screens)

Scope: sign-in, privacy notice, chat (fresh question box on return), history list + read-only conversation, delete-history confirmation. Mode: Operate. Audience: people managing a condition who weigh daily on a doctor's advice, on a phone next to the BCM-500. Job: get a trusted answer from the manual and get back to the routine. Success test (user's words): calming, easy to follow, gives confidence. Wait shows each step. Constraints: PRODUCT.md (fixed safety copy, not affiliated with Omron, no Omron look, WCAG 2.2 AA, 18px+ body, 44px targets).

## Direction contract

THESIS: The app speaks the language of the zone sheet heart-failure clinics hand out: green means carry on, yellow means call your doctor, red means call 911. Zones mark the patient's situation and nothing else. It refuses the default health-chat look (blue bubbles on white) and the alarm-red dashboard.

OWN-WORLD: Calm sheet-paper ground (cool off-white, faint sage tint), deep evergreen shell bar, ink near-black text. Three zone colours used only as state, each always paired with a shape and a word: green circle-check "From your manual · Safety checked" (not labeled a zone: a manual answer can still be a warning), yellow triangle "Yellow zone · call your doctor", red octagon "Red zone · call 911". Out-of-manual answers sit in a neutral "Your care contacts" box. Atkinson Hyperlegible throughout; checkbox rows like the printed sheet. Manual cautions (DO NOT, Warning, contraindications) sit in a bordered "Manual warning" box with its own icon, never in zone colours. Error cards offer "Try again". The privacy notice carries the zone key. Raises kept: state by shape + word, never colour alone; one colour reserved for "where you are now" (the active step); finished steps stay checked; the answer owns the screen.

STORY: The patient sees a calm screen with a big question box and three example questions, asks, watches a short checklist tick (Checking your question → Reading the manual → Writing your answer), then reads one answer card headed by its zone, with manual warnings boxed and the chapter cited. They trust it, act, and leave.

FIRST VIEWPORT: Evergreen top bar: "Ask My Scale" left, "History" right. Below on the sheet ground: heading "What do you need help with?", one line "Answers come only from your BCM-500 manual.", three full-width tappable example rows with chevrons. Question box pinned to the bottom with a 48px Ask button. Footer line directly below the question box (moved from above: keeps the box at thumb reach and the safety line always visible at the very bottom): "Emergency? Call 911 · Not medical advice · Not affiliated with Omron". Signature move: the zone header on each answer card plus the checklist wait.

FORM: Pick card "Care zones" (own grounded candidate #1), dealt against assigned index 6 (Trail markers). seed:208c4fc7fb3b3bfd

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
