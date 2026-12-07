import React, { useEffect, useRef, useState } from 'react';
import { Award, Crown, Download, ListOrdered, LogOut, Medal, PartyPopper, RotateCcw, Trophy } from 'lucide-react';
import { AudioToggleButton } from '../components/AudioToggleButton';
import { LeaderboardModal } from '../components/LeaderboardModal';
import { PixelSprite } from '../components/PixelSprite';
import { RealtimeDebugBadge } from '../components/RealtimeDebugBadge';
import { soundEngine } from '../engine/soundEngine';
import type { UseRoomReturn } from '../hooks/useRoom';
import { downloadResultsCsv, formatModeSummary } from '../utils/exportCsv';

interface ResultsPageProps {
  room: UseRoomReturn;
}

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'confetti';
}

const FIREWORK_COLORS = ['#fde047', '#fb7185', '#38bdf8', '#4ade80', '#e879f9', '#fb923c', '#ffffff'];

export const ResultsPage: React.FC<ResultsPageProps> = ({ room }) => {
  const { session, settings, rankings, resultsRevealedAt } = room;
  const isHost = session?.role === 'host';

  // Reveal stage: 0=nothing, 1=3rd revealed, 2=2nd revealed, 3=1st Champion revealed!
  const [stage, setStage] = useState<number>(0);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<FireworkParticle[]>([]);
  const stageRef = useRef<number>(0);
  stageRef.current = stage;

  const first = rankings[0] ?? null;
  const second = rankings[1] ?? null;
  const third = rankings[2] ?? null;
  const others = rankings.slice(3);

  const spawnBurst = (cx: number, cy: number, count: number, kind: 'spark' | 'confetti' = 'spark') => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = kind === 'spark' ? 90 + Math.random() * 210 : 40 + Math.random() * 140;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === 'confetti' ? 80 : 30),
        color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
        size: kind === 'confetti' ? 6 + Math.floor(Math.random() * 4) : 4 + Math.floor(Math.random() * 3),
        life: 0,
        maxLife: kind === 'confetti' ? 2.4 + Math.random() * 1.4 : 0.9 + Math.random() * 0.6,
        kind,
      });
    }
  };

  // Synced Podium Reveal Timeline (0-2s: 3rd | 2-4.5s: 2nd + mini fireworks + drumroll | 4.5s+: 1st Champion + Fireworks!)
  useEffect(() => {
    soundEngine.stopBgm();
    const baseTime = resultsRevealedAt ?? Date.now();
    const timers: number[] = [];

    const count = rankings.length;
    if (count === 0) {
      setStage(3);
      return;
    }

    const scheduleAt = (offsetMs: number, fn: () => void) => {
      const delay = Math.max(0, baseTime + offsetMs - Date.now());
      if (delay === 0) {
        fn();
      } else {
        timers.push(window.setTimeout(fn, delay));
      }
    };

    if (count === 1) {
      // Single player graceful fast reveal
      scheduleAt(150, () => soundEngine.playDrumroll(0.9));
      scheduleAt(1100, () => {
        setStage(3);
        soundEngine.playPodiumReveal(1);
        soundEngine.playFirework();
      });
    } else if (count === 2) {
      // 2 players: reveal 2nd -> drumroll -> 1st
      scheduleAt(200, () => {
        setStage(2);
        soundEngine.playPodiumReveal(2);
        const w = window.innerWidth;
        spawnBurst(w * 0.3, 180, 26, 'spark');
      });
      scheduleAt(1600, () => soundEngine.playDrumroll(1.0));
      scheduleAt(2700, () => {
        setStage(3);
        soundEngine.playPodiumReveal(1);
        soundEngine.playFirework();
      });
    } else {
      // 3+ players: exact spec 0-2s (3rd), 2-4.5s (2nd + mini fireworks), 4.5s+ (drumroll -> 1st Champion!)
      scheduleAt(150, () => {
        setStage(1);
        soundEngine.playPodiumReveal(3);
      });
      scheduleAt(2000, () => {
        setStage(2);
        soundEngine.playPodiumReveal(2);
        soundEngine.playFirework();
        const w = window.innerWidth;
        spawnBurst(w * 0.28, 180, 28, 'spark');
        spawnBurst(w * 0.72, 200, 22, 'spark');
      });
      scheduleAt(3550, () => {
        soundEngine.playDrumroll(0.95);
      });
      scheduleAt(4500, () => {
        setStage(3);
        soundEngine.playPodiumReveal(1);
        soundEngine.playFirework();
      });
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [rankings.length, resultsRevealedAt]);

  // Full-Screen Pixel Art Fireworks + Confetti Canvas Loop
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();
    let nextBurstAt = 0;

    const tick = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      // Ongoing fireworks + pixel confetti once 1st Place is revealed!
      if (stageRef.current >= 3 && ts >= nextBurstAt) {
        nextBurstAt = ts + 750 + Math.random() * 700;
        const bx = canvas.width * (0.15 + Math.random() * 0.7);
        const by = canvas.height * (0.12 + Math.random() * 0.35);
        spawnBurst(bx, by, 32, 'spark');
        spawnBurst(canvas.width * (0.2 + Math.random() * 0.6), -10, 14, 'confetti');
        if (Math.random() < 0.45) {
          soundEngine.playFirework();
        }
      }

      particlesRef.current = particlesRef.current.filter((p) => {
        p.life += dt;
        if (p.life >= p.maxLife) return false;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'confetti' ? 140 : 260) * dt;
        if (p.kind === 'confetti') {
          p.vx *= 0.985;
        }
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        const sz = Math.max(2, Math.round(p.size));
        ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, p.kind === 'confetti' ? Math.max(2, sz - 2) : sz);
        return true;
      });
      ctx.globalAlpha = 1;

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  if (!session) return null;

  const showThird = Boolean(third) && stage >= 1;
  const showSecond = Boolean(second) && stage >= 2;
  const showFirst = Boolean(first) && stage >= 3;

  return (
    <div className="min-h-screen p-3 sm:p-5 max-w-6xl mx-auto relative flex flex-col gap-4">
      {/* Pixel Art Fireworks & Confetti Overlay */}
      <canvas
        ref={fxCanvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-20 pixelated"
      />

      {/* Header */}
      <header className="relative z-30 pixel-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-thai font-extrabold text-xl sm:text-2xl text-amber-300 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-300" /> ประกาศผลรางวัล
          </div>
          <div className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>รหัสห้อง</span>
            <span className="font-prompt font-bold tracking-[0.2em] text-amber-300">{session.roomCode}</span>
            <span>• {formatModeSummary(settings)}</span>
          </div>
        </div>
        <AudioToggleButton />
      </header>

      {/* 16-Bit Podium Stage (2nd | 1st | 3rd) */}
      <section className="relative z-30 pixel-panel p-5 sm:p-8 overflow-hidden retro-grid">
        <div className="text-center mb-4">
          {stage < 3 ? (
            <div className="inline-flex items-center gap-2 pixel-badge bg-fuchsia-600 text-white px-4 py-1.5 text-sm font-thai font-bold animate-pulse">
              <PartyPopper className="w-4 h-4" /> กำลังประกาศผลผู้ชนะ...
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 pixel-badge bg-amber-400 text-slate-950 px-4 py-1.5 text-sm sm:text-base font-thai font-extrabold animate-bounce">
              <Crown className="w-5 h-5" /> ผู้ชนะอันดับ 1!
            </div>
          )}
        </div>

        {rankings.length === 0 ? (
          <div className="py-12 text-center text-slate-400">ไม่มีข้อมูลผู้เล่นในรอบนี้</div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:gap-6 items-end max-w-4xl mx-auto pt-4">
            {/* 2ND PLACE (Silver, Left) */}
            <div className="flex flex-col items-center">
              {second && (
                <div
                  className={`flex flex-col items-center transition-all duration-500 ${
                    showSecond ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-8 scale-75'
                  }`}
                >
                  <div className="animate-bounce">
                    <PixelSprite characterId={second.characterId} state="celebrate" size={84} />
                  </div>
                  <div className="pixel-badge bg-slate-200 text-slate-950 px-2.5 py-0.5 text-xs sm:text-sm font-extrabold mt-1 text-center max-w-[140px] truncate">
                    {second.name}
                  </div>
                  <div className="text-[11px] sm:text-xs text-cyan-200 mt-1 text-center font-bold">
                    {second.steps} ก้าว • ความเร็ว {second.wpm} WPM
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {second.elapsedSec.toFixed(1)} วิ • พิมพ์ผิด {second.totalErrors}
                  </div>
                </div>
              )}
              <div className="w-full h-28 sm:h-36 mt-3 border-4 border-[#120d1d] bg-gradient-to-b from-slate-300 to-slate-500 shadow-pixel flex flex-col items-center justify-center">
                <Medal className="w-8 h-8 sm:w-9 sm:h-9 text-slate-900" />
                <span className="font-prompt font-bold text-2xl sm:text-3xl text-slate-950 mt-1">2</span>
              </div>
            </div>

            {/* 1ST PLACE (Gold Champion, Center) */}
            <div className="flex flex-col items-center">
              {first && (
                <div
                  className={`flex flex-col items-center transition-all duration-500 ${
                    showFirst ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-10 scale-50'
                  }`}
                >
                  <div className="animate-bounce mb-1 text-amber-300">
                    <Crown className="w-9 h-9 sm:w-11 sm:h-11 drop-shadow-[0_3px_0_#120d1d]" />
                  </div>
                  <PixelSprite characterId={first.characterId} state="celebrate" size={104} />
                  <div className="pixel-badge bg-amber-300 text-slate-950 px-3 py-1 text-sm sm:text-base font-thai font-extrabold mt-1 text-center max-w-[170px] truncate">
                    {first.name}
                  </div>
                  <div className="text-xs sm:text-sm text-emerald-300 mt-1 text-center font-extrabold">
                    {first.steps} ก้าว • ความเร็ว {first.wpm} WPM
                  </div>
                  <div className="text-[11px] text-amber-200">
                    {first.elapsedSec.toFixed(1)} วิ • พิมพ์ผิด {first.totalErrors}
                  </div>
                </div>
              )}
              <div className="w-full h-36 sm:h-48 mt-3 border-4 border-[#120d1d] bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 shadow-pixel-lg flex flex-col items-center justify-center">
                <Trophy className="w-9 h-9 sm:w-11 sm:h-11 text-slate-950" />
                <span className="font-prompt font-bold text-3xl sm:text-4xl text-slate-950 mt-1">1</span>
              </div>
            </div>

            {/* 3RD PLACE (Bronze, Right) */}
            <div className="flex flex-col items-center">
              {third && (
                <div
                  className={`flex flex-col items-center transition-all duration-500 ${
                    showThird ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-8 scale-75'
                  }`}
                >
                  <div className="animate-bounce">
                    <PixelSprite characterId={third.characterId} state="celebrate" size={76} />
                  </div>
                  <div className="pixel-badge bg-amber-700 text-amber-100 px-2.5 py-0.5 text-xs sm:text-sm font-thai font-extrabold mt-1 text-center max-w-[140px] truncate">
                    {third.name}
                  </div>
                  <div className="text-[11px] sm:text-xs text-cyan-200 mt-1 text-center font-bold">
                    {third.steps} ก้าว • ความเร็ว {third.wpm} WPM
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {third.elapsedSec.toFixed(1)} วิ • พิมพ์ผิด {third.totalErrors}
                  </div>
                </div>
              )}
              <div className="w-full h-20 sm:h-28 mt-3 border-4 border-[#120d1d] bg-gradient-to-b from-orange-400 to-amber-800 shadow-pixel flex flex-col items-center justify-center">
                <Award className="w-7 h-7 sm:w-8 sm:h-8 text-slate-950" />
                <span className="font-prompt font-bold text-2xl sm:text-3xl text-slate-950 mt-1">3</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Role-Specific Post-Game Controls */}
      <section className="relative z-30 pixel-panel p-4 flex flex-wrap items-center justify-center gap-3">
        {isHost ? (
          <>
            <button
              type="button"
              onClick={() => void room.returnToLobby()}
              className="pixel-btn bg-emerald-400 hover:bg-emerald-300 text-slate-950 px-5 py-3 text-sm sm:text-base flex items-center gap-2"
            >
              <RotateCcw className="w-5 h-5" /> เล่นใหม่ (กลับห้องรอแข่ง)
            </button>
            <button
              type="button"
              onClick={() => downloadResultsCsv(rankings, settings, session.roomCode)}
              className="pixel-btn bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-3 text-sm sm:text-base flex items-center gap-2"
            >
              <Download className="w-5 h-5" /> บันทึกผลคะแนน (CSV)
            </button>
            <button
              type="button"
              onClick={() => void room.closeRoom()}
              className="pixel-btn bg-rose-500 hover:bg-rose-400 text-white px-5 py-3 text-sm sm:text-base flex items-center gap-2"
            >
              <LogOut className="w-5 h-5" /> ออกจากเกม
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="pixel-btn bg-cyan-400 hover:bg-cyan-300 text-slate-950 px-5 py-3 text-sm sm:text-base flex items-center gap-2"
            >
              <ListOrdered className="w-5 h-5" /> ดูตารางสรุปผล
            </button>
            <button
              type="button"
              onClick={() => void room.leaveRoom()}
              className="pixel-btn bg-rose-500 hover:bg-rose-400 text-white px-5 py-3 text-sm sm:text-base flex items-center gap-2"
            >
              <LogOut className="w-5 h-5" /> ออกจากเกม
            </button>
          </>
        )}
      </section>

      {/* Ranked List from 4th Place Downward */}
      {others.length > 0 && (
        <section className="relative z-30 pixel-panel p-4 space-y-2.5">
          <h3 className="font-bold text-sm sm:text-base text-cyan-300">อันดับที่ 4 เป็นต้นไป</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b-2 border-slate-700 text-slate-400">
                  <th className="py-2 px-2">อันดับ</th>
                  <th className="py-2 px-2">ผู้เล่น</th>
                  <th className="py-2 px-2 text-right">ก้าว</th>
                  <th className="py-2 px-2 text-right">เวลา (วิ)</th>
                  <th className="py-2 px-2 text-right">ความเร็ว (WPM)</th>
                  <th className="py-2 px-2 text-right">พิมพ์ผิด</th>
                </tr>
              </thead>
              <tbody>
                {others.map((entry) => {
                  const isMe = entry.playerId === session.playerId;
                  return (
                    <tr
                      key={entry.playerId}
                      className={`border-b border-slate-800/70 ${
                        isMe ? 'bg-amber-400/20 text-amber-100 font-bold' : ''
                      }`}
                    >
                      <td className="py-2 px-2 font-prompt font-bold text-xs text-slate-300">#{entry.rank}</td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2">
                          <PixelSprite characterId={entry.characterId} state="idle" size={34} />
                          <span className="font-bold">
                            {entry.name}
                            {isMe && (
                              <span className="ml-1.5 pixel-badge bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-thai font-bold">
                                คุณ
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right text-emerald-300 font-bold">{entry.steps}</td>
                      <td className="py-2 px-2 text-right">{entry.elapsedSec.toFixed(1)} วิ</td>
                      <td className="py-2 px-2 text-right text-cyan-300 font-bold">{entry.wpm}</td>
                      <td className="py-2 px-2 text-right text-rose-300">{entry.totalErrors}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Player Leaderboard Modal */}
      <LeaderboardModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        rankings={rankings}
        currentPlayerId={session.playerId}
      />

      <RealtimeDebugBadge
        wsStatus={room.wsStatus}
        rxCount={room.rxCount}
        hostConnected={room.hostConnected}
        isHost={isHost}
      />
    </div>
  );
};
