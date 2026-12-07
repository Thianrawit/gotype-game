import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEFAULT_ROOM_SETTINGS, type RoomPlayer, type RoomSettings } from '../types/game';
import type { PlayerProgress, PresencePayload } from '../types/realtime';
import { generatePlayerId } from './session';

export interface RoomVerifyResult {
  ok: boolean;
  error?: string;
  settings?: RoomSettings;
  playerCount?: number;
  maxPlayers?: number;
}

export function sortPlayersByRank(list: RoomPlayer[], winCondition: 'timer' | 'distance'): RoomPlayer[] {
  return [...list]
    .sort((a, b) => {
      if (winCondition === 'distance') {
        if (a.finishedAt !== null && b.finishedAt !== null) return a.finishedAt - b.finishedAt;
        if (a.finishedAt !== null) return -1;
        if (b.finishedAt !== null) return 1;
      }
      if (b.steps !== a.steps) return b.steps - a.steps;
      if (b.wpm !== a.wpm) return b.wpm - a.wpm;
      if (a.totalErrors !== b.totalErrors) return a.totalErrors - b.totalErrors;
      return a.joinedAt - b.joinedAt;
    })
    .map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function resetPlayerForRound(p: RoomPlayer): RoomPlayer {
  return {
    ...p,
    steps: 0,
    wpm: 0,
    netWpm: 0,
    accuracy: 100,
    totalErrors: 0,
    combo: 0,
    isStunned: false,
    stunUntil: 0,
    doubleWordPending: 0,
    heldItem: null,
    isFinished: false,
    finishedAt: null,
  };
}

export function applyProgressToPlayer(p: RoomPlayer, prog?: PlayerProgress): RoomPlayer {
  if (!prog) return p;
  return {
    ...p,
    name: prog.name || p.name,
    characterId: prog.characterId || p.characterId,
    steps: prog.steps,
    wpm: prog.netWpm,
    netWpm: prog.netWpm,
    accuracy: prog.accuracy,
    totalErrors: prog.totalErrors,
    combo: prog.combo,
    isStunned: prog.isFinished ? false : prog.isStunned,
    stunUntil: prog.isFinished ? 0 : prog.stunUntil,
    doubleWordPending: prog.isFinished ? 0 : prog.doubleWordPending,
    heldItem: prog.isFinished ? null : prog.heldItem,
    isFinished: prog.isFinished,
    finishedAt: prog.finishedAt,
  };
}

export function mergeProgressMapIntoPlayers(
  prev: RoomPlayer[],
  progressMap: Record<string, PlayerProgress>,
  winCondition: 'timer' | 'distance'
): RoomPlayer[] {
  const byId = new Map<string, RoomPlayer>(prev.map((p) => [p.playerId, p]));
  for (const [pid, prog] of Object.entries(progressMap)) {
    const existing = byId.get(pid);
    if (existing) {
      byId.set(pid, applyProgressToPlayer(existing, prog));
    } else {
      byId.set(pid, {
        playerId: pid,
        name: prog.name || 'ผู้เล่น',
        characterId: prog.characterId || 'boy_student',
        role: 'player',
        joinedAt: prog.lastStepAt || Date.now(),
        connected: true,
        steps: prog.steps,
        wpm: prog.netWpm,
        netWpm: prog.netWpm,
        accuracy: prog.accuracy,
        totalErrors: prog.totalErrors,
        combo: prog.combo,
        isStunned: prog.isFinished ? false : prog.isStunned,
        stunUntil: prog.isFinished ? 0 : prog.stunUntil,
        doubleWordPending: prog.isFinished ? 0 : prog.doubleWordPending,
        heldItem: prog.isFinished ? null : prog.heldItem,
        isFinished: prog.isFinished,
        finishedAt: prog.finishedAt,
        rank: byId.size + 1,
      });
    }
  }
  return sortPlayersByRank(Array.from(byId.values()), winCondition);
}

export function mergePresenceIntoPlayers(
  prev: RoomPlayer[],
  entries: PresencePayload[],
  progressMap: Record<string, PlayerProgress>,
  inLobby: boolean,
  winCondition: 'timer' | 'distance'
): RoomPlayer[] {
  const activeById = new Map<string, PresencePayload>();
  for (const e of entries) {
    if (e.role === 'player') activeById.set(e.playerId, e);
  }

  const map = new Map<string, RoomPlayer>();
  for (const ex of prev) {
    if (ex.role !== 'player') continue;
    const prog = progressMap[ex.playerId];
    if (activeById.has(ex.playerId)) {
      const latest = activeById.get(ex.playerId)!;
      map.set(ex.playerId, applyProgressToPlayer({ ...ex, name: latest.name, characterId: latest.characterId, connected: true }, prog));
    } else if (!inLobby) {
      map.set(ex.playerId, { ...ex, connected: false });
    }
  }

  for (const [pid, entry] of activeById.entries()) {
    if (!map.has(pid)) {
      const base: RoomPlayer = {
        playerId: pid,
        name: entry.name,
        characterId: entry.characterId,
        role: 'player',
        joinedAt: entry.joinedAt || Date.now(),
        connected: true,
        steps: 0,
        wpm: 0,
        netWpm: 0,
        accuracy: 100,
        totalErrors: 0,
        combo: 0,
        isStunned: false,
        stunUntil: 0,
        doubleWordPending: 0,
        heldItem: null,
        isFinished: false,
        finishedAt: null,
        rank: 0,
      };
      map.set(pid, applyProgressToPlayer(base, progressMap[pid]));
    }
  }

  return sortPlayersByRank(Array.from(map.values()), winCondition);
}

/**
 * Verifies a room code via a short-lived Presence check on `room:<CODE>`,
 * awaiting full channel cleanup before resolving so Join never collides on the topic.
 */
export async function verifyRoomCode(rawCode: string): Promise<RoomVerifyResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'ยังไม่ได้ตั้งค่า Supabase ในไฟล์ .env' };
  }
  const client = supabase;
  const code = rawCode.trim().toUpperCase();
  if (code.length < 4 || code.length > 6) {
    return { ok: false, error: 'รหัสห้องต้องมี 4–6 ตัวอักษร' };
  }

  // Remove any leftover channel with the same topic before probing
  const topic = `realtime:room:${code}`;
  for (const ch of client.getChannels().filter((c) => c.topic === topic || c.topic === `room:${code}`)) {
    try {
      await client.removeChannel(ch);
    } catch {
      // Ignore
    }
  }

  return new Promise<RoomVerifyResult>((resolve) => {
    let settled = false;
    const probeChannel = client.channel(`room:${code}`, {
      config: { presence: { key: `probe_${generatePlayerId()}` } },
    });

    const finish = async (result: RoomVerifyResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      try {
        await client.removeChannel(probeChannel);
      } catch {
        // Ignore
      }
      resolve(result);
    };

    const inspect = () => {
      const entries = Object.values(probeChannel.presenceState<PresencePayload>()).flat();
      const host = entries.find((e) => e.role === 'host');
      if (!host) return;
      const playerCount = entries.filter((e) => e.role === 'player').length;
      const settings = host.settings ?? DEFAULT_ROOM_SETTINGS;
      const status = host.status ?? 'lobby';
      const maxPlayers = settings.maxPlayers ?? 15;

      if (settings.isLocked) return void finish({ ok: false, error: 'ห้องนี้ถูกล็อกแล้ว ไม่สามารถเข้าร่วมได้' });
      if (status !== 'lobby') return void finish({ ok: false, error: 'ห้องนี้เริ่มแข่งขันไปแล้ว ไม่สามารถเข้าร่วมได้' });
      if (playerCount >= maxPlayers) return void finish({ ok: false, error: `ห้องเต็มแล้ว (${playerCount}/${maxPlayers} คน)` });
      void finish({ ok: true, settings, playerCount, maxPlayers });
    };

    probeChannel
      .on('presence', { event: 'sync' }, inspect)
      .on('presence', { event: 'join' }, inspect)
      .subscribe((subStatus, err) => {
        console.log(`[GoType RT Probe] status=${subStatus}`, err ?? '');
        if (subStatus === 'SUBSCRIBED') inspect();
        else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
          void finish({ ok: false, error: 'เชื่อมต่อห้องไม่สำเร็จ กรุณาลองใหม่' });
        }
      });

    const timeoutId = window.setTimeout(() => {
      void finish({ ok: false, error: 'ไม่พบห้องนี้ หรือครูผู้สร้างห้องปิดห้องไปแล้ว' });
    }, 3000);
  });
}
