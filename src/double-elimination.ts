/**
 * Double Elimination Tournament Engine (Winners Bracket, Losers Bracket, Grand Final)
 */

import { getBracketSeeds } from './bracket.ts';
import type { Match, Round } from './types.ts';

function markSlotDead(matches: Record<string, Match>, matchId: string, slot: 1 | 2): void {
  const target = matches[matchId];
  if (!target || target.status === 'completed') return;

  if (slot === 1) {
    target.slot1Dead = true;
  } else {
    target.slot2Dead = true;
  }

  resolveMatchByes(matches, target);
}

function assignMatchSlot(
  matches: Record<string, Match>,
  matchId: string,
  slot: 1 | 2,
  playerId: string | null
): void {
  const target = matches[matchId];
  if (!target) return;

  if (playerId === null) {
    markSlotDead(matches, matchId, slot);
    return;
  }

  if (slot === 1) {
    target.player1Id = playerId;
  } else {
    target.player2Id = playerId;
  }

  resolveMatchByes(matches, target);
}

function resolveMatchByes(matches: Record<string, Match>, match: Match): void {
  if (match.status === 'completed') return;

  const hasP1 = Boolean(match.player1Id);
  const hasP2 = Boolean(match.player2Id);
  const d1 = Boolean(match.slot1Dead);
  const d2 = Boolean(match.slot2Dead);

  if (d1 && d2) {
    match.isBye = true;
    match.status = 'completed';
    match.winnerId = null;
    match.loserId = null;
    if (match.nextMatchId && match.nextMatchSlot) {
      markSlotDead(matches, match.nextMatchId, match.nextMatchSlot);
    }
    if (match.loserNextMatchId && match.loserNextMatchSlot) {
      markSlotDead(matches, match.loserNextMatchId, match.loserNextMatchSlot);
    }
    return;
  }

  if ((hasP1 && d2) || (d1 && hasP2)) {
    const p1Wins = Boolean(hasP1 && d2);
    match.isBye = true;
    match.status = 'completed';
    match.winnerId = p1Wins ? match.player1Id : match.player2Id;
    match.loserId = null;
    match.score1 = p1Wins ? match.targetPoints : 0;
    match.score2 = p1Wins ? 0 : match.targetPoints;
    if (match.nextMatchId && match.nextMatchSlot) {
      assignMatchSlot(matches, match.nextMatchId, match.nextMatchSlot, match.winnerId);
    }
    if (match.loserNextMatchId && match.loserNextMatchSlot) {
      markSlotDead(matches, match.loserNextMatchId, match.loserNextMatchSlot);
    }
  }
}

function getWinnersRoundName(r: number, totalWbRounds: number): string {
  if (r === totalWbRounds - 1) return 'WB Final (Ganadores)';
  if (r === totalWbRounds - 2) return 'WB Semifinales';
  if (r === totalWbRounds - 3) return 'WB Cuartos de Final';
  return `WB Ronda ${r + 1}`;
}

function getLosersRoundName(lr: number, totalLbRounds: number): string {
  if (lr === totalLbRounds - 1) return 'LB Final (Perdedores)';
  if (lr === totalLbRounds - 2) return 'LB Semifinal';
  return `LB Ronda ${lr + 1}`;
}

/**
 * Builds a complete Double Elimination bracket (Winners, Losers, Grand Final) for any N >= 2.
 */
export function buildDoubleEliminationRounds(
  playerIds: string[],
  targetPoints: number
): { matches: Record<string, Match>; rounds: Round[] } {
  const numPlayers = playerIds.length;
  let size = 4;
  while (size < numPlayers) {
    size *= 2;
  }

  const totalWbRounds = Math.log2(size);
  const totalLbRounds = 2 * (totalWbRounds - 1);
  const matches: Record<string, Match> = {};
  const rounds: Round[] = [];
  let roundCounter = 0;

  // 1. Winners Bracket
  for (let r = 0; r < totalWbRounds; r++) {
    const numMatches = size / 2 ** (r + 1);
    // domain-ok: Open dynamic text or non-domain string payload
    const matchIds: string[] = [];

    for (let m = 0; m < numMatches; m++) {
      const matchId = `wb_${r}_${m}`;
      const isWbFinal = r === totalWbRounds - 1;
      const nextMatchId = isWbFinal ? 'grand_final' : `wb_${r + 1}_${Math.floor(m / 2)}`;
      const nextMatchSlot: 1 | 2 = isWbFinal ? 1 : m % 2 === 0 ? 1 : 2;

      let loserNextMatchId: string;
      let loserNextMatchSlot: 1 | 2;
      if (r === 0) {
        loserNextMatchId = `lb_0_${Math.floor(m / 2)}`;
        loserNextMatchSlot = m % 2 === 0 ? 1 : 2;
      } else {
        const targetLbRound = 2 * r - 1;
        const lbMatchCount = size / 2 ** (Math.floor(targetLbRound / 2) + 2);
        const crossIdx = lbMatchCount - 1 - m;
        loserNextMatchId = `lb_${targetLbRound}_${crossIdx}`;
        loserNextMatchSlot = 2;
      }

      matches[matchId] = {
        id: matchId,
        bracket: 'winners',
        roundIndex: roundCounter,
        matchIndex: m,
        name: isWbFinal
          ? 'WB Final (Final de Ganadores)'
          : `${getWinnersRoundName(r, totalWbRounds)} - Match ${m + 1}`,
        player1Id: null,
        player2Id: null,
        score1: 0,
        score2: 0,
        targetPoints,
        status: 'pending',
        winnerId: null,
        loserId: null,
        isBye: false,
        history: [],
        nextMatchId,
        nextMatchSlot,
        loserNextMatchId,
        loserNextMatchSlot
      };
      matchIds.push(matchId);
    }

    rounds.push({
      roundIndex: roundCounter++,
      name: getWinnersRoundName(r, totalWbRounds),
      matchIds
    });
  }

  // 2. Losers Bracket
  for (let lr = 0; lr < totalLbRounds; lr++) {
    const numMatches = size / 2 ** (Math.floor(lr / 2) + 2);
    // domain-ok: Open dynamic text or non-domain string payload
    const matchIds: string[] = [];

    for (let m = 0; m < numMatches; m++) {
      const matchId = `lb_${lr}_${m}`;
      const isLbFinal = lr === totalLbRounds - 1;
      let nextMatchId: string;
      let nextMatchSlot: 1 | 2;

      if (isLbFinal) {
        nextMatchId = 'grand_final';
        nextMatchSlot = 2;
      } else if (lr % 2 === 0) {
        nextMatchId = `lb_${lr + 1}_${m}`;
        nextMatchSlot = 1;
      } else {
        nextMatchId = `lb_${lr + 1}_${Math.floor(m / 2)}`;
        nextMatchSlot = m % 2 === 0 ? 1 : 2;
      }

      matches[matchId] = {
        id: matchId,
        bracket: 'losers',
        roundIndex: roundCounter,
        matchIndex: m,
        name: isLbFinal
          ? 'LB Final (Final de Perdedores)'
          : `${getLosersRoundName(lr, totalLbRounds)} - Match ${m + 1}`,
        player1Id: null,
        player2Id: null,
        score1: 0,
        score2: 0,
        targetPoints,
        status: 'pending',
        winnerId: null,
        loserId: null,
        isBye: false,
        history: [],
        nextMatchId,
        nextMatchSlot
      };
      matchIds.push(matchId);
    }

    rounds.push({
      roundIndex: roundCounter++,
      name: getLosersRoundName(lr, totalLbRounds),
      matchIds
    });
  }

  // 3. Grand Final
  const grandFinalId = 'grand_final';
  matches[grandFinalId] = {
    id: grandFinalId,
    bracket: 'grand_final',
    roundIndex: roundCounter,
    matchIndex: 0,
    name: '🏆 Gran Final (Campeón WB vs Campeón LB)',
    player1Id: null,
    player2Id: null,
    score1: 0,
    score2: 0,
    targetPoints,
    status: 'pending',
    winnerId: null,
    loserId: null,
    isBye: false,
    history: [],
    nextMatchId: null
  };
  rounds.push({
    roundIndex: roundCounter,
    name: '🏆 Gran Final',
    matchIds: [grandFinalId]
  });

  // 4. Seed WB Round 0 and propagate opening BYEs across both WB and LB
  const seedOrder = getBracketSeeds(size);
  const wbR0Ids = rounds[0]?.matchIds ?? [];
  for (let m = 0; m < wbR0Ids.length; m++) {
    const match = matches[wbR0Ids[m]!]!;
    const s1 = seedOrder[m * 2]!;
    const s2 = seedOrder[m * 2 + 1]!;
    const p1 = s1 <= numPlayers ? (playerIds[s1 - 1] ?? null) : null;
    const p2 = s2 <= numPlayers ? (playerIds[s2 - 1] ?? null) : null;

    match.player1Id = p1;
    match.player2Id = p2;
    if (!p1) match.slot1Dead = true;
    if (!p2) match.slot2Dead = true;

    resolveMatchByes(matches, match);
  }

  return { matches, rounds };
}

/**
 * Propagates winner and loser of a completed Double Elimination match.
 */
export function advanceDoubleElimination(
  matches: Record<string, Match>,
  match: Match
): { tournamentCompleted: boolean; tournamentWinnerId: string | null } {
  if (match.id === 'grand_final') {
    return {
      tournamentCompleted: true,
      tournamentWinnerId: match.winnerId
    };
  }

  if (match.nextMatchId && match.nextMatchSlot) {
    assignMatchSlot(matches, match.nextMatchId, match.nextMatchSlot, match.winnerId);
  }

  if (match.loserNextMatchId && match.loserNextMatchSlot) {
    assignMatchSlot(matches, match.loserNextMatchId, match.loserNextMatchSlot, match.loserId);
  }

  return { tournamentCompleted: false, tournamentWinnerId: null };
}
