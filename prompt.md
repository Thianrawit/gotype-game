# GoType — Master Build Specification

## GLOBAL SPEC (Shared Across All Phases)
- **Game Name:** GoType
- **Default Max Players:** 15 (configurable 2–30)
- **21 Characters (`src/data/characters.ts`):**
  - **ชาย (5):** `boy_student` (นักเรียนชาย), `boy_nerd` (เด็กแว่นเนิร์ด), `boy_soccer` (นักบอล), `boy_chef` (พ่อครัว), `boy_ninja` (นินจา)
  - **หญิง (5):** `girl_student` (นักเรียนหญิง), `girl_idol` (ไอดอล), `girl_witch` (แม่มดน้อย), `girl_athlete` (นักกีฬาหญิง), `girl_cat` (สาวหูแมว)
  - **สัตว์ (5):** `pet_cat` (แมวส้ม), `pet_shiba` (หมาชิบะ), `pet_capybara` (คาปิบาร่า), `pet_duck` (เป็ดเหลือง), `pet_hippo` (ฮิปโปแคระ)
  - **พิเศษ (6):** `sp_skeleton` (โครงกระดูก), `sp_zombie_m` (ซอมบี้ชาย), `sp_zombie_f` (ซอมบี้หญิง), `sp_santa` (ซานต้า), `sp_reindeer` (กวางเรนเดียร์ยืน 2 ขา), `sp_monk` (พระ)
- **9 Typing Modes:** Matrix of Input Type (`single_key` | `word` | `mixed`) × Language (`th` | `en` | `mixed`).
- **Error Meter:** 1–2 mistakes = stumble + red screen shake. 3 consecutive mistakes = **Stun 2s + Knockback 1 step** (min 0) + reset consecutive error counter. Correct answer resets consecutive error counter to 0.
- **Combo & Items (Host toggleable):** Every **5 consecutive correct** prompts -> reset combo counter to 0 -> **50% chance** to grant 1 random item (max 1 held).
  - **Auto-Target (no manual picker):** Random player ranked higher than caster; if caster is #1, random player behind caster. Target gets **4s Immunity** after hit.
  - **Items (3):** `double_word` (เบิ้ลคำ: must clear 2 prompts to move 1 step, lasts 1 cycle), `knockback` (ถอยหลัง 1 ก้าวทันที), `stun_3s` (สตั้น 3 วิ).
- **Mystery Mode (Hide Characters):** Hides player tracks, positions, mini-map, and live rankings on **BOTH Host and Player screens** for dramatic reveal at end screen.

---

## PHASE 1: Scaffold + 21 Pixel Sprites + WordBank + 9-Mode Engine
**Goal:** Working local Vite app with all 21 generated 16-bit sprites and testable 9-mode typing playground.

1. **Project Init:**
   - Setup React + Vite + TypeScript + Tailwind CSS + `@supabase/supabase-js` + `lucide-react`.
   - Create `public/_redirects` (`/* /index.html 200`), `.env.example`, and ensure `.env` is in `.gitignore`.
   - Configure pixel fonts and `image-rendering: pixelated` utility classes in `index.css`.

2. **Python Sprite Generator (`scripts/generate_sprites.py`):**
   - Use `Pillow` to draw all 21 characters from GLOBAL SPEC with distinct silhouettes, costumes, cute/funny 16-bit expressions, and dark outlines (`32x32` base -> `128x128` nearest-neighbor, 5x1 horizontal sheet: `idle`, `run1`, `run2`, `stun`, `celebrate`).
   - Run the script to generate all 21 PNGs in `public/sprites/<id>.png`.
   - Create `src/data/characters.ts` exporting typed metadata + reusable `<PixelSprite />` component supporting frame animation.

3. **Word & Key Bank (`src/data/wordBank.ts`):**
   - Single keys: Thai base keys (ก-ฮ, common vowels) and English (`a-z`).
   - Words: 120+ student-friendly Thai words (e.g., นักเรียน, โรงเรียน, สวดมนต์, คอมพิวเตอร์, กระดานดำ...) and 120+ short English words.
   - Seeded PRNG helper (`src/utils/seededRandom.ts`) so all players get identical prompt sequences from a Host seed.

4. **Typing Engine (`src/engine/typingEngine.ts`) + Phase 1 Playground UI:**
   - Implement all 9 modes, color-coded language badges (`TH` orange / `EN` blue in mixed mode), Smart Language Guard (`ลืมเปลี่ยนภาษา!`), NFC Thai normalization, Error Meter (3x = Stun 2s + Back 1), Combo (0/5), and live `steps`, `totalErrors`, `netWpm`.
   - Build a clean temporary Playground view to inspect all 21 animated sprites (toggle `idle/run/stun/celebrate`) and test all 9 typing modes.

---

## PHASE 2: Supabase Realtime + Home + Join Flow + Interactive Lobby
**Goal:** Full multiplayer room lifecycle with live playable Lobby.

1. **Supabase Client & Room Hook (`src/lib/supabase.ts`, `src/hooks/useRoom.ts`):**
   - Read `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`. Show clear setup banner if missing.
   - Manage room state (`home` | `lobby` | `countdown` | `racing` | `results`), Presence player tracking, Broadcast event bus, Host authority checks, and `sessionStorage` auto-reconnect.

2. **Home Page (`src/pages/HomePage.tsx`):**
   - 16-bit "GoType" logo, scrolling parallax pixel track background with random sprites running.
   - Two primary buttons: **"เข้าร่วมห้อง"** and **"สร้างห้อง"**.

3. **Player Join Flow (`src/pages/JoinFlow.tsx`):**
   - Step 1: Enter 4–6 char room code -> verify Host presence, room not locked, not full.
   - Step 2: Enter display name + pick character from 21 sprites (grouped by ชาย / หญิง / สัตว์ / พิเศษ with live run preview) -> Join Lobby.

4. **Interactive Lobby (`src/pages/LobbyPage.tsx`):**
   - **Playable 2D Canvas Playground:** Players walk/run around a 16-bit schoolyard (`WASD` / Arrows), jump (`Spacebar`), and trigger floating emotes (`1`:❤️ `2`:😂 `3`:🔥 `4`:⚡). Synced via throttled Broadcast (10–12 Hz) with smooth interpolation.
   - **Host Control Panel:**
     - Large Room Code + Copy button.
     - Typing Mode selector (all 9 combinations).
     - Race Mode selector:
       1. `โหมดจับเวลา (Time Attack)`: duration in seconds (60 / 90 / 120 / 180 / custom).
       2. `โหมดเข้าเส้นชัย (Finish Line)`: target steps (30 / 50 / 80 / custom) + max time limit.
     - Max Players (default 15, range 2–30).
     - Toggle: **ปิดการแสดงผลตัวละคร (Mystery Mode — hides BOTH Host & Player views)**.
     - Toggle: **เปิด/ปิด ไอเทมและอีเวนท์สุ่ม**.
     - Player list with **Kick** button per player, **Lock Room** toggle, and **"เริ่มเกม"** button.
   - **Synced Countdown:** Pressing Start triggers `3... 2... 1... GO!` across all clients before transitioning to Race View.

---

## PHASE 3: Race Arena (Host & Player Views) + Items/Events + 16-bit Audio
**Goal:** Complete playable multiplayer race with Host camera, Mystery Mode, items, events, and sound.

1. **Host View (`src/pages/HostRaceView.tsx`):**
   - **Normal Mode:** 2D horizontal race track displaying all lanes clearly (up to 15+ lanes), character sprites, stun/item VFX, names, and live steps.
     - **Interactive Camera:** Mouse drag to Pan, Scroll Wheel / `+ -` buttons to Zoom, click player badge to Follow Camera, and Reset View button.
   - **Mystery Mode (when enabled):** 16-bit animated fog/cloud cover labeled **"โหมดลุ้นระทึก (MYSTERY RACE)"**. Shows ONLY timer, player count, generic running silhouettes, and anonymous event ticker (e.g., `"⚡ มีผู้เล่นติดสตั้น!"`, `"🔥 มีคนได้ไอเทม!"`) — zero names/ranks leaked.
   - **Host Controls:** **"เริ่มใหม่"** (returns everyone to Lobby) and **"จบเกมทันที"** (triggers results).

2. **Player View (`src/pages/PlayerRaceView.tsx`):**
   - Player-centered 2D scrolling parallax track with own sprite animating on progress/stumble/stun.
   - Normal Mode: shows nearby rivals or top mini-map. Mystery Mode: solo view only (no rivals, no mini-map, no rank badge).
   - Large centered prompt box (green typed chars, highlighted next char, TH/EN badge), Combo bar (`0/5`), Error Meter (`0/3`), and 1-slot Item HUD (`Tab` or click to cast).

3. **Items, Events & Win Rules:**
   - Implement Combo 5 -> 50% drop -> auto-target cast (`double_word`, `knockback`, `stun_3s`) + 4s target immunity + on-screen notification VFX.
   - Host broadcasts random mid-race events every 20–30s (when items/events enabled): `⚡ ลมส่ง x2` (10s double steps), `🔦 ไฟดับ` (6s dark overlay with spotlight around prompt box).
   - **Win / Ranking Calculation (Host Authority):**
     - *Time Attack:* ends at 0s -> rank by `steps DESC` > `netWpm DESC` > `totalErrors ASC`.
     - *Finish Line:* crossing target locks `finishTimeMs`. End race when all finish, OR start 15s final countdown once top 3 finish, OR when max time hits 0. Rank finishers by `finishTimeMs ASC`, then non-finishers by `steps DESC` > `netWpm DESC` > `totalErrors ASC`.

4. **16-bit Sound Engine (`src/engine/soundEngine.ts`):**
   - Web Audio API synthesizer: upbeat 16-bit BGM loop, countdown beeps, correct chime, error buzz, stun sfx, item drop/cast, fireworks.
   - Default ON for Host, default OFF (muted) for Players, both with accessible Mute/Unmute button.

---

## PHASE 4: Podium Reveal + Leaderboard + CSV Export + Final Polish
**Goal:** Dramatic synced ending, teacher tools, and classroom-ready deployment polish.

1. **Synced Podium Reveal (`src/pages/ResultsPage.tsx`):**
   - 16-bit Podium stage synced across all screens:
     - `0–2s`: Reveal **3rd Place** (bronze pedestal, jump animation, stats).
     - `2–4.5s`: Reveal **2nd Place** (silver pedestal, mini fireworks, stats).
     - `4.5s+`: Drumroll SFX -> Reveal **1st Place (CHAMPION!)** (`celebrate` sprite loop, gold pedestal, full-screen Pixel Art Fireworks + Confetti + 16-bit Fanfare).
   - Gracefully handles rooms with fewer than 3 players.
   - Below podium: ranked list from 4th place downward showing Character, Name, Steps, Time, Net WPM, and Total Errors.

2. **Role-Specific Post-Game Controls:**
   - **Host:**
     - **"เล่นใหม่ (กลับหน้า Lobby)"**: resets race state and returns all connected players to the same Lobby (keeping room code, names, and characters).
     - **"Export ผลคะแนน (CSV)"**: downloads UTF-8 BOM (`.csv`) with columns: `อันดับ,ชื่อผู้เล่น,โหมดที่เล่น,ระยะก้าว,เวลา(วินาที),Net WPM,จำนวนครั้งที่ผิด`.
     - **"ออกจากเกม"**: broadcasts room close and returns to Home.
   - **Player:**
     - **"ดูตารางสรุปผล"**: opens clean ranked Leaderboard modal highlighting current player's row.
     - **"ออกจากเกม"**: leaves channel, clears `sessionStorage`, returns to Home.

3. **Classroom Hardening & Final Check:**
   - Verify layout fits `1366x768` and `1920x1080` with zero page scrollbars during typing.
   - Verify F5 reconnect restores Lobby/Race state cleanly without duplicate ghosts in Presence.
   - Remove Phase 1 temporary preview routes, run `npx tsc --noEmit && npm run build` with 0 errors.