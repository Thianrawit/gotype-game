# GoType — 16-Bit Multiplayer Typing Race

## Agent Entry Protocol (MANDATORY)
When instructed to execute a phase or fix a bug, follow this exact order to minimize tokens:
1. Read `skill.md` first (rules, architecture, token limits).
2. Check the **Phase Tracker** below to see what is already built.
3. Read **ONLY** the `## GLOBAL SPEC` and the specific `## PHASE X` section in `prompt.md`. Do NOT read future phases.
4. Do NOT scan unchanged files. Use targeted edits only.
5. After passing `npm run build`, mark the completed phase `[x]` in this file.

## Tech Stack
- **Frontend:** React + Vite + TypeScript + Tailwind CSS (Cloudflare Pages)
- **Realtime:** Supabase Realtime (`Broadcast` + `Presence` only — NO database tables)
- **Assets:** Python (`Pillow`) generated 16-bit PNG Sprite Sheets + Web Audio API Chiptune

## Phase Tracker
- [x] **Phase 1:** Project setup, 21 Pixel Sprites generator, WordBank, 9-Mode Typing Engine, Preview UI
- [x] **Phase 2:** Supabase Realtime hook, Home Page, Join Flow, Interactive Lobby (WASD/Jump/Emotes), Host Settings
- [x] **Phase 3:** Race View (Host Pan/Zoom & Mystery Mode, Player Focus), Combo/Items/Events, 16-bit Audio, Win Rules
- [x] **Phase 4:** Podium Reveal (3→2→1 + Fireworks), Leaderboard Modal, UTF-8 CSV Export, Reconnect & Final Polish

## Environment Setup (`.env`)
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

## Quick Commands for User
- Start phase: `Read README.md and skill.md, then execute Phase 1 from prompt.md.`
- Next phase: `Execute Phase 2 from prompt.md per skill.md.` (change number for Phase 3–4)
- Redo specific sprites: `Update scripts/generate_sprites.py only for [id1, id2] and re-run.`