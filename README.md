# Are You Okay?

A simple daily check-in app for independent living and family reassurance — one tap says you're okay.

## Please read this first

**This is not a medical device, not an emergency monitoring service, not fall detection, and it does not guarantee anyone's safety.**

A successful check-in does not prove someone is well. A missed check-in does not prove something is wrong — it might just mean a dead phone, a bad signal, or someone who forgot to tap a button. This app has no way to tell the difference, and it doesn't pretend to.

If you or someone you care about is in a real emergency, **call emergency services.** Don't wait for this app, and don't rely on it instead.

## Status

This is an early, free, open-source v1 **scaffold** — not a published app, and not something you can install from an app store today. To actually run it, you'll need to create your own free Supabase project and Expo account and wire them up yourself (instructions below). Treat this repo as a starting point, not a finished product.

## What v1 does

- One elder, one designated family contact — no groups, no multi-contact ladders yet
- One-tap "I'm Okay" check-in, once a day, with a short undo window
- One reminder if the check-in hasn't happened yet
- One escalation notification to the family contact if the deadline passes with no check-in
- 7-day check-in history
- Two interface languages — English and Cantonese (Traditional Chinese script) — with each person (elder or family contact) able to pick their own independently
- A two-stage, consent-based onboarding: the family member can propose a setup, but nothing goes live until the elder sees a plain-language explanation of who sees their check-ins and what happens if they miss one, and explicitly accepts it — not just taps a link someone else configured

## What v1 deliberately doesn't do yet

These are cut from scope on purpose, not bugs waiting to be fixed. See [`docs/review.md`](docs/review.md) for the reasoning behind each cut.

- **Multi-contact escalation** — only one family contact for now; ladders/rotations are future work
- **"I need someone" requests** — no in-app way to proactively signal distress yet
- **SMS** — everything is push-notification based; no SMS check-in or alerting
- **Location** — no location tracking of any kind, by design (avoids false confidence and surveillance creep)
- **Pause / holiday mode** — no way to temporarily suspend check-ins yet
- **More languages** — English and Cantonese only for now; further languages are future work

## Setup instructions

1. **Create a free Supabase project** at [supabase.com](https://supabase.com).
2. **Run the migrations** against your project, in order, either with the Supabase CLI:
   ```bash
   supabase db push
   ```
   or by applying each SQL file under `supabase/migrations/` manually, in filename order, via the Supabase SQL editor.
3. **Set environment variables.** Create a `.env` file in the repo root:
   ```bash
   EXPO_PUBLIC_SUPABASE_URL=your-project-url
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
   You'll find both values in your Supabase project's API settings.
4. **Install dependencies:**
   ```bash
   npm install
   ```
5. **Run the app locally:**
   ```bash
   npx expo start
   ```
   Scan the QR code with Expo Go, or run in a simulator.

## Project structure

```
app/        Expo Router screens and navigation (the client's routing layer)
src/        Shared client code — components, lib, types
supabase/   Backend: SQL migrations (supabase/migrations/) and edge functions (supabase/functions/)
docs/       Product and design notes, including the full v1 scope review
```

## Why this exists / design principles

- **Reassurance without surveillance.** The goal is peace of mind, not monitoring. No location, no telemetry, no data collected beyond what a daily check-in requires.
- **The elder is a consenting participant, not a configured object.** They see and approve what's shared and with whom before anything goes live — they aren't just the endpoint of someone else's setup.
- **Simplicity over features.** A smaller, honest v1 beats a sprawling one that overclaims what it can do.
- **Accessibility is not an afterthought.** Large touch targets, high contrast, status shown with icon and text (never color alone) — built in from the start, not patched on later.

Full reasoning behind these calls, including what got cut from the original brief and why, is in [`docs/review.md`](docs/review.md).

## License

MIT — see [LICENSE](LICENSE).
