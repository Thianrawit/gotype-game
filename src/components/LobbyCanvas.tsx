import React, { useEffect, useRef } from 'react';
import { Monitor } from 'lucide-react';
import { getCharacterById } from '../data/characters';
import type { EmoteKey, RoomPlayer } from '../types/game';
import type { LobbyEmotePayload, LobbyMovePayload } from '../types/realtime';

export const EMOTE_LIST: { key: string; id: EmoteKey; emoji: string; label: string }[] = [
  { key: '1', id: 'heart', emoji: '❤️', label: 'หัวใจ' },
  { key: '2', id: 'laugh', emoji: '😂', label: 'ฮา' },
  { key: '3', id: 'fire', emoji: '🔥', label: 'ไฟลุก' },
  { key: '4', id: 'bolt', emoji: '⚡', label: 'สายฟ้า' },
];

const EMOTE_SYMBOL: Record<EmoteKey, string> = {
  heart: '❤️',
  laugh: '😂',
  fire: '🔥',
  bolt: '⚡',
};

interface AvatarPhys {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  jumpZ: number;
  targetJumpZ: number;
  vz: number;
  facing: 'left' | 'right';
  isMoving: boolean;
  animTime: number;
}

interface FloatingEmote {
  id: string;
  playerId: string;
  emoji: string;
  createdAt: number;
}

interface DustPuff {
  x: number;
  y: number;
  life: number;
  size: number;
}

interface LobbyCanvasProps {
  players: RoomPlayer[];
  localPlayerId: string | null;
  isPlayer: boolean;
  controlsPaused?: boolean;
  onSendMove: (move: Omit<LobbyMovePayload, 'playerId' | 'ts'>, force?: boolean) => void;
  onSendEmote: (emote: EmoteKey) => void;
  registerHandlers: (handlers: {
    onMove: (payload: LobbyMovePayload) => void;
    onEmote: (payload: LobbyEmotePayload) => void;
  }) => void;
}

const WORLD_W = 860;
const WORLD_H = 440;
const PLAY_MIN_X = 48;
const PLAY_MAX_X = WORLD_W - 48;
const PLAY_MIN_Y = 148;
const PLAY_MAX_Y = WORLD_H - 36;

export const LobbyCanvas: React.FC<LobbyCanvasProps> = ({
  players,
  localPlayerId,
  isPlayer,
  controlsPaused = false,
  onSendMove,
  onSendEmote,
  registerHandlers,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const avatarsRef = useRef<Map<string, AvatarPhys>>(new Map());
  const emotesRef = useRef<FloatingEmote[]>([]);
  const dustsRef = useRef<DustPuff[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const spriteCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const playersRef = useRef<RoomPlayer[]>(players);
  playersRef.current = players;

  const onSendMoveRef = useRef(onSendMove);
  onSendMoveRef.current = onSendMove;
  const onSendEmoteRef = useRef(onSendEmote);
  onSendEmoteRef.current = onSendEmote;

  // Ensure every player has a spawn position and preloaded sprite image
  useEffect(() => {
    const map = avatarsRef.current;
    const activeIds = new Set(players.map((p) => p.playerId));

    // Remove departed players
    for (const id of Array.from(map.keys())) {
      if (!activeIds.has(id)) map.delete(id);
    }

    players.forEach((p, idx) => {
      if (!map.has(p.playerId)) {
        const col = idx % 6;
        const row = Math.floor(idx / 6);
        const sx = 140 + col * 115 + ((idx * 29) % 25);
        const sy = 210 + (row % 3) * 70 + ((idx * 17) % 18);
        map.set(p.playerId, {
          x: sx,
          y: sy,
          targetX: sx,
          targetY: sy,
          jumpZ: 0,
          targetJumpZ: 0,
          vz: 0,
          facing: 'right',
          isMoving: false,
          animTime: idx * 0.5,
        });
      }

      const char = getCharacterById(p.characterId);
      if (!spriteCacheRef.current.has(char.id)) {
        const img = new Image();
        img.src = char.spriteUrl;
        spriteCacheRef.current.set(char.id, img);
      }
    });
  }, [players]);

  // Register realtime move & emote listeners
  useEffect(() => {
    registerHandlers({
      onMove: (payload) => {
        if (payload.playerId === localPlayerId) return;
        const existing = avatarsRef.current.get(payload.playerId);
        if (existing) {
          existing.targetX = Math.max(PLAY_MIN_X, Math.min(PLAY_MAX_X, payload.x));
          existing.targetY = Math.max(PLAY_MIN_Y, Math.min(PLAY_MAX_Y, payload.y));
          existing.targetJumpZ = payload.jumpZ;
          existing.facing = payload.facing;
          existing.isMoving = payload.isMoving;
        } else {
          avatarsRef.current.set(payload.playerId, {
            x: payload.x,
            y: payload.y,
            targetX: payload.x,
            targetY: payload.y,
            jumpZ: payload.jumpZ,
            targetJumpZ: payload.jumpZ,
            vz: 0,
            facing: payload.facing,
            isMoving: payload.isMoving,
            animTime: 0,
          });
        }
      },
      onEmote: (payload) => {
        emotesRef.current.push({
          id: payload.id,
          playerId: payload.playerId,
          emoji: EMOTE_SYMBOL[payload.emote] ?? '❤️',
          createdAt: performance.now(),
        });
      },
    });
  }, [localPlayerId, registerHandlers]);

  // Keyboard controls for Players (paused cleanly when Character Picker Modal is open)
  useEffect(() => {
    if (!isPlayer || !localPlayerId || controlsPaused) {
      keysRef.current.clear();
      return;
    }

    const isEditableTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const code = e.code;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'Space') {
        const av = avatarsRef.current.get(localPlayerId);
        if (av && av.jumpZ <= 0.5) {
          av.vz = 330;
          dustsRef.current.push(
            { x: av.x - 10, y: av.y + 4, life: 1, size: 7 },
            { x: av.x + 10, y: av.y + 4, life: 1, size: 7 }
          );
        }
        return;
      }

      if (e.key === '1') {
        onSendEmoteRef.current('heart');
        return;
      }
      if (e.key === '2') {
        onSendEmoteRef.current('laugh');
        return;
      }
      if (e.key === '3') {
        onSendEmoteRef.current('fire');
        return;
      }
      if (e.key === '4') {
        onSendEmoteRef.current('bolt');
        return;
      }

      keysRef.current.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isPlayer, localPlayerId, controlsPaused]);

  // 60 FPS Render & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();
    let prevLocalMoving = false;
    let prevLocalJumping = false;

    const drawSchoolyard = (now: number) => {
      // Sky
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, WORLD_W, 118);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(0, 74, WORLD_W, 44);

      // Slow floating pixel clouds
      ctx.fillStyle = '#f8fafc';
      const cOff = (now * 0.012) % (WORLD_W + 180);
      for (let i = 0; i < 4; i++) {
        const cx = Math.floor(((i * 250 + cOff) % (WORLD_W + 180)) - 100);
        const cy = 20 + (i % 2) * 20;
        ctx.fillRect(cx, cy, 68, 16);
        ctx.fillRect(cx + 12, cy - 10, 40, 10);
      }

      // 16-bit Thai School Building Silhouette in top backdrop
      ctx.fillStyle = '#fde68a'; // cream wall
      ctx.fillRect(180, 56, 500, 66);
      // Red pixel roof
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(166, 38, 528, 20);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(178, 30, 504, 10);
      // Center pediment & clock
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(390, 42, 80, 80);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(420, 52, 20, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(424, 56, 12, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(429, 58, 2, 5);
      ctx.fillRect(429, 62, 5, 2);
      // Windows
      for (let wx = 204; wx <= 640; wx += 44) {
        if (wx > 370 && wx < 470) continue;
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(wx, 72, 24, 24);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(wx + 3, 75, 8, 8);
      }
      // Entrance door
      ctx.fillStyle = '#78350f';
      ctx.fillRect(412, 88, 36, 34);

      // Flagpole on the left with Thai Flag!
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(92, 24, 5, 98);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(91, 20, 7, 5);
      const wave = Math.sin(now * 0.006) > 0 ? 1 : 0;
      const fx = 97;
      const fy = 28;
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(fx, fy, 30, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx, fy + 4, 30, 4);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(fx, fy + 8 + wave, 30, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx, fy + 16, 30, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(fx, fy + 20, 30, 4);

      // Pixel trees on corners
      const drawTree = (tx: number, ty: number) => {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx + 12, ty + 28, 12, 24);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(tx, ty + 8, 36, 24);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(tx + 6, ty, 24, 18);
      };
      drawTree(24, 72);
      drawTree(792, 72);
      drawTree(730, 76);

      // Grass perimeter
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, 120, WORLD_W, WORLD_H - 120);
      ctx.fillStyle = '#22c55e';
      for (let gx = 0; gx < WORLD_W; gx += 32) {
        for (let gy = 120; gy < WORLD_H; gy += 32) {
          if (((gx + gy) / 32) % 2 === 0) {
            ctx.fillRect(gx, gy, 32, 32);
          }
        }
      }

      // Courtyard playground concrete/sand center
      ctx.fillStyle = '#d6c3a5';
      ctx.fillRect(36, 140, WORLD_W - 72, WORLD_H - 166);
      // Border curb
      ctx.strokeStyle = '#92795a';
      ctx.lineWidth = 4;
      ctx.strokeRect(36, 140, WORLD_W - 72, WORLD_H - 166);

      // Chalk court lines + center circle
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeRect(64, 162, WORLD_W - 128, WORLD_H - 210);
      ctx.beginPath();
      ctx.moveTo(WORLD_W / 2, 162);
      ctx.lineTo(WORLD_W / 2, WORLD_H - 48);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(WORLD_W / 2, 272, 46, 0, Math.PI * 2);
      ctx.stroke();

      // White pixel fence along top of yard
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 118, WORLD_W, 5);
      for (let fx2 = 8; fx2 < WORLD_W; fx2 += 28) {
        ctx.fillRect(fx2, 110, 6, 18);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (canvas.width !== WORLD_W || canvas.height !== WORLD_H) {
        canvas.width = WORLD_W;
        canvas.height = WORLD_H;
      }

      ctx.imageSmoothingEnabled = false;

      // 1) Update local player physics
      if (isPlayer && localPlayerId) {
        const av = avatarsRef.current.get(localPlayerId);
        if (av) {
          let dx = 0;
          let dy = 0;
          const keys = keysRef.current;
          if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;

          const moving = dx !== 0 || dy !== 0;
          if (moving) {
            const len = Math.hypot(dx, dy);
            const speed = 215;
            av.x = Math.max(PLAY_MIN_X, Math.min(PLAY_MAX_X, av.x + (dx / len) * speed * dt));
            av.y = Math.max(PLAY_MIN_Y, Math.min(PLAY_MAX_Y, av.y + (dy / len) * speed * dt));
            if (dx < 0) av.facing = 'left';
            else if (dx > 0) av.facing = 'right';
            av.animTime += dt * 9;
            if (av.jumpZ <= 0.5 && Math.random() < 0.22) {
              dustsRef.current.push({ x: av.x, y: av.y + 4, life: 0.7, size: 5 });
            }
          }
          av.isMoving = moving;

          // Jump gravity physics
          if (av.jumpZ > 0 || av.vz > 0) {
            av.jumpZ += av.vz * dt;
            av.vz -= 1150 * dt;
            if (av.jumpZ <= 0) {
              av.jumpZ = 0;
              av.vz = 0;
              dustsRef.current.push({ x: av.x, y: av.y + 4, life: 0.85, size: 8 });
            }
          }

          const jumping = av.jumpZ > 0.5;
          const stoppedNow = (prevLocalMoving && !moving) || (prevLocalJumping && !jumping);

          if (moving || jumping || stoppedNow) {
            onSendMoveRef.current(
              {
                x: Math.round(av.x),
                y: Math.round(av.y),
                jumpZ: Math.round(av.jumpZ),
                facing: av.facing,
                isMoving: moving,
              },
              stoppedNow
            );
          }

          prevLocalMoving = moving;
          prevLocalJumping = jumping;
        }
      }

      // 2) Smooth client-side interpolation for remote players
      for (const [pid, av] of avatarsRef.current.entries()) {
        if (pid === localPlayerId && isPlayer) continue;
        const lerp = Math.min(1, dt * 13);
        const dist = Math.hypot(av.targetX - av.x, av.targetY - av.y);
        av.x += (av.targetX - av.x) * lerp;
        av.y += (av.targetY - av.y) * lerp;
        av.jumpZ += (av.targetJumpZ - av.jumpZ) * Math.min(1, dt * 16);
        if (av.isMoving || dist > 1.5) {
          av.animTime += dt * 9;
        }
      }

      // 3) Draw environment
      drawSchoolyard(now);

      // 4) Draw & update dust puffs
      dustsRef.current = dustsRef.current.filter((d) => {
        d.life -= dt * 2.6;
        if (d.life <= 0) return false;
        ctx.fillStyle = `rgba(255, 250, 235, ${d.life * 0.7})`;
        const s = Math.max(2, Math.round(d.size * d.life));
        ctx.fillRect(Math.round(d.x - s / 2), Math.round(d.y - s / 2), s, s);
        return true;
      });

      // 5) Draw players Y-sorted (painter's algorithm)
      const currentPlayers = playersRef.current.filter((p) => p.connected);
      const renderList = currentPlayers
        .map((p) => ({ player: p, av: avatarsRef.current.get(p.playerId) }))
        .filter((item): item is { player: RoomPlayer; av: AvatarPhys } => Boolean(item.av))
        .sort((a, b) => a.av.y - b.av.y);

      for (const { player, av } of renderList) {
        const isMe = player.playerId === localPlayerId;
        const drawSize = 68;
        const px = Math.round(av.x);
        const py = Math.round(av.y);

        // Ground shadow (shrinks when jumping!)
        const shadowScale = Math.max(0.45, 1 - av.jumpZ / 110);
        ctx.fillStyle = 'rgba(18, 13, 29, 0.35)';
        ctx.beginPath();
        ctx.ellipse(px, py + 4, 18 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Determine frame: celebrate on jump peak, run1/run2 when moving, idle otherwise
        let frame = 0;
        if (av.jumpZ > 10) {
          frame = 4;
        } else if (av.isMoving) {
          frame = Math.floor(av.animTime) % 2 === 0 ? 1 : 2;
        }

        const img = spriteCacheRef.current.get(player.characterId);
        const drawX = px - drawSize / 2;
        const drawY = py - drawSize + 10 - Math.round(av.jumpZ);

        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          if (av.facing === 'left') {
            ctx.translate(px, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(img, frame * 128, 0, 128, 128, -drawSize / 2, drawY, drawSize, drawSize);
          } else {
            ctx.drawImage(img, frame * 128, 0, 128, 128, drawX, drawY, drawSize, drawSize);
          }
          ctx.restore();
        }

        // Crisp nameplate badge above character
        ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        const label = isMe ? `${player.name} (คุณ)` : player.name;
        const textW = ctx.measureText(label).width;
        const boxW = textW + 12;
        const boxY = drawY - 14;

        ctx.fillStyle = isMe ? 'rgba(245, 158, 11, 0.94)' : 'rgba(20, 14, 36, 0.82)';
        ctx.fillRect(Math.round(px - boxW / 2), boxY, Math.round(boxW), 18);
        ctx.strokeStyle = '#120d1d';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(px - boxW / 2), boxY, Math.round(boxW), 18);
        ctx.fillStyle = isMe ? '#0f172a' : '#f8fafc';
        ctx.fillText(label, px, boxY + 13);
      }

      // 6) Draw floating emotes
      emotesRef.current = emotesRef.current.filter((em) => {
        const age = (now - em.createdAt) / 1000;
        if (age > 1.7) return false;
        const av = avatarsRef.current.get(em.playerId);
        if (!av) return false;
        const alpha = age < 1.2 ? 1 : Math.max(0, 1 - (age - 1.2) / 0.5);
        const rise = age * 34;
        const ex = Math.round(av.x);
        const ey = Math.round(av.y - 76 - av.jumpZ - rise);

        ctx.save();
        ctx.globalAlpha = alpha;
        // White speech bubble
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 16, ey - 16, 32, 28);
        ctx.strokeStyle = '#120d1d';
        ctx.lineWidth = 2;
        ctx.strokeRect(ex - 16, ey - 16, 32, 28);
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(em.emoji, ex, ey + 4);
        ctx.restore();
        return true;
      });

      // Empty yard hint when Host is waiting for players
      if (renderList.length === 0) {
        ctx.fillStyle = 'rgba(20, 14, 36, 0.72)';
        ctx.fillRect(WORLD_W / 2 - 210, WORLD_H / 2 + 24, 420, 44);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.strokeRect(WORLD_W / 2 - 210, WORLD_H / 2 + 24, 420, 44);
        ctx.font = 'bold 15px "Noto Sans Thai", sans-serif';
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.fillText('รอผู้เล่นกรอกรหัสห้องเพื่อเข้าสนามโรงเรียน...', WORLD_W / 2, WORLD_H / 2 + 52);
      }

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, [isPlayer, localPlayerId]);

  return (
    <div className="space-y-2.5">
      <div className="pixel-panel-dark p-1.5 overflow-hidden">
        <canvas
          ref={canvasRef}
          width={WORLD_W}
          height={WORLD_H}
          className="w-full h-auto block pixelated bg-[#38bdf8]"
        />
      </div>

      {/* Controls & Quick Emote Bar */}
      <div className="pixel-panel-dark px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
          {isPlayer ? (
            <>
              <span>
                <kbd className="pixel-badge bg-slate-700 text-white px-1.5 py-0.5">WASD</kbd> / ลูกศร เดิน
              </span>
              <span>
                <kbd className="pixel-badge bg-slate-700 text-white px-1.5 py-0.5">Space</kbd> กระโดด
              </span>
              <span>
                <kbd className="pixel-badge bg-slate-700 text-white px-1.5 py-0.5">1-4</kbd> อีโมต
              </span>
            </>
          ) : (
            <span className="text-amber-300 font-bold flex items-center gap-1.5">
              <Monitor className="w-4 h-4 shrink-0" /> หน้าจอครูผู้สร้างห้อง — ผู้เล่นทุกคนเดินเล่นและกดอีโมตในสนามโรงเรียนแบบเรียลไทม์!
            </span>
          )}
        </div>

        {isPlayer && (
          <div className="flex items-center gap-1.5">
            {EMOTE_LIST.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => onSendEmote(em.id)}
                title={`กด ${em.key}: ${em.label}`}
                className="pixel-btn bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-sm flex items-center gap-1"
              >
                <span>{em.emoji}</span>
                <span className="text-[10px] font-arcade text-slate-400">{em.key}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
