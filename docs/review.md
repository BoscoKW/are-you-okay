# Product review — "Are You Okay?"

A 7-specialist review (Product Manager, UX Researcher, Accessibility Auditor, Software Architect, Data Privacy Officer, Trend Researcher, Pricing Analyst) of the original product brief. This repo's v1 scope is deliberately smaller than the original brief, per the recommendations below.

## Verdict

The product principle — *reassurance without surveillance* — is sound, and the multi-contact coordination angle (siblings not duplicating calls) is the hardest-to-copy, most worthwhile part of the idea. Everything else in the original draft was either already shipped by existing apps, under-consented as designed, or sized wrong. This project proceeds anyway, as a free, open-source v1, with scope cut hard per the review below.

## This has been built before

Several near-identical apps already exist in this market: **I'm Okay** (same name), **HelloToday** (Australia, nearly identical "reassurance without surveillance" positioning), **Still OK** (45 languages), **Snug Safety** (free tier + paid human dispatch), plus adjacent products (Life360, Apple Watch/Samsung fall detection, Life Alert-style pendants). There's no real technical moat — the mechanic is a timer, a push notification, and an escalation list. Because this build is free and open source rather than a funded venture, that competitive crowding matters less than it would for a business — but it's worth knowing this is a well-trodden idea, not a novel one.

## The onboarding flaw — the most important fix

Three specialists, working independently, converged on the same finding: the original brief's onboarding (family configures everything, elder just taps an SMS invite link) is **notice, not consent**. Tapping a link someone else configured is not the same as understanding and agreeing to what's being shared, with whom, and what happens if you miss a day.

**The fix, built into v1:** a two-stage flow. Family proposes a setup (schedule, one primary contact). Nothing goes live until the elder sees a plain-language screen — *who will see your check-in, what happens if you miss one* — and explicitly accepts, edits, or declines it. This is the single highest-priority design decision carried from the review into the code.

## MVP cut (v1 scope)

The original brief's MVP was still too large. This build ships:

- Single elder + single primary contact (no multi-contact escalation ladder yet)
- One-tap "I'm Okay" check-in, with a short undo window
- One reminder before the deadline, one escalation notification after
- Deep-link "Call" button (native dialer — no in-app calling)
- 7-day check-in history
- Two-stage elder consent onboarding

**Explicitly deferred**, matching the review's phased roadmap: multi-contact escalation, "I Need Someone", SMS (check-in or alerts), optional location, holiday/pause mode, multilingual UI, device-status indicators (battery/last-seen).

## Design & accessibility specs carried into the build

- Primary check-in target: 88×88dp minimum, 7:1 contrast, fires on touch-release (tremor-safe)
- Status shown with icon + text, never color alone
- Deadline is per-elder configurable, not a fixed global default
- A visible undo window after check-in, and a visible cancel path on any secondary flow

## Privacy notes carried into the build

- The elder is the data owner regardless of who set up the circle or pays for anything (moot here since it's free, but the access-control principle still applies)
- No location tracking, no device telemetry (battery/offline status) — cut per the review's false-confidence concern
- Positioning is explicit and consistent: **not a medical device, not an emergency service, not fall detection.** A missed check-in is never presented as proof of danger.

## Full review

The complete seven-section review (personas, technical architecture detail, full edge-case table, original pricing analysis — moot now that this is free) was published as a standalone document during the review phase. This file is a condensed carry-over of the parts that actually shaped the v1 build.
