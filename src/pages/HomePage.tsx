import React, { useEffect, useRef } from 'react';
import { Gamepad2, PlusCircle, LogIn } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { SupabaseBanner } from '../components/SupabaseBanner';
import { isSupabaseConfigured } from '../lib/supabase';

interface HomePageProps {
  onCreateRoom: () => void;
  onOpenJoin: () => void;
  notice?: string | null;
  onDismissNotice?: () => void;
}

interface BgRunner {
  charId: string;
  x: number;
  lane: number;
  speed: number;
  phase: number;
}

export const HomePage: React.FC<HomePageProps> = ({
  onCreateRoom,
  onOpenJoin,
  notice,
  onDismissNotice,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pick 8 random distinct sprites to run across parallax track lanes
    const shuffled = [...CHARACTERS].sort(() => Math.random() - 0.5).slice(0, 8);
    const images = new Map<string, HTMLImageElement>();
    shuffled.forEach((c) => {
      const img = new Image();
      img.src = c.spriteUrl;
      images.set(c.id, img);
    });

    const runners: BgRunner[] = shuffled.map((c, i) => ({
      charId: c.id,
      x: (i * 155) % 1100,
      lane: i % 4,
      speed: 75 + (i % 4) * 22 + Math.random() * 25,
      phase: Math.random() * 10,
    }));

    let scrollFar = 0;
    let scrollMid = 0;
    let scrollTrack = 0;
    let animId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const W = 960;
      const H = 540;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      ctx.imageSmoothingEnabled = false;

      // Pixel twilight arcade sky
      const skyBands = ['#1a1133', '#24184a', '#312066', '#452b80', '#63388f', '#8e4585'];
      const bandH = 44;
      skyBands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * bandH, W, bandH + 2);
      });

      // Twinkling pixel stars
      ctx.fillStyle = '#fef08a';
      for (let s = 0; s < 28; s++) {
        const sx = (s * 97 + 13) % W;
        const sy = (s * 41 + 11) % 130;
        const blink = Math.sin(now * 0.004 + s) > 0.2 ? 3 : 2;
        ctx.fillRect(sx, sy, blink, blink);
      }

      // Far parallax pixel clouds
      scrollFar = (scrollFar + dt * 18) % W;
      ctx.fillStyle = 'rgba(255, 224, 240, 0.25)';
      for (let i = -1; i < 6; i++) {
        const cx = Math.floor(i * 220 - (scrollFar % 220));
        const cy = 55 + (i % 2) * 32;
        ctx.fillRect(cx, cy, 88, 18);
        ctx.fillRect(cx + 16, cy - 12, 52, 12);
        ctx.fillRect(cx - 12, cy + 8, 112, 10);
      }

      // Mid parallax pixel hills & distant school silhouettes
      scrollMid = (scrollMid + dt * 55) % 320;
      ctx.fillStyle = '#2d1e57';
      for (let i = -1; i < 5; i++) {
        const bx = Math.floor(i * 320 - scrollMid);
        // Hills
        ctx.fillRect(bx, 226, 320, 48);
        ctx.fillRect(bx + 24, 210, 110, 20);
        ctx.fillRect(bx + 180, 202, 120, 28);
        // Pixel school roof silhouette
        ctx.fillStyle = '#1f153d';
        ctx.fillRect(bx + 60, 184, 72, 42);
        ctx.fillRect(bx + 52, 176, 88, 10);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(bx + 70, 194, 8, 10);
        ctx.fillRect(bx + 88, 194, 8, 10);
        ctx.fillRect(bx + 106, 194, 8, 10);
        ctx.fillStyle = '#2d1e57';
      }

      // Grass strip + pixel fence
      scrollTrack = (scrollTrack + dt * 140) % 64;
      ctx.fillStyle = '#2e7d32';
      ctx.fillRect(0, 268, W, 30);
      ctx.fillStyle = '#43a047';
      ctx.fillRect(0, 268, W, 8);
      // Scrolling white fence posts
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 258, W, 4);
      for (let fx = -64; fx < W + 64; fx += 32) {
        ctx.fillRect(Math.floor(fx - (scrollTrack % 32)), 250, 6, 20);
      }

      // 4-lane 16-bit red clay race track
      const trackTop = 298;
      const laneH = 54;
      for (let lane = 0; lane < 4; lane++) {
        ctx.fillStyle = lane % 2 === 0 ? '#a84432' : '#963b2b';
        ctx.fillRect(0, trackTop + lane * laneH, W, laneH);
        // Dashed lane markings
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        for (let lx = -64; lx < W + 64; lx += 64) {
          ctx.fillRect(Math.floor(lx - scrollTrack), trackTop + lane * laneH + laneH - 4, 34, 4);
        }
      }

      // Lower grass border
      ctx.fillStyle = '#1b5e20';
      ctx.fillRect(0, trackTop + 4 * laneH, W, H - (trackTop + 4 * laneH));

      // Draw running 16-bit characters sorted by lane
      const sortedRunners = [...runners].sort((a, b) => a.lane - b.lane);
      for (const r of sortedRunners) {
        r.x += r.speed * dt;
        if (r.x > W + 90) {
          r.x = -90;
        }
        const img = images.get(r.charId);
        const frame = Math.floor(now * 0.011 + r.phase) % 2 === 0 ? 1 : 2;
        const drawSize = 72;
        const drawX = Math.floor(r.x);
        const drawY = trackTop + r.lane * laneH - 22;

        // Shadow
        ctx.fillStyle = 'rgba(18, 13, 29, 0.45)';
        ctx.fillRect(drawX + 18, drawY + drawSize - 10, 36, 8);

        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, frame * 128, 0, 128, 128, drawX, drawY, drawSize, drawSize);
        }
      }

      animId = window.requestAnimationFrame(draw);
    };

    animId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center p-4">
      {/* Scrolling Parallax Pixel Track Canvas */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full object-cover pixelated pointer-events-none opacity-85"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#130d24]/70 via-[#130d24]/35 to-[#130d24]/85 pointer-events-none" />

      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-6">
        <SupabaseBanner />

        {notice && (
          <div className="w-full pixel-panel bg-rose-900/90 border-rose-400 p-3 flex items-center justify-between gap-3 text-sm text-rose-100">
            <span className="font-bold">{notice}</span>
            {onDismissNotice && (
              <button
                type="button"
                onClick={onDismissNotice}
                className="pixel-badge bg-rose-500 text-white px-2 py-0.5 text-xs"
              >
                ปิด
              </button>
            )}
          </div>
        )}

        {/* 16-Bit Pixel Logo Card */}
        <div className="text-center space-y-3 animate-float-slow">
          <div className="inline-flex items-center gap-2 pixel-badge bg-amber-400 text-slate-950 px-3 py-1 text-xs font-thai font-bold">
            <Gamepad2 className="w-4 h-4" /> เกมแข่งพิมพ์เร็ว 16-Bit เล่นหลายคน
          </div>
          <h1
            className="font-pixel text-5xl sm:text-6xl md:text-7xl text-amber-300 tracking-wider select-none"
            style={{
              textShadow:
                '5px 5px 0px #120d1d, -3px -3px 0px #120d1d, 3px -3px 0px #120d1d, -3px 3px 0px #120d1d, 0px 8px 0px #c2410c',
            }}
          >
            GoType
          </h1>
          <p className="text-sm sm:text-base text-slate-100 font-bold drop-shadow-[0_2px_0_#120d1d]">
            แข่งพิมพ์เร็ว 9 โหมด • 21 ตัวละครพิกเซล • ไอเทมป่วน &amp; ห้องรอแข่งเดินเล่นได้!
          </p>
        </div>

        {/* Two Primary CTA Buttons */}
        <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button
            type="button"
            disabled={!isSupabaseConfigured}
            onClick={onOpenJoin}
            className="pixel-btn bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 px-6 py-5 flex flex-col items-center justify-center gap-2"
          >
            <LogIn className="w-7 h-7" />
            <span className="text-xl font-extrabold">เข้าร่วมห้อง</span>
            <span className="text-xs font-semibold text-emerald-950/80">สำหรับผู้เล่น / นักเรียน</span>
          </button>

          <button
            type="button"
            disabled={!isSupabaseConfigured}
            onClick={onCreateRoom}
            className="pixel-btn bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 px-6 py-5 flex flex-col items-center justify-center gap-2"
          >
            <PlusCircle className="w-7 h-7" />
            <span className="text-xl font-extrabold">สร้างห้อง</span>
            <span className="text-xs font-semibold text-amber-950/80">สำหรับครูผู้สร้างห้อง / จอใหญ่</span>
          </button>
        </div>
      </div>
    </div>
  );
};
