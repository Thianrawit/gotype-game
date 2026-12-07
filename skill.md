# Agent Skill: GoType Token-Saving Developer

## 1. Extreme Token-Saving Rules (STRICT)
- **Zero Fluff:** Never output greetings, apologies, or long explanations.
- **No Code Echoing:** Never print full file contents in chat responses. Write directly to disk.
- **Read Selectively:** Read only files strictly required for the current task/phase. Never dump `node_modules`, `dist`, or `public/sprites`.
- **Targeted Edits:** Use diff/patch edits on existing files instead of rewriting entire files.
- **Batch Commands:** Combine shell commands where safe (e.g., `npm install && npm run build`).
- **Compact Final Report:** End each phase with max 6 bullet points: files created/modified, build status, and manual test steps.

## 2. Architecture & Visual Rules
- **Pixel Art Rendering:** Always apply `image-rendering: pixelated` on sprites/canvases. Fonts: `'Press Start 2P'` / `'Silkscreen'` for English/UI + `'Noto Sans Thai'` or `'Mali'` for crisp Thai words.
- **Sprite Contract:** Each character in `public/sprites/<id>.png` MUST be a 5-frame horizontal sprite sheet (`640x128` px = 5 frames of `128x128`, upscaled nearest-neighbor from `32x32` with transparent background and crisp dark outline):
  - Frame 0: `idle` | Frame 1: `run1` | Frame 2: `run2` | Frame 3: `stun` (dizzy/stars) | Frame 4: `celebrate` (arms up)
- **Host-as-Authority:** Host browser manages room settings, lock/kick, shared word seed, race timer, random events, and final ranking broadcast. No backend server required.
- **Supabase Realtime Budget:**
  - Single channel per room: `room:<ROOM_CODE>`.
  - Use `Presence` for player list/disconnect detection.
  - Use `Broadcast` for movement, progress, items, events, game state.
  - **Throttle** Lobby WASD movement broadcasts to `80–100ms` (10–12 Hz) and interpolate visually on client.

## 3. Non-Negotiable Technical Guardrails
- **Thai Input Integrity:** For Word/Mixed typing modes, NEVER rely solely on `keydown` char matching. Use a hidden/styled real `<input>` with `onChange`/`onInput` and compare using `.normalize('NFC')` to handle floating vowels, tone marks, and `ำ`.
- **Smart Language Guard:**
  - Detect Thai Unicode range `/[\u0E00-\u0E7F]/` vs ASCII Latin `/[a-zA-Z]/`.
  - If user types wrong language layout for current prompt, flash warning `"ลืมเปลี่ยนภาษา!"` and do **NOT** count the 1st mismatch on that prompt as an error.
- **No Focus Loss:** `Tab` triggers item usage — MUST call `e.preventDefault()` so typing input never loses focus. Auto-refocus input on click anywhere during race.
- **Audio Defaults (Classroom Safe):** Synthesize all SFX/BGM via Web Audio API (zero external MP3s). Default **Host = Unmuted**, **Player = Muted** (with toggle button).
- **Persistence:** Save `{ roomCode, playerId, playerName, characterId, role }` in `sessionStorage` for seamless F5 auto-reconnect.
- **Cloudflare Pages Ready:** Keep `public/_redirects` with `/* /index.html 200`.
- **Thai CSV Export:** Always prepend UTF-8 BOM (`\uFEFF`) so Microsoft Excel opens Thai names cleanly.

## 4. Phase Verification Gate
Before finishing ANY phase:
1. Run `npx tsc --noEmit` and `npm run build` (must pass with 0 errors).
2. Fix any broken imports, types, or runtime crashes before responding.
3. Update the checklist in `README.md`.