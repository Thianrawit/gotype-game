export type InputMode = 'single_key' | 'word' | 'mixed';
export type LanguageMode = 'th' | 'en' | 'mixed';

export interface TypingModeConfig {
  inputMode: InputMode;
  languageMode: LanguageMode;
}

export type PromptLanguage = 'th' | 'en';
export type PromptKind = 'single_key' | 'word';

export interface PromptItem {
  index: number;
  text: string;
  lang: PromptLanguage;
  kind: PromptKind;
}

export type SpriteAnimState = 'idle' | 'run' | 'stun' | 'celebrate';

export type CharacterCategory = 'boy' | 'girl' | 'pet' | 'special';

export interface CharacterDef {
  id: string;
  name: string;
  category: CharacterCategory;
  categoryLabel: string;
  spriteUrl: string;
  accentColor: string;
}

export type ItemType = 'double_word' | 'knockback' | 'stun_3s';

export type WinCondition = 'timer' | 'distance';

export type RoomStatus = 'home' | 'lobby' | 'countdown' | 'racing' | 'results';

export type PlayerRole = 'host' | 'player';

export type EmoteKey = 'heart' | 'laugh' | 'fire' | 'bolt';

export interface RoomSettings {
  maxPlayers: number; // 2-30, default 15
  inputMode: InputMode;
  languageMode: LanguageMode;
  winCondition: WinCondition; // 'timer' = Time Attack, 'distance' = Finish Line
  targetSteps: number; // Finish Line target steps (30/50/80/custom)
  timeLimitSec: number; // Time Attack duration OR Finish Line max time limit
  itemsEnabled: boolean;
  eventsEnabled: boolean;
  mysteryMode: boolean;
  isLocked: boolean;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 15,
  inputMode: 'word',
  languageMode: 'mixed',
  winCondition: 'distance',
  targetSteps: 30,
  timeLimitSec: 120,
  itemsEnabled: true,
  eventsEnabled: true,
  mysteryMode: false,
  isLocked: false,
};

export interface SessionInfo {
  roomCode: string;
  playerId: string;
  playerName: string;
  characterId: string;
  role: PlayerRole;
}

export interface RoomPlayer {
  playerId: string;
  name: string;
  characterId: string;
  role: PlayerRole;
  joinedAt: number;
  connected: boolean;
  // Race live telemetry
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
  rank: number;
}

export interface RankingEntry {
  rank: number;
  playerId: string;
  name: string;
  characterId: string;
  steps: number;
  wpm: number;
  accuracy: number;
  totalErrors: number;
  finishedAt: number | null;
  elapsedSec: number;
}

export type RandomEventKind = 'tailwind' | 'blackout';

export interface ActiveRandomEvent {
  eventId: string;
  kind: RandomEventKind;
  title: string;
  description: string;
  triggeredAt: number;
  endsAt: number;
}
