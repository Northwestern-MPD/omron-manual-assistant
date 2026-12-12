---
name: Ask My Scale
description: An independent helper for the Omron BCM-500 that answers from the manual and marks every answer like a clinic zone sheet.
colors:
  ground: "#f2f5f2"
  sheet: "#ffffff"
  ink: "#15201b"
  ink-2: "#3b4a43"
  line: "#d3dcd6"
  line-strong: "#768a7f"
  shell: "#163d2d"
  shell-2: "#21543f"
  shell-ink: "#f2f5f2"
  shell-ink-2: "#c9dbd1"
  zone-green: "#1d7347"
  zone-green-tint: "#e2f1e7"
  zone-yellow: "#d9a514"
  zone-yellow-ink: "#5c4300"
  zone-yellow-tint: "#fff3cf"
  zone-red: "#b3261e"
  zone-red-tint: "#fbe6e4"
typography:
  title:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  alarm:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.25
  notice:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
  wordmark:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.6
  zone-label:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
  small:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  fine-print:
    fontFamily: "Atkinson Hyperlegible, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  row: "10px"
  inset: "16px"
  gutter: "20px"
  section: "24px"
  page-top: "32px"
components:
  button-primary:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.shell-ink}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "56px"
  button-primary-hover:
    backgroundColor: "{colors.shell-2}"
  button-secondary:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "48px"
  call-911:
    backgroundColor: "{colors.zone-red}"
    textColor: "{colors.sheet}"
    typography: "{typography.notice}"
    rounded: "{rounded.xl}"
    height: "56px"
  top-bar:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.shell-ink}"
    padding: "12px 20px"
  example-row:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
    height: "56px"
  question-input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
    height: "56px"
  answer-card:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.2xl}"
    padding: "20px"
  zone-header-manual:
    backgroundColor: "{colors.zone-green-tint}"
    textColor: "{colors.zone-green}"
    typography: "{typography.zone-label}"
    padding: "12px 20px"
  zone-header-yellow:
    backgroundColor: "{colors.zone-yellow-tint}"
    textColor: "{colors.zone-yellow-ink}"
    typography: "{typography.zone-label}"
    padding: "12px 20px"
  zone-header-red:
    backgroundColor: "{colors.zone-red-tint}"
    textColor: "{colors.zone-red}"
    typography: "{typography.zone-label}"
    padding: "12px 20px"
  zone-header-neutral:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.zone-label}"
    padding: "12px 20px"
  manual-warning:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  user-question:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.shell-ink}"
    rounded: "{rounded.2xl}"
    padding: "12px 16px"
  progress-checklist:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.2xl}"
    padding: "16px 20px"
---

# Design System: Ask My Scale

## Overview

**Creative North Star: "The Zone Sheet"**

Ask My Scale speaks the language of the printed zone sheet a heart-failure clinic hands a patient: green means carry on, yellow means call your doctor, red means call 911. Everything else on screen is a calm sheet of paper (cool off-white ground, white sheets, near-black ink) held inside a deep evergreen shell bar. The zone colours are the only loud thing in the system, so when one appears it means something about the patient's situation and nothing else.

The surface is built for a person standing barefoot next to the scale with a phone in one hand, possibly anxious. Type is large (19px body, Atkinson Hyperlegible throughout), targets are tall (44px floor, 56px for primary actions), and the wait is shown as checkbox rows on the sheet so the patient can see each step finish. The answer owns the screen: one card per answer, headed by its zone, with manual cautions boxed in ink and the chapter cited at the foot.

It rejects the default health-chat look (blue bubbles on white), the alarm-red dashboard, and anything that could pass for an official Omron product.

**Key Characteristics:**
- Calm sheet-paper ground, evergreen shell, ink text; colour reserved for state.
- State is always shape + word + colour, never colour alone.
- One typeface, Atkinson Hyperlegible, at 400 and 700 only.
- Flat: borders and tinted bands, no shadows.
- Checklist wait: finished steps stay checked, one row marks "now".

## Colors

A quiet sage-and-evergreen paper palette with three clinic zone colours held in reserve for the patient's situation.

### Primary
- **Evergreen Shell** (#163d2d): the top bar, primary buttons, the patient's own question bubble, numbered-step discs, checked boxes in the progress list. The colour of the app itself.
- **Evergreen Lifted** (#21543f): hover on shell surfaces, focus outline (3px, 3px offset), focused input borders, the text caret, privacy-notice icons.
- **Shell Paper** (#f2f5f2) and **Shell Mist** (#c9dbd1): text on the shell; Mist for the "for the Omron BCM-500" subtitle.

### Zone (state only)
- **Carry-On Green** (#1d7347) with **Green Wash** (#e2f1e7): the "From your manual · Safety checked" header and border. Not labelled a zone, because a manual answer can still be a warning.
- **Call-Your-Doctor Yellow** (#d9a514) with **Yellow Wash** (#fff3cf) and **Yellow Ink** (#5c4300): yellow-zone card border and band; all yellow-zone text is set in Yellow Ink.
- **Call-911 Red** (#b3261e) with **Red Wash** (#fbe6e4): red-zone card, the emergency line, the Call 911 button and the "Call 911" link in the safety strip.

### Neutral
- **Sage Ground** (#f2f5f2): page background, the neutral "Not in the manual" band, the composer bar (at 95% with a light blur).
- **Sheet** (#ffffff): every card, row, input and list.
- **Ink** (#15201b): body text, the Manual warning border. **Ink Soft** (#3b4a43): secondary text, chevrons, placeholders.
- **Hairline** (#d3dcd6): card borders, list dividers. **Rule** (#768a7f): input borders, tappable rows, secondary buttons, neutral and error card borders, unchecked boxes. Darkened from #a9b8af after an accessibility scan so every control edge has at least 3:1 contrast (WCAG 1.4.11).

### Named Rules
**The Zone Means Situation Rule.** Green, yellow and red mark where the patient is (manual answer, call your doctor, call 911) and nothing else; every zone appearance carries its icon (circle-check, triangle, octagon) and its words. The first build also borrows Call-911 Red for the delete-history button and dialog, inline error text and the over-limit helper, and Carry-On Green for the "history deleted" and "check your email" confirmations; these are recorded as present, not as precedent.

**The Yellow Never Speaks Rule.** Call-Your-Doctor Yellow is a border and nothing more; text on a yellow wash is always Yellow Ink.

**The One "Now" Rule.** Evergreen Shell marks the single active step in the wait; finished steps fill with it and stay checked, pending steps stay in Rule.

## Typography

**Body, Display and Label Font:** Atkinson Hyperlegible (ui-sans-serif, system-ui, sans-serif fallback), self-hosted at 400 and 700. Designed for low-vision readers; its distinct letterforms (the slashed zero shows on "BCM-500") suit a patient reading error codes off a scale.

### Hierarchy
- **Title** (700, 1.875rem, 1.2, -0.015em): one page heading per screen, balanced wrap.
- **Alarm** (700, 1.625rem, 1.25): the fixed emergency line in the red-zone card, in Call-911 Red.
- **Notice** (700, 1.25rem): the fixed "contact your doctor" line and the Call 911 button label.
- **Wordmark** (700, 1.3125rem, -0.01em): "Ask My Scale" in the top bar only.
- **Body** (400, 1.1875rem, 1.6): all reading text; bold 700 for emphasis and manual warnings.
- **Zone Label** (700 label + 400 detail, 1.0625rem): "From your manual · Safety checked" and siblings.
- **Small** (400, 1rem, 1.5): helper text, citations, saved-to-history lines, dates.
- **Fine Print** (400, 0.875rem): the safety strip and the shell subtitle; never smaller.

## Layout

Single centered column, max 42rem (672px), 20px side gutters at every width. Pages open 32px below the bar; sections stack at 24px, conversation turns at 32px, rows within a list at 10px. Lists of choices are full-width rows (min 56px) rather than chips or grids. The only breakpoint in use is 640px, where care contacts go two-up and dialog buttons go side by side. On chat, the composer is pinned to the bottom (thumb reach) with the safety strip directly beneath it, respecting the safe-area inset; other screens carry the safety strip as a footer.

## Elevation & Depth

Flat. There are no box shadows anywhere. Depth comes from tone: white sheets on sage ground, zone bands tinted inside cards, and a 1px Hairline or 2px border to separate. The sticky composer uses Sage Ground at 95% with a small backdrop blur; the delete dialog dims the page with Ink at 50%.

**The Paper, Not Glass Rule.** Separate with borders and tint, never with shadow; a sheet sits on the ground, it does not float.

## Shapes

Gently rounded, softer as the container grows: 6px for checkboxes and focus rings, 8px for bar links, 12px for buttons, inputs, rows and inner boxes, 16px for cards, lists and dialogs, full circles for step numbers and bullets. The patient's question bubble is 16px with a 6px bottom-right corner. Border weight carries meaning: 1px Hairline for ordinary containers, 2px for anything that needs attention (zone cards, inputs, Manual warning, secondary buttons).

## Components

### Top Bar
Evergreen, sticky, quiet. Wordmark and subtitle left; one or two bar links right ("History", "New question", "Ask"), each 44px tall, bold 1rem, Evergreen Lifted on hover.

### Buttons
- **Primary:** Evergreen Shell, Shell Paper text, bold, 12px radius, 56px tall (48px in compact spots like "Try again"), optional leading icon. Hover Evergreen Lifted; disabled at 50 to 60% opacity.
- **Secondary:** Sheet, 2px Rule border, Ink text, bold, 48 to 56px. Hover darkens the border to Ink Soft.
- **Call 911:** Call-911 Red, white text, Notice type, 56px, phone icon. Reserved for the emergency.

### Example Rows
Full-width Sheet rows, 1px Rule border, 12px radius, 56px tall, question text left and a chevron right; hover borders in Evergreen Lifted. The same row (48px) offers next questions inside a "Not in the manual" answer.

### Question Composer
Textarea and Ask button side by side, both 56px. Textarea on Sheet with a 2px Rule border that turns Evergreen Lifted on focus; disabled fills with Sage Ground. Below: a Small helper line that turns bold Call-911 Red only when the question is over the limit, then the safety strip.

### Answer Card (signature)
Sheet card, 16px radius, 2px border in the zone colour, opened by a **Zone Header** band: zone icon, bold label, regular detail ("From your manual · Safety checked", "Yellow zone · Call your doctor", "Red zone · Call 911", "Not in the manual · Who can help"). Body at 20px padding with 20px between blocks: paragraphs, numbered steps on Evergreen discs, dot bullets, the **Manual warning** box (2px Ink border, alert icon, bold items, never zone-coloured), and a citation line ("From your manual: chapter") above a Hairline. Enters with a 420ms rise-and-unblur.

### Progress Checklist (signature)
Sheet card with three rows: "Checking your question", "Reading your manual", "Writing your answer". Each row has a 28px rounded box: filled Evergreen with a check when done, an Evergreen outline with a breathing dot when current, Rule outline when pending. A Small line underneath explains the wait.

### Care Contacts
Shown under out-of-manual answers: a phone link to Omron care (2px Evergreen border, phone icon) beside a Sage Ground tile for "Talk to your doctor". Neutral, never zone-coloured.

### Error Card
Sheet, 2px Rule border, plain message, and a primary "Try again" button.

## Do's and Don'ts

### Do:
- **Do** pair every zone colour with its icon and words: circle-check "From your manual", triangle "Yellow zone", octagon "Red zone".
- **Do** set body text at 1.1875rem / 1.6 and keep every tap target at least 44px (56px for primary actions and the composer).
- **Do** box manual cautions in the Manual warning style (2px Ink border, alert icon, bold), separate from zone colour.
- **Do** keep the safety strip ("Emergency? Call 911 · Not medical advice · Not affiliated with Omron") on every screen, directly under the composer on chat.
- **Do** separate surfaces with Hairline (#d3dcd6) borders and tint, not shadow.
- **Do** gate all motion behind prefers-reduced-motion: no-preference.

### Don't:
- **Don't** use green, yellow or red for decoration, branding or emphasis; a new surface reaches for Evergreen or Ink first.
- **Don't** set text in Call-Your-Doctor Yellow (#d9a514); use Yellow Ink (#5c4300).
- **Don't** introduce blue chat bubbles, gradients, shadows, or any Omron logo or brand look.
- **Don't** add a second typeface or weights other than 400 and 700.
- **Don't** go below 0.875rem for any text.
- **Don't** rewrite the fixed safety copy; it lives only in lib/safety/levels.ts.
