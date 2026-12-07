import { generatePromptSequence } from '../data/wordBank';
import type { ItemType, PromptItem, PromptLanguage, TypingModeConfig } from '../types/game';

const THAI_REGEX = /[\u0E00-\u0E7F]/;
const LATIN_REGEX = /[a-zA-Z]/;
const THAI_TONE_MARKS = new Set(['\u0E48', '\u0E49', '\u0E4A', '\u0E4B', '\u0E4C']);
const THAI_COMBINING_VOWELS = new Set([
  '\u0E31', '\u0E34', '\u0E35', '\u0E36', '\u0E37', '\u0E38', '\u0E39', '\u0E3A', '\u0E47',
]);

export const ITEMS_LIST: readonly ItemType[] = ['double_word', 'knockback', 'stun_3s'];

export const ITEM_META: Record<
  ItemType,
  { id: ItemType; name: string; shortLabel: string; description: string; color: string }
> = {
  double_word: {
    id: 'double_word',
    name: 'เบิ้ลคำ',
    shortLabel: 'เบิ้ลคำ x2',
    description: 'เป้าหมายต้องพิมพ์ผ่าน 2 คำเพื่อเดิน 1 ก้าว (1 รอบ)',
    color: '#f59e0b',
  },
  knockback: {
    id: 'knockback',
    name: 'ถอยหลัง 1 ก้าว',
    shortLabel: 'ผลักถอย -1',
    description: 'ผลักเป้าหมายถอยหลัง 1 ก้าวทันที',
    color: '#ef4444',
  },
  stun_3s: {
    id: 'stun_3s',
    name: 'สตั้น 3 วิ',
    shortLabel: 'สตั้น 3 วิ',
    description: 'ทำให้เป้าหมายมึนงงพิมพ์ไม่ได้ 3 วินาที',
    color: '#a855f7',
  },
};

export interface TypingEngineState {
  seed: string;
  config: TypingModeConfig;
  itemsEnabled: boolean;
  prompts: PromptItem[];
  promptIndex: number;
  currentInput: string;
  steps: number;
  completedPrompts: number;
  correctChars: number;
  totalErrors: number;
  consecutiveErrors: number; // 0..2, 3rd triggers 2s stun + knockback 1 step
  combo: number; // 0..4, 5th resets to 0 and rolls 50% item
  maxCombo: number;
  heldItem: ItemType | null;
  doubleWordPending: number; // 1 means next prompt clears debuff without step, then next prompt steps +1
  stunUntil: number; // epoch ms
  immunityUntil: number; // epoch ms (4s after being hit by an item)
  wrongLangWarnedForPrompt: boolean;
  wrongLangWarningAt: number; // epoch ms for UI flash
  lastErrorAt: number; // epoch ms for red shake UI
  startedAt: number | null;
}

export type TypingEventType =
  | 'noop'
  | 'progress'
  | 'prompt_complete'
  | 'double_word_cleared'
  | 'wrong_lang_warning'
  | 'stumble'
  | 'stun_error'
  | 'stunned_blocked';

export interface TypingStepResult {
  state: TypingEngineState;
  event: TypingEventType;
  gainedItem: ItemType | null;
  stepDelta: number;
}

/**
 * Normalizes Thai & Latin text using Unicode NFC and unifies decomposed sara-am (ํ + า -> ำ).
 */
export function normalizeText(text: string): string {
  return text.normalize('NFC').replace(/\u0E4D\u0E32/g, '\u0E33');
}

export function isWrongLanguage(fragment: string, expectedLang: PromptLanguage): boolean {
  if (!fragment) return false;
  const hasThai = THAI_REGEX.test(fragment);
  const hasLatin = LATIN_REGEX.test(fragment);
  if (expectedLang === 'th') {
    return hasLatin && !hasThai;
  }
  return hasThai && !hasLatin;
}

/**
 * Prefix check that also tolerates typing a Thai tone mark one keystroke before
 * an upper/lower vowel (e.g., typing ก้ before completing กู้), since NFC reorders them.
 */
export function isValidPrefix(normalizedInput: string, normalizedTarget: string, lang: PromptLanguage): boolean {
  if (lang === 'en') {
    return normalizedTarget.toLowerCase().startsWith(normalizedInput.toLowerCase());
  }
  if (normalizedTarget.startsWith(normalizedInput)) {
    return true;
  }
  // Check out-of-order Thai tone mark before vowel
  if (normalizedInput.length >= 2) {
    const lastChar = normalizedInput[normalizedInput.length - 1];
    if (THAI_TONE_MARKS.has(lastChar)) {
      const basePrefix = normalizedInput.slice(0, -1);
      if (normalizedTarget.startsWith(basePrefix)) {
        const expectedNext = normalizedTarget[basePrefix.length];
        const expectedAfter = normalizedTarget[basePrefix.length + 1];
        if (
          expectedNext &&
          THAI_COMBINING_VOWELS.has(expectedNext) &&
          expectedAfter === lastChar
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isExactMatch(normalizedInput: string, normalizedTarget: string, lang: PromptLanguage): boolean {
  if (lang === 'en') {
    return normalizedInput.toLowerCase() === normalizedTarget.toLowerCase();
  }
  return normalizedInput === normalizedTarget;
}

export function createTypingEngineState(
  seed: string,
  config: TypingModeConfig,
  itemsEnabled: boolean = true,
  initialPromptBuffer: number = 120
): TypingEngineState {
  return {
    seed,
    config,
    itemsEnabled,
    prompts: generatePromptSequence(seed, config, initialPromptBuffer),
    promptIndex: 0,
    currentInput: '',
    steps: 0,
    completedPrompts: 0,
    correctChars: 0,
    totalErrors: 0,
    consecutiveErrors: 0,
    combo: 0,
    maxCombo: 0,
    heldItem: null,
    doubleWordPending: 0,
    stunUntil: 0,
    immunityUntil: 0,
    wrongLangWarnedForPrompt: false,
    wrongLangWarningAt: 0,
    lastErrorAt: 0,
    startedAt: null,
  };
}

export function ensurePromptBuffer(state: TypingEngineState): PromptItem[] {
  if (state.promptIndex + 25 < state.prompts.length) {
    return state.prompts;
  }
  return generatePromptSequence(state.seed, state.config, state.prompts.length + 100);
}

export function getCurrentPrompt(state: TypingEngineState): PromptItem {
  return state.prompts[state.promptIndex] ?? state.prompts[0];
}

export function getUpcomingPrompts(state: TypingEngineState, count = 4): PromptItem[] {
  return state.prompts.slice(state.promptIndex + 1, state.promptIndex + 1 + count);
}

export function computeNetWpm(
  state: TypingEngineState,
  now: number = Date.now(),
  raceStartTimeMs?: number | null,
  finishTimeMs?: number | null
): number {
  const start = raceStartTimeMs ?? state.startedAt;
  if (!start || state.correctChars === 0) return 0;
  const effectiveNow = finishTimeMs != null ? Math.min(now, finishTimeMs) : now;
  const elapsedMs = Math.max(effectiveNow - start, 1000);
  const elapsedMin = elapsedMs / 60000;
  const netWords = Math.max(0, (state.correctChars - state.totalErrors) / 5);
  return Math.round(netWords / elapsedMin);
}

export function computeAccuracy(state: TypingEngineState): number {
  const total = state.correctChars + state.totalErrors;
  if (total === 0) return 100;
  return Math.max(0, Math.min(100, Math.round((state.correctChars / total) * 100)));
}

/**
 * Processes an <input> onChange value against the current prompt.
 * Enforces: NFC normalization, Smart Language Guard, Error Meter (3x = 2s Stun + Back 1),
 * Combo (5x -> 50% Item roll), and Double Word debuff.
 */
export function processTypingInput(
  prev: TypingEngineState,
  rawValue: string,
  now: number = Date.now(),
  randomFn: () => number = Math.random,
  stepMultiplier: number = 1
): TypingStepResult {
  if (now < prev.stunUntil) {
    return { state: prev, event: 'stunned_blocked', gainedItem: null, stepDelta: 0 };
  }

  const prompt = getCurrentPrompt(prev);
  const target = normalizeText(prompt.text);
  const normalizedRaw = normalizeText(rawValue);

  // Ignore stray spacebar pressed when input is empty (e.g., right after word completion)
  if (prev.currentInput === '' && normalizedRaw.trim() === '' && normalizedRaw.length > 0) {
    return { state: prev, event: 'noop', gainedItem: null, stepDelta: 0 };
  }

  // Handle Backspace / deletion cleanly without counting an error
  if (normalizedRaw.length < prev.currentInput.length) {
    return {
      state: { ...prev, currentInput: normalizedRaw },
      event: 'progress',
      gainedItem: null,
      stepDelta: 0,
    };
  }

  // Extract newly entered fragment for Smart Language Guard
  const addedFragment =
    normalizedRaw.startsWith(prev.currentInput)
      ? normalizedRaw.slice(prev.currentInput.length)
      : normalizedRaw;

  const startedAt = prev.startedAt ?? now;

  // 1) Smart Language Guard
  if (isWrongLanguage(addedFragment, prompt.lang)) {
    if (!prev.wrongLangWarnedForPrompt) {
      // 1st wrong-language mismatch on this prompt: flash warning, DO NOT count as error!
      return {
        state: {
          ...prev,
          startedAt,
          wrongLangWarnedForPrompt: true,
          wrongLangWarningAt: now,
        },
        event: 'wrong_lang_warning',
        gainedItem: null,
        stepDelta: 0,
      };
    }
    // Subsequent wrong-language mismatch on same prompt counts as normal mistake + still flashes warning
    return registerMistake({ ...prev, startedAt, wrongLangWarningAt: now }, now);
  }

  // 2) Single-key mode evaluation
  if (prompt.kind === 'single_key') {
    const candidate = addedFragment.slice(-1);
    if (!candidate) {
      return { state: { ...prev, startedAt }, event: 'noop', gainedItem: null, stepDelta: 0 };
    }
    if (isExactMatch(candidate, target, prompt.lang)) {
      return registerCompletion({ ...prev, startedAt }, target.length, now, randomFn, stepMultiplier);
    }
    return registerMistake({ ...prev, startedAt }, now);
  }

  // 3) Word mode evaluation (strip accidental trailing space if word already matches)
  const trimmedCandidate =
    normalizedRaw.endsWith(' ') && isExactMatch(normalizedRaw.trimEnd(), target, prompt.lang)
      ? normalizedRaw.trimEnd()
      : normalizedRaw;

  if (isExactMatch(trimmedCandidate, target, prompt.lang)) {
    return registerCompletion({ ...prev, startedAt }, target.length, now, randomFn, stepMultiplier);
  }

  if (isValidPrefix(trimmedCandidate, target, prompt.lang)) {
    return {
      state: {
        ...prev,
        startedAt,
        currentInput: trimmedCandidate,
      },
      event: 'progress',
      gainedItem: null,
      stepDelta: 0,
    };
  }

  // Mistyped character in word mode -> revert input to last valid prefix & trigger Error Meter
  return registerMistake({ ...prev, startedAt }, now);
}

function registerMistake(prev: TypingEngineState, now: number): TypingStepResult {
  const nextConsecutive = prev.consecutiveErrors + 1;
  const nextTotalErrors = prev.totalErrors + 1;

  if (nextConsecutive >= 3) {
    // 3 consecutive mistakes -> Stun 2s + Knockback 1 step (min 0) + reset consecutive error counter
    const nextSteps = Math.max(0, prev.steps - 1);
    return {
      state: {
        ...prev,
        steps: nextSteps,
        totalErrors: nextTotalErrors,
        consecutiveErrors: 0,
        combo: 0,
        stunUntil: Math.max(prev.stunUntil, now + 2000),
        lastErrorAt: now,
      },
      event: 'stun_error',
      gainedItem: null,
      stepDelta: nextSteps - prev.steps,
    };
  }

  return {
    state: {
      ...prev,
      totalErrors: nextTotalErrors,
      consecutiveErrors: nextConsecutive,
      combo: 0,
      lastErrorAt: now,
    },
    event: 'stumble',
    gainedItem: null,
    stepDelta: 0,
  };
}

function registerCompletion(
  prev: TypingEngineState,
  charCount: number,
  _now: number,
  randomFn: () => number,
  stepMultiplier: number = 1
): TypingStepResult {
  const nextPromptIndex = prev.promptIndex + 1;
  let nextCombo = prev.combo + 1;
  const nextMaxCombo = Math.max(prev.maxCombo, nextCombo);
  let gainedItem: ItemType | null = null;
  let nextHeldItem = prev.heldItem;

  // Every 5 consecutive correct prompts -> reset combo to 0 -> 50% chance to grant 1 random item (max 1 held)
  if (nextCombo >= 5) {
    nextCombo = 0;
    if (prev.itemsEnabled && !nextHeldItem && randomFn() < 0.5) {
      const idx = Math.floor(randomFn() * ITEMS_LIST.length);
      gainedItem = ITEMS_LIST[Math.min(idx, ITEMS_LIST.length - 1)];
      nextHeldItem = gainedItem;
    }
  }

  let nextSteps = prev.steps;
  let nextDoubleWord = prev.doubleWordPending;
  let event: TypingEventType = 'prompt_complete';
  let stepDelta = Math.max(1, stepMultiplier);

  if (prev.doubleWordPending > 0) {
    // 1st prompt clears debuff without advancing step; 2nd prompt advances normally
    nextDoubleWord = prev.doubleWordPending - 1;
    stepDelta = 0;
    event = 'double_word_cleared';
  } else {
    nextSteps = prev.steps + stepDelta;
  }

  const nextStateBase: TypingEngineState = {
    ...prev,
    promptIndex: nextPromptIndex,
    currentInput: '',
    steps: nextSteps,
    completedPrompts: prev.completedPrompts + 1,
    correctChars: prev.correctChars + charCount,
    consecutiveErrors: 0,
    combo: nextCombo,
    maxCombo: nextMaxCombo,
    heldItem: nextHeldItem,
    doubleWordPending: nextDoubleWord,
    wrongLangWarnedForPrompt: false,
  };

  return {
    state: {
      ...nextStateBase,
      prompts: ensurePromptBuffer(nextStateBase),
    },
    event,
    gainedItem,
    stepDelta,
  };
}

/**
 * Applies an incoming attack item (respects 4s Immunity after hit).
 */
export function applyIncomingItem(
  prev: TypingEngineState,
  item: ItemType,
  now: number = Date.now()
): { state: TypingEngineState; applied: boolean } {
  if (now < prev.immunityUntil) {
    return { state: prev, applied: false };
  }

  const immunityUntil = now + 4000;

  if (item === 'double_word') {
    return {
      state: {
        ...prev,
        doubleWordPending: 1,
        immunityUntil,
      },
      applied: true,
    };
  }

  if (item === 'knockback') {
    return {
      state: {
        ...prev,
        steps: Math.max(0, prev.steps - 1),
        immunityUntil,
      },
      applied: true,
    };
  }

  // stun_3s
  return {
    state: {
      ...prev,
      stunUntil: Math.max(prev.stunUntil, now + 3000),
      immunityUntil,
    },
    applied: true,
  };
}
