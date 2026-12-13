/**
 * King of the Hill (Rey de la Pista) Tournament Engine
 */

import type { KothState, Match, Round } from './types.ts';

/**
 * Initializes King of the Hill state and opening match.
 */
export function buildKothRounds(
  playerIds: string[],
  targetPoints: number,
  targetStreak = 3
): { matches: Record<string, Match>; rounds: Round[]; koth: KothState } {
  const players = [...playerIds];
  const kingId = players[0] ?? null;
  const queue = players.slice(1);
  const firstChallenger = queue.shift() ?? null;

  const koth: KothState = {
    kingId,
    queue,
    currentStreak: 0,
    targetStreak,
    matchesCount: 0
  };

  const matchId = 'koth_0';
  const matches: Record<string, Match> = {
    [matchId]: {
      id: matchId,
      roundIndex: 0,
      matchIndex: 0,
      player1Id: kingId,
      player2Id: firstChallenger,
      score1: 0,
      score2: 0,
      targetPoints,
      status: 'pending',
      winnerId: null,
      loserId: null,
      history: []
    }
  };

  const rounds: Round[] = [{ roundIndex: 0, name: '👑 Pista del Coliseo', matchIds: [matchId] }];
  return { matches, rounds, koth };
}

/**
 * Advances King of the Hill state after a match completes.
 */
export function advanceKoth(
  matches: Record<string, Match>,
  rounds: Round[],
  koth: KothState,
  completedMatch: Match
): { tournamentCompleted: boolean; tournamentWinnerId: string | null; nextMatchId: string | null } {
  const wId = completedMatch.winnerId;
  const lId = completedMatch.loserId;

  if (wId === koth.kingId) {
    koth.currentStreak += 1;
  } else {
    koth.kingId = wId;
    koth.currentStreak = 1;
  }

  if (koth.currentStreak >= koth.targetStreak) {
    return {
      tournamentCompleted: true,
      tournamentWinnerId: koth.kingId,
      nextMatchId: null
    };
  }

  if (lId) {
    koth.queue.push(lId);
  }
  const nextChallenger = koth.queue.shift() ?? null;
  koth.matchesCount += 1;
  const nextMatchId = `koth_${koth.matchesCount}`;

  matches[nextMatchId] = {
    id: nextMatchId,
    roundIndex: 0,
    matchIndex: koth.matchesCount,
    player1Id: koth.kingId,
    player2Id: nextChallenger,
    score1: 0,
    score2: 0,
    targetPoints: completedMatch.targetPoints,
    status: 'pending',
    winnerId: null,
    loserId: null,
    history: []
  };
  rounds[0]?.matchIds.push(nextMatchId);

  return {
    tournamentCompleted: false,
    tournamentWinnerId: null,
    nextMatchId
  };
}
