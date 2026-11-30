# JARVIS

*[Version française : LISEZ-MOI.md](LISEZ-MOI.md)*

JARVIS is a personal, **local-first** assistant inspired by Iron Man's JARVIS. It runs on a Windows PC
(Ryzen 7 5700X, RTX 5070 12 GB, 32 GB RAM) and speaks French ("Monsieur", dry and short; informal tone available).

## What it does

- **Memory of your projects**, modelled on brain regions (thalamus gate, hippocampus, amygdala, prefrontal guard…).
  Projects are sealed: no links between projects.
- **Study planner**: reads Pronote (read-only), plans 1 h on weekdays / 3 h on weekends inside your work blocks,
  writes only to a dedicated "JARVIS Révisions" calendar and prepares a session note in your Obsidian vault.
- **Health & sleep** (iPhone, no server): Sleep Focus automations drop tiny JSON files into an iCloud "bus" folder;
  Health Auto Export provides sleep, resting heart rate, HRV and workouts. Daily readiness, per-muscle recovery
  estimate, workout suggestion. *Not medical advice.*
- **Night "dream"**: the PC wakes itself around midnight, consolidates memories, links ideas within each project,
  prepares tomorrow's notes and stops by 05:45 at the latest. No notification while you sleep.
- **Morning briefing** when the iPhone leaves Sleep Focus (one notification, numbers only).
- **Mail** (iCloud, read-only IMAP), **web watch** (RSS), **local voice** (wake word, Whisper, Piper).
- **Shared memory for your AIs**: Claude Desktop / Claude Code via a local MCP server; claude.ai and Gemini via a
  hardened remote MCP (per-client tokens, read + propose only, never sensitive notes).

## Principles

- Sensitive data (school grades, mail, Gemini chats, calendar, personal documents, health) **never** goes to a cloud
  model, a calendar event, a log or this repository — enforced by automated tests in CI.
- Secrets live only in the OS credential manager (`keyring`).
- Maximum write autonomy by default, with mandatory guardrails: verified backup, previous version kept, journal,
  one-click undo, morning review, atomic writes, no deletion (archive). `jarvis: ne-pas-toucher` protects a note.
- Every model call goes through an adapter with a deterministic **fake** model; every external service has a
  **fake** and a **real** implementation. Budget caps: API ≤ €10/month.

## Try it

The online demo (fictitious data only) runs the real engine in your browser. Locally:

```bash
python3 -m unittest discover -q          # Python tests
node --test demo/tests/*.test.mjs        # JavaScript tests (engine twins, cross-checked with Python)
cd demo && python3 -m http.server        # then open http://127.0.0.1:8000/journee.html
```

Install on the PC: `pc/installer.ps1 -DryRun`, then without `-DryRun` (see `pc/LISEZ-MOI.md`).

## Status

See `ETAT.md`. Licence: not chosen yet (see `LICENCE_A_CHOISIR.md`) — until then, all rights reserved.
Contributions: `CONTRIBUER.md`.
