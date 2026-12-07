import type { RankingEntry, RoomPlayer, WinCondition } from '../types/game';

/**
 * Computes authoritative race rankings:
 * - Time Attack: steps DESC > netWpm DESC > totalErrors ASC
 * - Finish Line: finishTimeMs ASC for finishers, then non-finishers by steps DESC > netWpm DESC > totalErrors ASC
 */
export function computeRankings(
  players: RoomPlayer[],
  raceStartAt: number | null,
  winCondition: WinCondition,
  now: number = Date.now()
): RankingEntry[] {
  const start = raceStartAt ?? now;

  const sorted = [...players].sort((a, b) => {
    if (winCondition === 'distance') {
      if (a.finishedAt !== null && b.finishedAt !== null) {
        const diff = a.finishedAt - b.finishedAt;
        if (diff !== 0) return diff;
      } else if (a.finishedAt !== null) {
        return -1;
      } else if (b.finishedAt !== null) {
        return 1;
      }
    }

    if (b.steps !== a.steps) return b.steps - a.steps;
    if (b.wpm !== a.wpm) return b.wpm - a.wpm;
    if (a.totalErrors !== b.totalErrors) return a.totalErrors - b.totalErrors;
    return a.joinedAt - b.joinedAt;
  });

  return sorted.map((p, idx) => {
    const endTs = p.finishedAt ?? now;
    const elapsedSec = Math.max(0.1, Math.round(((endTs - start) / 1000) * 10) / 10);
    return {
      rank: idx + 1,
      playerId: p.playerId,
      name: p.name,
      characterId: p.characterId,
      steps: p.steps,
      wpm: p.wpm,
      accuracy: p.accuracy,
      totalErrors: p.totalErrors,
      finishedAt: p.finishedAt,
      elapsedSec,
    };
  });
}

/**
 * Auto-target algorithm from GLOBAL SPEC:
 * Random player ranked higher than caster; if caster is #1, random player behind caster.
 */
export function pickAutoTarget(
  players: RoomPlayer[],
  casterId: string,
  winCondition: WinCondition
): RoomPlayer | null {
  // Prefer active connected unfinished racers
  const active = players.filter((p) => p.connected && p.finishedAt === null);
  const pool = active.length >= 2 ? active : players.filter((p) => p.connected);
  const ordered = computeRankings(pool, null, winCondition);
  const myIndex = ordered.findIndex((r) => r.playerId === casterId);
  if (myIndex === -1) return null;

  const higherIds = ordered.slice(0, myIndex).map((r) => r.playerId);
  const lowerIds = ordered.slice(myIndex + 1).map((r) => r.playerId);
  const candidates = higherIds.length > 0 ? higherIds : lowerIds;
  if (candidates.length === 0) return null;

  const chosenId = candidates[Math.floor(Math.random() * candidates.length)];
  return players.find((p) => p.playerId === chosenId) ?? null;
}
