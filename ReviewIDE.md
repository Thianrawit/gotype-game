# ReviewIDE — GoType (16-Bit Multiplayer Typing Race)

## สถานะการทำงาน (Phase 1–4 ครบทุกเฟส)
- [x] **Phase 1:** Project setup, 21 Pixel Sprites generator (`scripts/generate_sprites.py`), WordBank (145 คำไทย / 144 คำอังกฤษ + ปุ่มเดี่ยว), 9-Mode Typing Engine, Seeded PRNG
- [x] **Phase 2:** Supabase Realtime (`Broadcast` + `Presence` เท่านั้น ไม่มีตาราง DB), Home Page Parallax, Join Flow 2 ขั้นตอน, Interactive 2D Schoolyard Lobby (WASD/Arrows, Space กระโดด, 1–4 อีโมต, throttle ~85ms), Host Control Panel & Synced 3-2-1-GO Countdown
- [x] **Phase 3:** Host Race View (Drag Pan, Wheel/+/- Zoom, Follow Player, Reset View, Mystery Mode ซ่อนข้อมูล 100% + นิรนาม ticker), Player Race View (Parallax + Mini-Map + Solo Mystery Mode + Thai Grapheme Cluster Highlight + Smart Language Guard + Combo 0/5 + Error Meter 0/3 + Tab/Click Item HUD), Random Events (`⚡ ลมส่ง x2` 10s, `🔦 ไฟดับ` 6s spotlight), Win Rules (Time Attack & Finish Line + 15s top-3 final countdown), 16-bit Web Audio Synthesizer (Host Unmuted / Player Muted)
- [x] **Phase 4:** Synced Podium Reveal (3→2→1 + Drumroll + Pixel Art Fireworks & Confetti), Role-specific controls (Host: เล่นใหม่/Export UTF-8 BOM CSV/ออกจากเกมพร้อม broadcast ปิดห้อง; Player: ดูตารางสรุปผล Modal/ออกจากเกม), Classroom Hardening (`1366x768` / `1920x1080` zero-scroll layout ในหน้าพิมพ์), F5 Auto-Reconnect (ทั้ง Host และ Player คืนตำแหน่ง/ความคืบหน้าโดยไม่สร้าง ghost ใน Presence), ลบ Phase 1 preview route ออกเรียบร้อย

## โครงสร้างไฟล์ที่สร้าง
- **Config & Deploy:** `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `.gitignore`, `.env.example`, `public/_redirects`, `README.md` (อัปเดตติ๊กครบทั้ง 4 เฟส)
- **Assets & Generator:** `scripts/generate_sprites.py` + 21 ไฟล์สไปรต์ `public/sprites/<id>.png` (`640x128` RGBA transparent, 5 เฟรม `idle/run1/run2/stun/celebrate`, ขยาย nearest-neighbor 4x จาก `32x32` พร้อมเส้นขอบเข้ม)
- **Core Engine & Data:** `src/types/game.ts`, `src/types/realtime.ts`, `src/data/characters.ts`, `src/data/wordBank.ts`, `src/utils/seededRandom.ts`, `src/utils/ranking.ts`, `src/utils/session.ts`, `src/utils/exportCsv.ts`, `src/engine/typingEngine.ts`, `src/engine/soundEngine.ts`
- **Realtime & UI:** `src/lib/supabase.ts`, `src/hooks/useRoom.ts`, `src/components/PixelSprite.tsx`, `src/components/AudioToggleButton.tsx`, `src/components/CountdownOverlay.tsx`, `src/components/LobbyCanvas.tsx`, `src/components/LeaderboardModal.tsx`, `src/components/SupabaseBanner.tsx`
- **Pages:** `src/pages/HomePage.tsx`, `src/pages/JoinFlow.tsx`, `src/pages/LobbyPage.tsx`, `src/pages/HostRaceView.tsx`, `src/pages/PlayerRaceView.tsx`, `src/pages/ResultsPage.tsx`, `src/App.tsx`

## ผลการตรวจสอบ (Verification)
1. **TypeScript & Build Gate:** `npx.cmd tsc --noEmit` และ `npm.cmd run build` ผ่าน 0 errors, 0 warnings (แยก chunk `vendor` / `index` / `supabase` เรียบร้อย)
2. **Sprite Asset Audit:** ตรวจไฟล์ PNG ทั้ง 21 ตัวละครด้วย Pillow — ครบ 21 ID ตรง GLOBAL SPEC, ขนาด `640x128`, โหมด `RGBA` พื้นหลังโปร่งใส และตรวจภาพ Contact Sheet ด้วยสายตาแล้ว (ปรับตำแหน่ง sparkle เฟรม celebrate ไม่ให้ทับหมวกเชฟ/แม่มด/ซานต้า)
3. **Engine & Export Unit Tests:** ทดสอบอัตโนมัติผ่านทุกเคส — จำนวนคำไทย (145) / อังกฤษ (144), Seeded PRNG determinism ครบ 9 โหมด, Thai NFC + `ํ+า -> ำ`, Smart Language Guard (เตือนครั้งแรกไม่นับผิด), Error Meter (3 ครั้งติด = สตั้น 2 วิ + ถอย 1 ก้าว), Combo 5 -> สุ่มไอเทม 50%, Tailwind x2, Double Word + อมตะ 4 วิ, การจัดอันดับ Time Attack / Finish Line, และ UTF-8 BOM CSV header ครบตรงสเปก
4. **ข้อสังเกตการทดสอบ Browser อัตโนมัติ:** เครื่องยังไม่ได้เปิด Chrome Remote Debugging (`DevToolsActivePort` ไม่พบ) จึงยังไม่สามารถรัน automated Chrome 2-tab E2E ได้

## วิธีทดสอบด้วยตัวเอง (Manual Test)
1. รัน `npm.cmd run dev` แล้วเปิด `http://localhost:5173` จำนวน 2 แท็บ (แท็บ 1 กด **สร้างห้อง** เป็น Host, แท็บ 2 กด **เข้าร่วมห้อง** กรอกรหัสห้อง เลือกตัวละครและชื่อภาษาไทย)
2. ทดสอบเดินใน Lobby (`WASD` / ลูกศร), กระโดด (`Space`), กดอีโมต (`1`–`4`), ทดสอบล็อกห้อง/เตะผู้เล่น และกด **เริ่มเกม!**
3. ระหว่างแข่งทดสอบ: พิมพ์ภาษาไทย/อังกฤษผิดภาษา (ดูแจ้งเตือน `"ลืมเปลี่ยนภาษา!"`), พิมพ์ผิดติดกัน 3 ครั้ง (ดูสตั้น 2 วิ + ถอย 1 ก้าว), กด `Tab` ใช้ไอเทมไม่หลุดโฟกัส, ลาก Pan/Zoom/Follow กล้องบนจอ Host, ทดสอบเปิด Mystery Mode, และทดสอบกด `F5` ระหว่างแข่ง/ล็อบบี้
4. หลังจบเกมตรวจ Podium Reveal (3→2→1 + พลุ 16-bit), เปิด **ดูตารางสรุปผล** ฝั่ง Player, และกด **Export ผลคะแนน (CSV)** เปิดด้วย Microsoft Excel ตรวจภาษาไทย

## แก้ไขเพิ่มเติม (.env Key Compatibility)
- ปัญหาที่พบ: ไฟล์ `.env` ใช้ตัวแปรชื่อ `VITE_SUPABASE_PUBLISHABLE_KEY` (รูปแบบใหม่ของ Supabase) แต่โค้ดเดิมอ่านเฉพาะ `VITE_SUPABASE_ANON_KEY` ทำให้ระบบมองว่ายังไม่ได้ตั้งค่า `.env`
- การแก้ไข: อัปเดต `src/lib/supabase.ts`, `src/components/SupabaseBanner.tsx`, `src/hooks/useRoom.ts` และ `.env.example` ให้รองรับทั้ง `VITE_SUPABASE_ANON_KEY` และ `VITE_SUPABASE_PUBLISHABLE_KEY`
- ผลตรวจ: `npx.cmd tsc --noEmit` และ `npm.cmd run build` ผ่าน 0 errors

## อัปโหลดขึ้น GitHub
- Repository: `https://github.com/Thianrawit/gotype-game` (branch `main`)
- ตรวจสอบ `.gitignore` แล้ว: `.env`, `node_modules/`, `dist/` ไม่ถูกอัปโหลดขึ้น Repo

## อัปเดตแก้ไข 9 รายการ (Bugfixes & UX Upgrades)
1. **Freeze Stats on Finish/Timeout:** อัปเดต `src/engine/typingEngine.ts`, `src/pages/PlayerRaceView.tsx` และ `src/hooks/useRoom.ts` — ล็อก `steps`, `netWpm`, `totalErrors`, `finishTimeMs` ทันทีเมื่อเข้าเส้นชัยหรือหมดเวลา/ออกจากเฟส `racing`, หยุด timer/heartbeat WPM, คำนวณ `netWpm` จาก `Math.min(Date.now(), finishTimeMs ?? Date.now()) - raceStartTimeMs`, และเพิกเฉย knockback/error/packet ที่มาช้าหลังจบเกม
2. **Realtime Lag & False Disconnect Fix:** อัปเดต `src/hooks/useRoom.ts` — ใช้ `broadcast: { self: false, ack: false }`, throttle `player_progress` สูงสุดทุก `250ms` (ส่งทันทีเฉพาะตอนก้าว/จบเกม/ใช้ไอเทม/ติดสตั้น ไม่ส่งทุก raw keystroke), เพิ่ม Host heartbeat ทุก `3000ms`, ขยาย grace period เป็น `15000ms` พร้อมตรวจ Supabase `Presence` ก่อนเตือน และปิดคำเตือนอัตโนมัติทันทีเมื่อสัญญาณกลับ
3. **Vector/SVG Icons Only:** สร้าง `src/components/GameIcons.tsx` และแทนที่ UI emoji ทั้งหมดในทุกหน้าด้วย `lucide-react` (คงเหลือเฉพาะอีโมตลอย `1–4` ใน `LobbyCanvas.tsx`)
4. **Host Normal Mode Real-Time Movement:** เพิ่ม `liveProgressRef` ใน `useRoom.ts` อัปเดตตรงจาก broadcast listener ให้ `HostRaceView.tsx` อ่านใน `requestAnimationFrame` โดยไม่มี stale closure, จัดเลนคงที่ตามลำดับเข้าห้องไม่กระโดดสลับแถว, smooth `lerp`, เฟรม `run1/run2`/`stun`/`celebrate`, และกล้องติดตามผู้นำอัตโนมัติทั้งโหมดจับเวลาและเข้าเส้นชัย
5. **Blackout Single-Character Flashlight:** อัปเดต `src/pages/PlayerRaceView.tsx` — ระหว่าง `ไฟดับ` ซ่อนตัวอักษรอื่นและคำถัดไปที่ `opacity: 0.04` เผยเฉพาะกลุ่มตัวอักษรที่กำลังพิมพ์ด้วยแสงไฟฉาย radial glow ตามเคอร์เซอร์ทีละตัว
6. **Player 3-Lane Track (Friend 1 + Player + Friend 2):** อัปเดต `src/pages/PlayerRaceView.tsx` — สุ่มล็อกเพื่อนสูงสุด 2 คนในโหมดปกติ (บน=เพื่อน 1, กลาง=ผู้เล่น, ล่าง=เพื่อน 2) สลับเฉพาะเมื่อเพื่อนหลุด เคลื่อนที่เรียลไทม์แบบ `lerp` สัมพัทธ์กับผู้เล่น และซ่อนทั้งคู่ในโหมดลุ้นระทึก
7. **Thai Vowel + Tone Mark + `ำ` Clustering:** รวม `\u0E33` เข้าใน `THAI_CLUSTER_MARK_RE` (`[\u0E31\u0E33\u0E34-\u0E3A\u0E47-\u0E4E]`) ให้ `ว่ายน้ำ`, `ปึ้`, `กุ้ง` อยู่ใน `<span>` เดียวกัน เพิ่ม `leading-[2.0]`, `py-3`, `mb-6` และใช้เส้นขีดใต้แทนกล่องทึบไม่ทับแถวคำถัดไป
8. **Prompt Font for Room Codes:** โหลด Google Font `'Prompt'` ใน `index.html`, เพิ่ม `font-prompt` ใน `tailwind.config.js`, ใช้ `font-prompt font-bold tracking-[0.2em]` กับรหัสห้องทุกจุด (ตัด `0, O, 1, I, L` ออกจากตัวสร้างรหัสห้องเรียบร้อย)
9. **Thai-First Localization:** ปรับข้อความ UI ทุกหน้าเป็นภาษาไทยเข้าใจง่ายสำหรับนักเรียน ป.6 (เช่น `คำถัดไป:`, `ก้าว`, `คอมโบ`, `พิมพ์ผิด`, `ครูผู้สร้างห้อง`, `ห้องรอแข่ง`, `โหมดลุ้นระทึก`, `พร้อมแล้ว`, `รหัสห้อง`, `เวลาที่เหลือ`, `ผู้ชนะอันดับ 1!`, `ความเร็ว (WPM)`)
- **Build Gate:** `npx.cmd tsc --noEmit` + `npm.cmd run build` ผ่าน 0 errors, 0 warnings และตรวจเหลือเฉพาะอีโมตล็อบบี้ `1–4` ตามเงื่อนไข

## Refactor ชั้น Supabase Realtime Sync (Root-Cause Fix)
1. **Single Stable Subscription (`src/hooks/useRoom.ts`):** ยุบ `supabase.channel('room:' + roomCode).subscribe()` ให้อยู่ใน `useEffect` เดียวที่ depend เฉพาะ `[roomCode]`, ใช้ `useRef` เก็บ mutable state ทั้งหมด และ cleanup ด้วย `cancelled` flag + `supabase.removeChannel(channel)` ป้องกันซ้ำซ้อนตอน React StrictMode double-mount
2. **Inline Blob Web Worker (`src/utils/workerTimer.ts`):** รัน Host `1000ms` race clock/completion check และ `3000ms` `host_heartbeat` ใน Blob Web Worker เพื่อกันการ throttle เมื่อ Host อยู่แท็บเบื้องหลัง, ปรับฝั่ง Player แจ้งเตือนเฉพาะเมื่อ WS เป็น `CHANNEL_ERROR`/`CLOSED` หรือไม่มี heartbeat เกิน `20000ms` ร่วมกับไม่พบ Host ใน Presence และซ่อนคำเตือนทันทีเมื่อแพ็กเก็ตกลับมา
3. **Single Source of Truth (`progressByIdRef`) + Trailing Throttle:** ใช้ `progressByIdRef = useRef<Record<string, PlayerProgress>>({})` อัปเดตทันทีใน broadcast listener พร้อม throttled React mirror (`100ms`), ฝั่ง `HostRaceView.tsx` และ `PlayerRaceView.tsx` อ่านจาก `progressByIdRef.current[playerId]` ตรงใน `requestAnimationFrame` พร้อม `lerp`, และ `sendPlayerProgress` ใช้ trailing-edge throttle `150ms` ไม่ดรอปค่า `steps` ล่าสุด
4. **Reliable Finish & Game Over Trigger:** ผู้เล่นส่ง `player_finish` (bypass throttle + ส่งซ้ำที่ `500ms` และ `1500ms` จนกว่าจะเข้า `results`), ฝั่ง Host กรองเฉพาะ `role === 'player'` ตรวจจบเกมทันทีใน `player_finish`, `player_progress` และ Worker `1000ms` tick (ครบทุกคนจบเกมทันที, ท็อป 3 จบนับถอยหลัง 15 วิเมื่อมี >3 คน, หมดเวลาจบเกม) พร้อม broadcast `game_over` 2 ครั้ง (`0ms`, `600ms`)
5. **Realtime Debug Indicator (`src/components/RealtimeDebugBadge.tsx`):** แสดงจุดสถานะมุมขวาล่าง (`เชื่อมต่อแล้ว` สีเขียว / `กำลังต่อใหม่` สีเหลือง) + ตัวนับ `RX` ทุกหน้าในห้อง (`LobbyPage`, `HostRaceView`, `PlayerRaceView`, `ResultsPage`)
- **Build Gate:** `npx.cmd tsc --noEmit` และ `npm.cmd run build` ผ่าน 0 errors, 0 warnings

## แก้ไข Stuck "กำลังเชื่อมต่อใหม่" & REST API Fallback
1. **StrictMode Channel Race Condition (`src/hooks/useRoom.ts`, `src/utils/roomHelpers.ts`):** ก่อนสร้างและ `.subscribe()` แชนเนลใหม่ ให้ตรวจ `supabase.getChannels()` เพื่อ `await supabase.removeChannel(existing)` บน topic เดียวกันก่อนเสมอ + ตรวจ `cancelled` flag หลัง await, ติดตามสถานะจริงด้วย `isSubscribedRef` (ตั้ง `true` เฉพาะตอน `'SUBSCRIBED'` และ `false` เมื่อ `'CLOSED' | 'CHANNEL_ERROR' | 'TIMED_OUT'`), พร้อม `console.log('[GoType RT] status=...', err)` ทุกครั้งที่เปลี่ยนสถานะ
2. **Stop REST API Fallback (`safeBroadcast`):** รวมจุดเรียก `channel.send()` เหลือเพียง **1 จุดเดียว** ภายใน `safeBroadcast()` โดยล็อกเงื่อนไข `if (!ch || !isSubscribedRef.current || ch.state !== 'joined') return false;` และให้ Host heartbeat / lobby sync / progress broadcast ส่งเฉพาะเมื่อ `isSubscribedRef.current === true` เท่านั้น
3. **Supabase SDK & Favicon:** อัปเกรด `@supabase/supabase-js` เป็น `^2.120.0` (รองรับ `sb_publishable_...` กับ Realtime WebSocket เต็มรูปแบบ) และเพิ่ม inline SVG `<link rel="icon" ...>` ใน `index.html` ปิด 404 `favicon.ico`
4. **Slim Down & Audit:** แยก pure helpers (`verifyRoomCode`, `sortPlayersByRank`, `mergePresenceIntoPlayers`, `mergeProgressMapIntoPlayers`, `resetPlayerForRound`) ไปไว้ใน `src/utils/roomHelpers.ts`, รวม ref ซ้ำซ้อนเป็น `stateRef` เดียว, ตรวจยืนยัน `.send()` เหลือ 1 จุด และ `.subscribe()` เหลือ 1 จุดใน `useRoom.ts`
- **Build Gate:** `npx.cmd tsc --noEmit` และ `npm.cmd run build` ผ่าน 0 errors, 0 warnings

## อัปโหลดขึ้น GitHub (รอบล่าสุด)
- Repository: `https://github.com/Thianrawit/gotype-game` (branch `main`)
- อัปเดตชุดแก้ไข: 9 Bugfixes & UX Upgrades + Realtime Sync Refactor + StrictMode/REST Fallback Fix

## อัปเกรด: เปลี่ยนตัวละครในห้องรอแข่ง + เพิ่มตัวละครหมวดพิเศษ 8 ตัว (รวม 29 ตัว)
1. **In-Lobby Character Switching (`src/hooks/useRoom.ts`, `src/pages/LobbyPage.tsx`, `src/components/CharacterPickerModal.tsx`, `src/components/LobbyCanvas.tsx`):**
   - เพิ่มปุ่ม **"เปลี่ยนตัวละคร"** ในแถบด้านบนของห้องรอแข่งเฉพาะนักเรียน (ซ่อนสำหรับครูผู้สร้างห้อง และปิดใช้งานทันทีเมื่อ `status !== 'lobby'`)
   - เปิด Modal เลือกตัวละครแยกหมวด (**ชาย / หญิง / สัตว์ / พิเศษ**) พร้อม Live Preview (วิ่ง/ยืน/ดีใจ), หยุดการควบคุม `WASD`/ลูกศร/`Space` ชั่วคราวระหว่างเปิด Modal (`controlsPaused`), และปิด Modal อัตโนมัติทันทีเมื่อเริ่มนับถอยหลัง/แข่ง
   - กด **"ยืนยัน"** เรียก `changeCharacter(newCharId)` พร้อม cooldown `1500ms`: อัปเดต local state + `sessionStorage` + `channel.track(...)` (Presence) + `safeBroadcast('player_character_updated', ...)` เปลี่ยนสไปรต์สดทันทีทั้งบนแคนวาสและรายชื่อผู้เล่นของทุกคน
2. **8 ตัวละครหมวดพิเศษใหม่ (`scripts/generate_sprites.py`, `src/data/characters.ts`, `public/sprites/*.png`):**
   - `sp_nun` (แม่ชี), `sp_tungtung` (ทุงทุงซาฮัว), `sp_tralalero` (ทาราเรโรทาทาร่า), `sp_roblox_m` (โรบล็อคชาย), `sp_roblox_f` (โรบล็อคหญิง), `sp_ronaldo` (โรนัลโด้ — SIUUU celebrate), `sp_messi` (แมสซี — ชี้นิ้วขึ้นฟ้า celebrate), `sp_67man` (67แมน — ท่า 6-7 celebrate)
   - คงตัวละครเดิม 21 ตัวไว้ครบถ้วน ตรวจขนาดครบ 29 ไฟล์ (`640x128` RGBA transparent) และตรวจภาพสไปรต์ใหม่ทั้ง 8 ตัวด้วยสายตาแล้ว
3. **Scrollable Grid (`1366x768`):** ปรับตารางเลือกตัวละครใน `JoinFlow.tsx` และ `CharacterPickerModal.tsx` เป็น `max-h-[55vh] overflow-y-auto` รองรับหมวดพิเศษ 14 ตัวได้ไม่ล้นจอ
- **Build Gate:** `npx.cmd tsc --noEmit` และ `npm.cmd run build` ผ่าน 0 errors, 0 warnings

## เพิ่มการเปลี่ยนชื่อผู้เล่นใน Modal เปลี่ยนตัวละคร & อัปโหลด GitHub
- อัปเดต `src/components/CharacterPickerModal.tsx`, `src/pages/LobbyPage.tsx`, `src/hooks/useRoom.ts` และ `src/types/realtime.ts` ให้เปลี่ยนชื่อผู้เล่น (สูงสุด 18 ตัวอักษร) พร้อมตัวละครได้ในหน้าเดียวกัน
- อัปเดตชื่อและตัวละครพร้อมกันทั้ง `sessionStorage`, Supabase `Presence` (`channel.track`) และ `player_character_updated` broadcast (ใช้ cooldown 1500ms เดิม และกด Enter เพื่อยืนยันได้ทันที)
- ตรวจสอบ `npx.cmd tsc --noEmit` + `npm.cmd run build` ผ่าน 0 errors และอัปโหลดขึ้น `https://github.com/Thianrawit/gotype-game` (branch `main`)
