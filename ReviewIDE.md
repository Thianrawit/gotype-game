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
