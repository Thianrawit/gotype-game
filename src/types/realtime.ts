import type {
  ActiveRandomEvent,
  EmoteKey,
  ItemType,
  PlayerRole,
  RankingEntry,
  RoomSettings,
  RoomStatus,
} from './game';

export interface PresencePayload {
  playerId: string;
  name: string;
  characterId: string;
  role: PlayerRole;
  joinedAt: number;
  // Populated by Host so joining clients can validate immediately via Presence sync
  settings?: RoomSettings;
  status?: RoomStatus;
  playerCount?: number;
}

export interface RoomStateBroadcast {
  hostId: string;
  settings: RoomSettings;
  status: RoomStatus;
  seed: string;
  countdownStartAt: number | null;
  raceStartAt: number | null;
  raceEndAt: number | null;
  resultsRevealedAt: number | null;
  activeEvent: ActiveRandomEvent | null;
  rankings: RankingEntry[];
}

export interface LobbyMovePayload {
  playerId: string;
  x: number;
  y: number;
  jumpZ: number;
  facing: 'left' | 'right';
  isMoving: boolean;
  ts: number;
}

export interface LobbyEmotePayload {
  id: string;
  playerId: string;
  emote: EmoteKey;
  ts: number;
}

export interface PlayerKickPayload {
  targetPlayerId: string;
}

export interface PlayerCharacterUpdatedPayload {
  playerId: string;
  characterId: string;
  name?: string;
  ts: number;
}

export interface PlayerProgressPayload {
  playerId: string;
  name: string;
  characterId: string;
  steps: number;
  wpm: number;
  netWpm: number;
  accuracy: number;
  totalErrors: number;
  combo: number;
  isStunned: boolean;
  stunUntil: number;
  doubleWordPending: number;
  heldItem: ItemType | null;
  isFinished: boolean;
  finishedAt: number | null;
  ts: number;
}

export interface ItemUsePayload {
  eventId: string;
  casterId: string;
  casterName: string;
  targetId: string;
  targetName: string;
  item: ItemType;
  ts: number;
}

export interface ItemResultPayload {
  eventId: string;
  casterId: string;
  casterName: string;
  targetId: string;
  targetName: string;
  item: ItemType;
  applied: boolean;
  blockedByImmunity: boolean;
  ts: number;
}

export interface PlayerProgress {
  playerId: string;
  name: string;
  characterId: string;
  steps: number;
  wpm: number;
  netWpm: number;
  accuracy: number;
  totalErrors: number;
  combo: number;
  isStunned: boolean;
  stunUntil: number;
  doubleWordPending: number;
  heldItem: ItemType | null;
  isFinished: boolean;
  finishedAt: number | null;
  lastStepAt: number;
}

export interface PlayerFinishPayload {
  playerId: string;
  name: string;
  characterId: string;
  steps: number;
  netWpm: number;
  accuracy: number;
  totalErrors: number;
  finishedAt: number;
  ts: number;
}

export interface RaceFinishPayload {
  rankings: RankingEntry[];
  endedAt: number;
  reason: 'distance' | 'timer' | 'host_ended';
}
