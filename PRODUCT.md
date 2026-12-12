# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People managing a health condition who weigh themselves regularly on a doctor's advice (for example, daily weighing for heart failure) and own an Omron BCM-500 Body Composition Monitor and Scale. They use the app on their phone, standing next to the scale, usually in the middle of a small problem: pairing, an error code, setting up a user, measuring correctly. They are motivated and routine-driven, but the scale is a means to an end, not a hobby, and a confusing moment can break a daily habit their care depends on.

## Product Purpose

Answer setup and usage questions about the BCM-500 in plain language, drawn only from its instruction manual, so the patient can get back to their routine. Success is a patient reaching an answer they can trust and act on ("time to trusted value"), not raw speed. When the manual doesn't cover something, the app says so kindly and points to Omron customer care (1-800-634-4350) for the device or their doctor for health questions.

## Positioning

An independent helper for the BCM-500, built as a Northwestern MPD2 class project. It is **not affiliated with Omron** and must never look like an official Omron product (no Omron logo or brand look). Its difference from a general chatbot: every answer comes only from the manual, safety warnings are always included, emergencies get a fixed 911 message with no AI involved, and personal and health details are removed before anything is saved.

## Operating Context

- Phone in one hand, standing barefoot next to the scale, often in a bathroom; the scale's display shows codes like "Err", "0.0 lb", and the −/0/+/++ symbols.
- Answers take roughly 15–80 seconds because of safety checks; progress ("Checking your question", "Reading your manual", "Writing your answer") is shown while waiting.
- Signed in with an emailed link. Past conversations are kept with personal details removed and can be deleted.

## Capabilities and Constraints

- Screens: sign-in, privacy notice (accepted before the first question), chat, history list and read-only past conversation, delete-history confirmation.
- Back end (built): chat events (meta, status, notice emergency/urgent, the reply in one piece after the safety check, done with saved flag, error), privacy acknowledgement, conversation list/detail, delete all.
- Fixed safety copy is never rewritten: "Please call 911 or go to the nearest emergency room now." and "Please contact your doctor right away."
- Never interprets readings, never gives medical advice, never asks for age, sex or health details.
- Questions over 2,000 characters are rejected kindly.
- Not HIPAA-covered; class project only.
- App name: **Ask My Scale** (independent; subtitle "for the Omron BCM-500 · not affiliated with Omron").

## Brand Commitments

- Independent identity with its own name; "Not affiliated with Omron" and "for the Omron BCM-500 scale" stated clearly.
- Voice: warm, calm, plain words, short steps. Empathetic when it can't help.

## Evidence on Hand

- The BCM-500 manual (`manual/`), comparison results (`tests/evals/comparison.md`), eval results (`tests/evals/results-2026-12-11.txt`).
- No testimonials, ratings, usage numbers or endorsements exist; do not invent any.

## Product Principles

1. Trust before speed: a safe, sourced answer a little later beats a fast one that can't be relied on.
2. Safety is never optional: emergencies first, warnings always, no interpretation of readings.
3. Privacy by default: ask for nothing personal, save only cleaned text, make deletion easy.
4. Never leave a patient stuck: every dead end offers a person to contact and a next question.
5. Honest about what it is: independent, manual-only, not medical advice.

## Accessibility & Inclusion

WCAG 2.2 AA. Body text at least 18 px, tap targets at least 44 px, works with large system font sizes, emergency message announced to screen readers. Plain language for people who may be anxious or unwell.
