import type { ItemType, RankingEntry, RoomSettings, RoomStatus, SessionInfo } from '../types/game';

const SESSION_KEY = 'gotype_session_v1';
const HOST_SNAPSHOT_KEY = 'gotype_host_snapshot_v1';
const RACE_PROGRESS_KEY = 'gotype_race_progress_v1';

export interface HostRoomSnapshot {
  roomCode: string;
  settings: RoomSettings;
  status: RoomStatus;
  seed: string;
  countdownStartAt: number | null;
  raceStartAt: number | null;
  raceEndAt: number | null;
  resultsRevealedAt: number | null;
  rankings: RankingEntry[];
}

export interface SavedRaceProgress {
  roomCode: string;
  seed: string;
  promptIndex: number;
  steps: number;
  completedPrompts: number;
  correctChars: number;
  totalErrors: number;
  consecutiveErrors: number;
  combo: number;
  maxCombo: number;
  heldItem: ItemType | null;
  doubleWordPending: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export function saveSession(info: SessionInfo): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSession(): SessionInfo | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionInfo>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.playerName === 'string' &&
      typeof parsed.characterId === 'string' &&
      (parsed.role === 'host' || parsed.role === 'player')
    ) {
      return parsed as SessionInfo;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(HOST_SNAPSHOT_KEY);
    sessionStorage.removeItem(RACE_PROGRESS_KEY);
  } catch {
    // Ignore
  }
}

export function saveHostSnapshot(snap: HostRoomSnapshot): void {
  try {
    sessionStorage.setItem(HOST_SNAPSHOT_KEY, JSON.stringify(snap));
  } catch {
    // Ignore
  }
}

export function loadHostSnapshot(roomCode: string): HostRoomSnapshot | null {
  try {
    const raw = sessionStorage.getItem(HOST_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HostRoomSnapshot>;
    if (parsed.roomCode === roomCode && parsed.settings && parsed.status && parsed.seed) {
      return parsed as HostRoomSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRaceProgress(progress: SavedRaceProgress): void {
  try {
    sessionStorage.setItem(RACE_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore
  }
}

export function loadRaceProgress(roomCode: string, seed: string): SavedRaceProgress | null {
  try {
    const raw = sessionStorage.getItem(RACE_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRaceProgress>;
    if (parsed.roomCode === roomCode && parsed.seed === seed && typeof parsed.steps === 'number') {
      return parsed as SavedRaceProgress;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearRaceProgress(): void {
  try {
    sessionStorage.removeItem(RACE_PROGRESS_KEY);
  } catch {
    // Ignore
  }
}

export function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}
