import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  EyeOff,
  Flag,
  Minus,
  Plus,
  RotateCcw,
  StopCircle,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { AudioToggleButton } from '../components/AudioToggleButton';
import { PixelSprite } from '../components/PixelSprite';
import { getCharacterById } from '../data/characters';
import { soundEngine } from '../engine/soundEngine';
import { ITEM_META } from '../engine/typingEngine';
import type { UseRoomReturn } from '../hooks/useRoom';
import type { ActiveRandomEvent, RoomPlayer } from '../types/game';
import { computeRankings } from '../utils/ranking';

interface HostRaceViewProps {
  room: UseRoomReturn;
}

interface FeedItem {
  id: string;
  text: string;
  tone: 'info' | 'item' | 'event' | 'finish';
}

interface TrackVfx {
  id: string;
  playerId: string;
  text: string;
  color: string;
  createdAt: number;
}

const STEP_PX = 42;
const START_X = 140;
const LANE_H = 70;
const HEADER_H = 76;

export const HostRaceView: React.FC<HostRaceViewProps> = ({ room }) => {
  const { session, settings, players, raceStartAt, raceEndAt, activeEvent } = room;
  const [now, setNow] = useState<number>(() => Date.now());
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [zoom, setZoom] = useState<number>(1);
  const [followPlayerId, setFollowPlayerId] = useState<string | null>(null);
  const [finalCountdownActive, setFinalCountdownActive] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; camX: number; camY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
  });
  const visualStepsRef = useRef<Map<string, number>>(new Map());
  const prevStunRef = useRef<Map<string, boolean>>(new Map());
  const prevFinishedRef = useRef<Set<string>>(new Set());
  const spriteCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const vfxRef = useRef<TrackVfx[]>([]);
  const raceFinishedRef = useRef<boolean>(false);
  const finalCountdownTriggeredRef = useRef<boolean>(false);

  const playersRef = useRef<RoomPlayer[]>(players);
  playersRef.current = players;
  const followRef = useRef<string | null>(followPlayerId);
  followRef.current = followPlayerId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeEventRef = useRef(activeEvent);
  activeEventRef.current = activeEvent;

  const pushFeed = useCallback((text: string, tone: FeedItem['tone'] = 'info') => {
    setFeed((prev) => [{ id: `${Date.now()}_${Math.random()}`, text, tone }, ...prev].slice(0, 6));
  }, []);

  // Preload sprite sheets for all players
  useEffect(() => {
    players.forEach((p) => {
      const ch = getCharacterById(p.characterId);
      if (!spriteCacheRef.current.has(ch.id)) {
        const img = new Image();
        img.src = ch.spriteUrl;
        spriteCacheRef.current.set(ch.id, img);
      }
    });
  }, [players]);

  // Start upbeat 16-bit BGM during race
  useEffect(() => {
    soundEngine.startBgm();
    return () => {
      soundEngine.stopBgm();
    };
  }, []);

  // Listen to item & event broadcasts for ticker & track VFX
  useEffect(() => {
    room.setEventListeners({
      onItemUse: (payload) => {
        soundEngine.playItemCast();
        const meta = ITEM_META[payload.item];
        if (settingsRef.current.mysteryMode) {
          pushFeed(`🔥 มีคนใช้ไอเทมป่วน (${meta.emoji} ${meta.name})!`, 'item');
        } else {
          pushFeed(`${meta.emoji} ${payload.casterName} ปา ${meta.name} ใส่ ${payload.targetName}!`, 'item');
        }
      },
      onItemResult: (res) => {
        const meta = ITEM_META[res.item];
        if (res.applied) {
          soundEngine.playItemHit();
          vfxRef.current.push({
            id: `${Date.now()}_${Math.random()}`,
            playerId: res.targetId,
            text: `${meta.emoji} ${meta.shortLabel}!`,
            color: meta.color,
            createdAt: performance.now(),
          });
          if (settingsRef.current.mysteryMode) {
            pushFeed(`💥 มีผู้เล่นโดน ${meta.emoji} ${meta.name}!`, 'item');
          }
        } else if (res.blockedByImmunity) {
          vfxRef.current.push({
            id: `${Date.now()}_${Math.random()}`,
            playerId: res.targetId,
            text: '🛡️ อมตะ!',
            color: '#38bdf8',
            createdAt: performance.now(),
          });
          if (!settingsRef.current.mysteryMode) {
            pushFeed(`🛡️ ${res.targetName} มีเกราะอมตะ ป้องกัน ${meta.name} ได้!`, 'info');
          }
        }
      },
      onRandomEvent: (evt) => {
        soundEngine.playEventAlert(evt.kind);
        pushFeed(`${evt.emoji} อีเวนท์: ${evt.title} — ${evt.description}`, 'event');
      },
    });
    return () => room.setEventListeners({});
  }, [room.setEventListeners, pushFeed]);

  // Track stun/item/finish transitions for Mystery Mode anonymous ticker & finish chime
  useEffect(() => {
    for (const p of players) {
      const wasStunned = prevStunRef.current.get(p.playerId) ?? false;
      if (p.isStunned && !wasStunned) {
        if (settings.mysteryMode) {
          pushFeed('⚡ มีผู้เล่นติดสตั้น!', 'item');
        } else {
          vfxRef.current.push({
            id: `st_${Date.now()}_${p.playerId}`,
            playerId: p.playerId,
            text: '⚡ STUN!',
            color: '#facc15',
            createdAt: performance.now(),
          });
        }
      }
      prevStunRef.current.set(p.playerId, p.isStunned);

      if (p.finishedAt !== null && !prevFinishedRef.current.has(p.playerId)) {
        prevFinishedRef.current.add(p.playerId);
        soundEngine.playFinishCross();
        if (settings.mysteryMode) {
          pushFeed('🏁 มีผู้เล่นเข้าเส้นชัยแล้ว!', 'finish');
        } else {
          pushFeed(`🏁 ${p.name} เข้าเส้นชัยแล้ว!`, 'finish');
        }
      }
    }
  }, [players, settings.mysteryMode, pushFeed]);

  // Host Authority: Random Mid-Race Event Scheduler (every 20-30s when eventsEnabled)
  useEffect(() => {
    if (!settings.eventsEnabled) return;
    let timerId = 0;
    let toggleNext: 'tailwind' | 'blackout' = Math.random() < 0.5 ? 'tailwind' : 'blackout';

    const scheduleNext = () => {
      const delayMs = 20000 + Math.floor(Math.random() * 10000);
      timerId = window.setTimeout(() => {
        if (raceFinishedRef.current) return;
        const kind = toggleNext;
        toggleNext = kind === 'tailwind' ? 'blackout' : 'tailwind';
        const triggeredAt = Date.now();
        const durationMs = kind === 'tailwind' ? 10000 : 6000;
        const evt: ActiveRandomEvent =
          kind === 'tailwind'
            ? {
                eventId: `ev_${triggeredAt}`,
                kind: 'tailwind',
                title: 'ลมส่ง x2',
                description: 'พิมพ์ผ่าน 1 คำ เดินหน้า 2 ก้าว (10 วิ)',
                emoji: '⚡',
                triggeredAt,
                endsAt: triggeredAt + durationMs,
              }
            : {
                eventId: `ev_${triggeredAt}`,
                kind: 'blackout',
                title: 'ไฟดับ!',
                description: 'สนามมืดชั่วคราว เหลือแต่ไฟฉายส่องคำศัพท์ (6 วิ)',
                emoji: '🔦',
                triggeredAt,
                endsAt: triggeredAt + durationMs,
              };
        void room.broadcastRandomEvent(evt);
        scheduleNext();
      }, delayMs);
    };

    scheduleNext();
    return () => window.clearTimeout(timerId);
  }, [settings.eventsEnabled, room.broadcastRandomEvent]);

  // Host Authority: Timer & Win Condition Evaluator
  useEffect(() => {
    const id = window.setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
      if (raceFinishedRef.current) return;

      const curPlayers = playersRef.current;
      const connected = curPlayers.filter((p) => p.connected);
      const remainingMs = (raceEndAt ?? currentNow) - currentNow;

      // Finish Line win rules
      if (settings.winCondition === 'distance' && connected.length > 0) {
        const finishers = connected.filter((p) => p.finishedAt !== null);

        // Rule 1: All connected players finished
        if (finishers.length >= connected.length) {
          raceFinishedRef.current = true;
          const finalRankings = computeRankings(curPlayers, raceStartAt, 'distance', currentNow);
          void room.finishRace(finalRankings, 'distance');
          return;
        }

        // Rule 2: Top 3 finished -> start 15s final countdown
        if (finishers.length >= 3 && !finalCountdownTriggeredRef.current) {
          finalCountdownTriggeredRef.current = true;
          setFinalCountdownActive(true);
          const cappedEnd = Math.min(raceEndAt ?? currentNow + 15000, currentNow + 15000);
          void room.shortenRaceEnd(cappedEnd);
          pushFeed('🏁 ท็อป 3 เข้าเส้นชัยแล้ว! นับถอยหลังสุดท้าย 15 วินาที!', 'finish');
        }
      }

      // Rule 3: Time Attack 0s OR Finish Line max time / 15s countdown hits 0
      if (raceEndAt && remainingMs <= 0) {
        raceFinishedRef.current = true;
        const finalRankings = computeRankings(
          curPlayers,
          raceStartAt,
          settings.winCondition,
          currentNow
        );
        void room.finishRace(finalRankings, 'timer');
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [raceEndAt, raceStartAt, settings.winCondition, room.finishRace, room.shortenRaceEnd, pushFeed]);

  // Camera wheel zoom handler (non-passive to prevent page scroll)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || settings.mysteryMode) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      const nextZoom = Math.max(0.5, Math.min(2.2, +(cameraRef.current.zoom + delta).toFixed(2)));
      cameraRef.current.zoom = nextZoom;
      setZoom(nextZoom);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [settings.mysteryMode]);

  const adjustZoom = (delta: number) => {
    const nextZoom = Math.max(0.5, Math.min(2.2, +(cameraRef.current.zoom + delta).toFixed(2)));
    cameraRef.current.zoom = nextZoom;
    setZoom(nextZoom);
  };

  const resetCamera = () => {
    setFollowPlayerId(null);
    followRef.current = null;
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    setZoom(1);
  };

  // Main 60 FPS Canvas Renderer (Normal Track OR Mystery Fog Stage)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();

    const renderNormalTrack = (ts: number, dt: number) => {
      const W = canvas.width;
      const H = canvas.height;
      const list = playersRef.current;
      const cfg = settingsRef.current;
      const laneCount = Math.max(4, list.length);
      const maxSteps = Math.max(
        cfg.winCondition === 'distance' ? cfg.targetSteps : 40,
        ...list.map((p) => p.steps + 10)
      );
      const trackTotalW = START_X + maxSteps * STEP_PX + 240;
      const trackTotalH = HEADER_H + laneCount * LANE_H + 54;

      // Update lerped visual positions
      for (const p of list) {
        const cur = visualStepsRef.current.get(p.playerId) ?? p.steps;
        const next = cur + (p.steps - cur) * Math.min(1, dt * 10);
        visualStepsRef.current.set(p.playerId, next);
      }

      // Follow camera smoothly tracks target player
      if (followRef.current) {
        const idx = list.findIndex((p) => p.playerId === followRef.current);
        if (idx !== -1) {
          const p = list[idx];
          const vStep = visualStepsRef.current.get(p.playerId) ?? p.steps;
          const worldX = START_X + vStep * STEP_PX;
          const worldY = HEADER_H + idx * LANE_H + LANE_H / 2;
          const z = cameraRef.current.zoom;
          const desiredX = worldX - W / (2 * z);
          const desiredY = worldY - H / (2 * z);
          cameraRef.current.x += (desiredX - cameraRef.current.x) * Math.min(1, dt * 8);
          cameraRef.current.y += (desiredY - cameraRef.current.y) * Math.min(1, dt * 8);
        }
      }

      // Clamp camera cleanly
      const z = cameraRef.current.zoom;
      const maxCamX = Math.max(0, trackTotalW - W / z);
      const maxCamY = Math.max(0, trackTotalH - H / z);
      cameraRef.current.x = Math.max(-40, Math.min(maxCamX + 40, cameraRef.current.x));
      cameraRef.current.y = Math.max(-20, Math.min(maxCamY + 20, cameraRef.current.y));

      // Clear background
      ctx.fillStyle = '#18112b';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.scale(z, z);
      ctx.translate(-Math.round(cameraRef.current.x), -Math.round(cameraRef.current.y));
      ctx.imageSmoothingEnabled = false;

      // Stadium pixel sky & crowd header strip
      ctx.fillStyle = '#241a46';
      ctx.fillRect(-200, -100, trackTotalW + 400, HEADER_H + 100);
      // Stadium pixel banner flags
      const bannerColors = ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#f472b6'];
      for (let bx = 0; bx < trackTotalW; bx += 48) {
        ctx.fillStyle = bannerColors[(bx / 48) % bannerColors.length];
        ctx.fillRect(bx, 12, 34, 14);
        ctx.fillStyle = '#120d1d';
        ctx.fillRect(bx, 26, 34, 3);
      }
      // Grass strip below stands
      ctx.fillStyle = '#15803d';
      ctx.fillRect(-100, HEADER_H - 22, trackTotalW + 200, 22);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-100, HEADER_H - 6, trackTotalW + 200, 6);

      // Draw race lanes
      for (let i = 0; i < laneCount; i++) {
        const ly = HEADER_H + i * LANE_H;
        ctx.fillStyle = i % 2 === 0 ? '#a14030' : '#8c3628';
        ctx.fillRect(0, ly, trackTotalW, LANE_H);
        // White dashed lane separator
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (let dx = 0; dx < trackTotalW; dx += 44) {
          ctx.fillRect(dx, ly + LANE_H - 3, 24, 3);
        }
        // Lane number box on left
        ctx.fillStyle = '#1e1633';
        ctx.fillRect(14, ly + 18, 36, 32);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, ly + 18, 36, 32);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 14px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), 32, ly + 39);
      }

      // Distance step markers every 5 steps
      for (let st = 0; st <= maxSteps; st += 5) {
        const mx = START_X + st * STEP_PX;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(mx, HEADER_H, 2, laneCount * LANE_H);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 12px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${st}`, mx, HEADER_H - 28);
      }

      // Checkered Start Line
      for (let cy = HEADER_H; cy < HEADER_H + laneCount * LANE_H; cy += 12) {
        const odd = Math.floor(cy / 12) % 2 === 0;
        ctx.fillStyle = odd ? '#ffffff' : '#120d1d';
        ctx.fillRect(START_X - 8, cy, 8, 12);
        ctx.fillStyle = odd ? '#120d1d' : '#ffffff';
        ctx.fillRect(START_X, cy, 8, 12);
      }

      // Checkered Finish Line (Finish Line mode)
      if (cfg.winCondition === 'distance') {
        const fx = START_X + cfg.targetSteps * STEP_PX;
        for (let cy = HEADER_H; cy < HEADER_H + laneCount * LANE_H; cy += 14) {
          const odd = Math.floor(cy / 14) % 2 === 0;
          ctx.fillStyle = odd ? '#ffffff' : '#120d1d';
          ctx.fillRect(fx - 10, cy, 10, 14);
          ctx.fillStyle = odd ? '#120d1d' : '#ffffff';
          ctx.fillRect(fx, cy, 10, 14);
        }
        // Bright FINISH banner above
        ctx.fillStyle = '#facc15';
        ctx.fillRect(fx - 42, HEADER_H - 52, 84, 24);
        ctx.strokeStyle = '#120d1d';
        ctx.lineWidth = 3;
        ctx.strokeRect(fx - 42, HEADER_H - 52, 84, 24);
        ctx.fillStyle = '#120d1d';
        ctx.font = 'bold 12px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('FINISH', fx, HEADER_H - 36);
      }

      // Bottom grass border
      ctx.fillStyle = '#14532d';
      ctx.fillRect(-100, HEADER_H + laneCount * LANE_H, trackTotalW + 200, 140);

      // Tailwind speed lines effect!
      const isTailwind =
        activeEventRef.current?.kind === 'tailwind' && Date.now() < activeEventRef.current.endsAt;
      if (isTailwind) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        for (let s = 0; s < 18; s++) {
          const sx = ((ts * 0.65 + s * 190) % trackTotalW);
          const sy = HEADER_H + ((s * 53) % (laneCount * LANE_H));
          ctx.fillRect(sx, sy, 48, 3);
        }
      }

      // Draw each runner in their lane
      list.forEach((p, idx) => {
        const ly = HEADER_H + idx * LANE_H;
        const vStep = visualStepsRef.current.get(p.playerId) ?? p.steps;
        const rx = START_X + vStep * STEP_PX;
        const ry = ly + LANE_H / 2;
        const isMoving = Math.abs(p.steps - vStep) > 0.06 || p.wpm > 0;
        const isFollowed = followRef.current === p.playerId;

        // Highlight followed lane
        if (isFollowed) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
          ctx.fillRect(0, ly, trackTotalW, LANE_H);
        }

        // Shadow
        ctx.fillStyle = 'rgba(18, 13, 29, 0.4)';
        ctx.beginPath();
        ctx.ellipse(rx, ry + 20, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Determine animation frame
        let frame = 0;
        if (p.finishedAt !== null) {
          frame = Math.floor(ts * 0.008) % 2 === 0 ? 4 : 0;
        } else if (p.isStunned) {
          frame = 3;
        } else if (isMoving && p.connected) {
          frame = Math.floor(ts * 0.012 + idx) % 2 === 0 ? 1 : 2;
        }

        const img = spriteCacheRef.current.get(p.characterId);
        const drawSize = 64;
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          if (!p.connected) ctx.globalAlpha = 0.45;
          ctx.drawImage(
            img,
            frame * 128,
            0,
            128,
            128,
            Math.round(rx - drawSize / 2),
            Math.round(ry - drawSize / 2 - 6),
            drawSize,
            drawSize
          );
          ctx.restore();
        }

        // Status icons above sprite (Stun / Double Word / Finished)
        if (p.isStunned) {
          ctx.font = 'bold 13px "Silkscreen", monospace';
          ctx.fillStyle = '#fde047';
          ctx.textAlign = 'center';
          ctx.fillText('⚡ STUN', rx, ry - 36);
        } else if (p.doubleWordPending > 0) {
          ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
          ctx.fillStyle = '#fb923c';
          ctx.textAlign = 'center';
          ctx.fillText('🧱 x2คำ', rx, ry - 36);
        } else if (p.finishedAt !== null) {
          ctx.font = 'bold 13px "Silkscreen", monospace';
          ctx.fillStyle = '#4ade80';
          ctx.textAlign = 'center';
          ctx.fillText('🏁 GOAL!', rx, ry - 36);
        }

        // Nameplate + Live Step badge on the left/below runner
        const badgeText = `#${p.rank} ${p.name} (${p.steps})`;
        ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
        ctx.textAlign = 'left';
        const tw = ctx.measureText(badgeText).width;
        const bx = Math.round(rx + 28);
        const by = Math.round(ry - 10);
        ctx.fillStyle = isFollowed ? '#facc15' : 'rgba(18, 13, 29, 0.85)';
        ctx.fillRect(bx, by, tw + 12, 20);
        ctx.strokeStyle = isFollowed ? '#120d1d' : '#4c3b78';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, tw + 12, 20);
        ctx.fillStyle = isFollowed ? '#120d1d' : '#f8fafc';
        ctx.fillText(badgeText, bx + 6, by + 14);
      });

      // Floating item/stun VFX
      vfxRef.current = vfxRef.current.filter((v) => {
        const age = (ts - v.createdAt) / 1000;
        if (age > 1.8) return false;
        const idx = list.findIndex((p) => p.playerId === v.playerId);
        if (idx === -1) return false;
        const vStep = visualStepsRef.current.get(v.playerId) ?? list[idx].steps;
        const vx = START_X + vStep * STEP_PX;
        const vy = HEADER_H + idx * LANE_H + 14 - age * 28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - age / 1.8);
        ctx.font = 'bold 15px "Noto Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#120d1d';
        ctx.fillText(v.text, vx + 2, vy + 2);
        ctx.fillStyle = v.color;
        ctx.fillText(v.text, vx, vy);
        ctx.restore();
        return true;
      });

      ctx.restore();
    };

    const renderMysteryStage = (ts: number) => {
      const W = canvas.width;
      const H = canvas.height;
      ctx.imageSmoothingEnabled = false;

      // Deep mystic twilight gradient bands
      const bands = ['#120a24', '#1b0f36', '#26144a', '#311a5c', '#1c1033'];
      const bh = Math.ceil(H / bands.length);
      bands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * bh, W, bh + 2);
      });

      // Obscured dark mystery lanes
      const trackTop = 150;
      for (let lane = 0; lane < 5; lane++) {
        ctx.fillStyle = lane % 2 === 0 ? 'rgba(65, 36, 112, 0.5)' : 'rgba(48, 25, 87, 0.5)';
        ctx.fillRect(0, trackTop + lane * 52, W, 52);
        ctx.fillStyle = 'rgba(232, 121, 249, 0.16)';
        const off = (ts * 0.14) % 64;
        for (let lx = -64; lx < W + 64; lx += 64) {
          ctx.fillRect(Math.floor(lx - off), trackTop + lane * 52 + 48, 30, 3);
        }
      }

      // Generic anonymous dark pixel silhouettes (NEVER tied to real players/positions!)
      for (let s = 0; s < 6; s++) {
        const sx = ((ts * (0.09 + (s % 3) * 0.03) + s * 175) % (W + 120)) - 60;
        const sy = trackTop + (s % 5) * 52 + 8;
        const bob = Math.floor(ts * 0.012 + s) % 2 === 0 ? -3 : 0;
        ctx.fillStyle = '#0c0618';
        // Generic pixel runner silhouette
        ctx.fillRect(Math.round(sx) + 8, sy + bob, 20, 18); // head
        ctx.fillRect(Math.round(sx) + 10, sy + 18 + bob, 16, 14); // torso
        ctx.fillRect(Math.round(sx) + 6, sy + 30 + (bob === 0 ? 2 : -2), 8, 8); // leg 1
        ctx.fillRect(Math.round(sx) + 22, sy + 30 + (bob === 0 ? -2 : 2), 8, 8); // leg 2
        // Glowing "?" over silhouette
        ctx.fillStyle = '#e879f9';
        ctx.font = 'bold 14px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('?', Math.round(sx) + 18, sy - 6 + bob);
      }

      // Rolling layered 16-bit pixel fog/cloud cover!
      for (let layer = 0; layer < 2; layer++) {
        const speed = layer === 0 ? 0.035 : -0.025;
        ctx.fillStyle = layer === 0 ? 'rgba(139, 92, 246, 0.24)' : 'rgba(216, 180, 254, 0.16)';
        for (let i = -1; i < 8; i++) {
          const cx = Math.floor(((i * 190 + ts * speed) % (W + 260) + (W + 260)) % (W + 260) - 130);
          const cy = 90 + layer * 160 + (i % 3) * 62;
          ctx.fillRect(cx, cy, 136, 36);
          ctx.fillRect(cx + 22, cy - 16, 88, 20);
          ctx.fillRect(cx - 18, cy + 18, 172, 22);
        }
      }

      // Centered Mystery Mode Banner
      ctx.fillStyle = 'rgba(18, 10, 36, 0.85)';
      ctx.fillRect(W / 2 - 260, 32, 520, 82);
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 4;
      ctx.strokeRect(W / 2 - 260, 32, 520, 82);
      ctx.fillStyle = '#f0abfc';
      ctx.font = 'bold 20px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎭 โหมดลุ้นระทึก (MYSTERY RACE)', W / 2, 68);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 13px "Noto Sans Thai", sans-serif';
      ctx.fillText('ซ่อนอันดับและตำแหน่งทั้งหมด — รอลุ้นผลพร้อมกันบนแท่นรางวัล!', W / 2, 96);
    };

    const loop = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      const parent = canvas.parentElement;
      if (parent) {
        const targetW = Math.max(640, parent.clientWidth);
        const targetH = Math.max(430, Math.min(580, window.innerHeight - 250));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }

      if (settingsRef.current.mysteryMode) {
        renderMysteryStage(ts);
      } else {
        renderNormalTrack(ts, dt);
      }
      animId = window.requestAnimationFrame(loop);
    };

    animId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  // Drag-to-pan handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (settings.mysteryMode) return;
    setFollowPlayerId(null);
    followRef.current = null;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const z = cameraRef.current.zoom;
    cameraRef.current.x = dragRef.current.camX - (e.clientX - dragRef.current.startX) / z;
    cameraRef.current.y = dragRef.current.camY - (e.clientY - dragRef.current.startY) / z;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const remainingSec = Math.max(0, Math.ceil(((raceEndAt ?? now) - now) / 1000));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  const rankedPlayers = useMemo(
    () => computeRankings(players, raceStartAt, settings.winCondition, now),
    [players, raceStartAt, settings.winCondition, now]
  );

  const handleEndNow = () => {
    if (raceFinishedRef.current) return;
    raceFinishedRef.current = true;
    const finalRankings = computeRankings(players, raceStartAt, settings.winCondition, Date.now());
    void room.finishRace(finalRankings, 'host_ended');
  };

  if (!session) return null;

  return (
    <div className="min-h-screen p-3 md:p-4 max-w-[1440px] mx-auto space-y-3">
      {/* Host Header Bar */}
      <header className="pixel-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-pixel text-base sm:text-lg text-amber-300">GoType HOST</span>
          <span className="pixel-badge bg-indigo-600 text-white px-2.5 py-1 text-xs">
            ROOM {session.roomCode}
          </span>
          <span className="pixel-badge bg-slate-800 text-cyan-300 px-2.5 py-1 text-xs flex items-center gap-1">
            <Users className="w-3.5 h-3.5" /> {players.filter((p) => p.connected).length} คน
          </span>
          {settings.winCondition === 'distance' ? (
            <span className="pixel-badge bg-emerald-500/20 border-emerald-400 text-emerald-300 px-2.5 py-1 text-xs flex items-center gap-1">
              <Flag className="w-3.5 h-3.5" /> เป้าหมาย {settings.targetSteps} ก้าว
            </span>
          ) : (
            <span className="pixel-badge bg-amber-500/20 border-amber-400 text-amber-300 px-2.5 py-1 text-xs">
              ⏱️ Time Attack
            </span>
          )}
          {settings.mysteryMode && (
            <span className="pixel-badge bg-fuchsia-600 text-white px-2.5 py-1 text-xs flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> MYSTERY MODE
            </span>
          )}
        </div>

        {/* Big Timer */}
        <div
          className={`pixel-panel-dark px-4 py-1.5 font-pixel text-xl sm:text-2xl ${
            remainingSec <= 15 || finalCountdownActive
              ? 'text-rose-400 border-rose-500 animate-pulse'
              : 'text-amber-300'
          }`}
        >
          {mm}:{ss}
        </div>

        {/* Host Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <AudioToggleButton />
          <button
            type="button"
            onClick={() => void room.returnToLobby()}
            className="pixel-btn bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> เริ่มใหม่
          </button>
          <button
            type="button"
            onClick={handleEndNow}
            className="pixel-btn bg-rose-500 hover:bg-rose-400 text-white px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <StopCircle className="w-4 h-4" /> จบเกมทันที
          </button>
        </div>
      </header>

      {/* Active Random Event Banner */}
      {activeEvent && now < activeEvent.endsAt && (
        <div
          className={`pixel-panel px-4 py-2.5 flex items-center justify-between gap-3 animate-pulse ${
            activeEvent.kind === 'tailwind'
              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
              : 'bg-purple-950/95 border-fuchsia-400 text-fuchsia-200'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <span className="text-xl">{activeEvent.emoji}</span>
            <span>อีเวนท์พิเศษ: {activeEvent.title}</span>
            <span className="text-xs sm:text-sm font-normal opacity-90">— {activeEvent.description}</span>
          </div>
          <span className="pixel-badge bg-black/50 px-2.5 py-1 text-xs font-pixel">
            {Math.max(1, Math.ceil((activeEvent.endsAt - now) / 1000))}s
          </span>
        </div>
      )}

      {/* Main Race Canvas + Camera Controls */}
      <div className="relative pixel-panel-dark p-1.5 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full block pixelated ${
            settings.mysteryMode ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
        />

        {/* Interactive Camera Toolbar (Normal Mode only) */}
        {!settings.mysteryMode && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-[#120d1d]/90 p-1.5 border-2 border-slate-700">
            <button
              type="button"
              onClick={() => adjustZoom(-0.18)}
              title="ซูมออก"
              className="pixel-badge bg-slate-800 hover:bg-slate-700 text-white p-1.5"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-arcade text-xs text-amber-300 px-1.5 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(0.18)}
              title="ซูมเข้า"
              className="pixel-badge bg-slate-800 hover:bg-slate-700 text-white p-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetCamera}
              title="รีเซ็ตมุมกล้อง"
              className="pixel-badge bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-2 py-1 text-[11px] font-bold flex items-center gap-1"
            >
              <Crosshair className="w-3.5 h-3.5" /> Reset View
            </button>
          </div>
        )}

        {/* Blackout atmospheric tint on Host view */}
        {activeEvent?.kind === 'blackout' && now < activeEvent.endsAt && (
          <div className="pointer-events-none absolute inset-0 bg-black/55 flex items-center justify-center">
            <div className="pixel-badge bg-black/85 border-amber-400 text-amber-300 px-4 py-2 text-sm font-bold">
              🔦 ไฟดับ! ผู้เล่นกำลังพิมพ์ด้วยแสงไฟฉาย!
            </div>
          </div>
        )}
      </div>

      {/* Bottom Strip: Follow-Player Standings (Normal Mode ONLY) + Live Event Ticker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {!settings.mysteryMode && (
          <div className="lg:col-span-8 pixel-panel p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <Trophy className="w-4 h-4" /> อันดับสด (คลิกชื่อเพื่อล็อกกล้องตาม / ลากเมาส์เพื่อเลื่อนจอ)
              </span>
              {followPlayerId && (
                <span className="text-cyan-300 font-bold">
                  🎥 กำลังตาม: {players.find((p) => p.playerId === followPlayerId)?.name}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
              {rankedPlayers.map((entry) => {
                const isFollowed = followPlayerId === entry.playerId;
                return (
                  <button
                    key={entry.playerId}
                    type="button"
                    onClick={() =>
                      setFollowPlayerId((cur) => (cur === entry.playerId ? null : entry.playerId))
                    }
                    className={`pixel-panel-dark px-2.5 py-1.5 flex items-center gap-2 text-xs transition-colors ${
                      isFollowed
                        ? 'border-amber-400 bg-amber-500/20'
                        : 'hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-pixel text-[11px] text-amber-300">#{entry.rank}</span>
                    <PixelSprite characterId={entry.characterId} state="idle" size={26} />
                    <span className="font-bold max-w-[100px] truncate">{entry.name}</span>
                    <span className="text-emerald-300 font-arcade">{entry.steps} st</span>
                    <span className="text-cyan-300 font-arcade">{entry.wpm} wpm</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Event Ticker (full width in Mystery Mode, 4 cols in Normal Mode) */}
        <div className={`${settings.mysteryMode ? 'lg:col-span-12' : 'lg:col-span-4'} pixel-panel p-3 space-y-1.5`}>
          <div className="text-xs font-bold text-fuchsia-300 flex items-center gap-1.5">
            <Zap className="w-4 h-4" />{' '}
            {settings.mysteryMode ? 'ข่าวด่วนจากสนาม (นิรนาม)' : 'Live Event Feed'}
          </div>
          {feed.length === 0 ? (
            <div className="text-xs text-slate-400 py-2">
              การแข่งขันกำลังดุเดือด! รอชมคอมโบ ไอเทม และอีเวนท์สุ่ม...
            </div>
          ) : (
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {feed.map((item) => (
                <div
                  key={item.id}
                  className={`text-xs px-2 py-1 border-l-4 bg-black/30 ${
                    item.tone === 'event'
                      ? 'border-amber-400 text-amber-200'
                      : item.tone === 'item'
                        ? 'border-fuchsia-400 text-fuchsia-200'
                        : item.tone === 'finish'
                          ? 'border-emerald-400 text-emerald-200'
                          : 'border-cyan-400 text-slate-200'
                  }`}
                >
                  {item.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
