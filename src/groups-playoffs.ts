/**
 * Groups + Playoffs Tournament Engine
 */

import type { GroupLetter, GroupsState, Match, Round } from './types.ts';

function buildGroupMatches(
  groupPlayers: string[],
  groupLetter: GroupLetter,
  roundIndex: number,
  targetPoints: number,
  matches: Record<string, Match>
  // domain-ok: Open dynamic text or non-domain string payload
): string[] {
  // domain-ok: Open dynamic text or non-domain string payload
  const matchIds: string[] = [];
  for (let i = 0; i < groupPlayers.length; i++) {
    for (let j = i + 1; j < groupPlayers.length; j++) {
      const mId = `grp_${groupLetter}_${i}_${j}`;
      matches[mId] = {
        id: mId,
        group: groupLetter,
        roundIndex,
        matchIndex: matchIds.length,
        player1Id: groupPlayers[i] ?? null,
        player2Id: groupPlayers[j] ?? null,
        score1: 0,
        score2: 0,
        targetPoints,
        status: 'pending',
        winnerId: null,
        loserId: null,
        history: []
      };
      matchIds.push(mId);
    }
  }
  return matchIds;
}

/**
 * Builds Group A and Group B round-robin matches.
 */
export function buildGroupsPlayoffsRounds(
  playerIds: string[],
  targetPoints: number
): { matches: Record<string, Match>; rounds: Round[]; groups: GroupsState } {
  // domain-ok: Open dynamic text or non-domain string payload
  const groupA: string[] = [];
  // domain-ok: Open dynamic text or non-domain string payload
  const groupB: string[] = [];

  playerIds.forEach((pId, idx) => {
    if (idx % 2 === 0) groupA.push(pId);
    else groupB.push(pId);
  });

  const matches: Record<string, Match> = {};
  const groupAMatches = buildGroupMatches(groupA, 'A', 0, targetPoints, matches);
  const groupBMatches = buildGroupMatches(groupB, 'B', 1, targetPoints, matches);

  const rounds: Round[] = [
    { roundIndex: 0, name: 'Fase de Grupos: Grupo A', matchIds: groupAMatches },
    { roundIndex: 1, name: 'Fase de Grupos: Grupo B', matchIds: groupBMatches }
  ];

  const groups: GroupsState = {
    groupA,
    groupB,
    playoffsGenerated: false
  };

  // Edge case: 2 players total -> 0 group matches, go straight to Grand Final
  if (groupAMatches.length === 0 && groupBMatches.length === 0 && playerIds.length >= 2) {
    const finalId = 'playoff_final';
    matches[finalId] = {
      id: finalId,
      isPlayoff: true,
      roundIndex: 2,
      matchIndex: 0,
      name: '🏆 Gran Final',
      player1Id: groupA[0] ?? null,
      player2Id: groupB[0] ?? null,
      score1: 0,
      score2: 0,
      targetPoints,
      status: 'pending',
      winnerId: null,
      loserId: null,
      history: []
    };
    rounds.push({ roundIndex: 2, name: '🏆 Gran Final', matchIds: [finalId] });
    groups.playoffsGenerated = true;
  }

  return { matches, rounds, groups };
}

function calcGroupStandings(
  matches: Record<string, Match>,
  playerList: string[],
  groupLetter: GroupLetter
): { id: string; pts: number; diff: number; wins: number }[] {
  const stats: Record<string, { id: string; pts: number; diff: number; wins: number }> = {};
  for (const pId of playerList) {
    stats[pId] = { id: pId, pts: 0, diff: 0, wins: 0 };
  }

  for (const m of Object.values(matches)) {
    if (m.group !== groupLetter || m.status !== 'completed') continue;
    if (m.player1Id && stats[m.player1Id]) {
      stats[m.player1Id]!.diff += m.score1 - m.score2;
      if (m.winnerId === m.player1Id) {
        stats[m.player1Id]!.pts += 3;
        stats[m.player1Id]!.wins += 1;
      }
    }
    if (m.player2Id && stats[m.player2Id]) {
      stats[m.player2Id]!.diff += m.score2 - m.score1;
      if (m.winnerId === m.player2Id) {
        stats[m.player2Id]!.pts += 3;
        stats[m.player2Id]!.wins += 1;
      }
    }
  }

  return Object.values(stats).sort((a, b) => (b.pts !== a.pts ? b.pts - a.pts : b.diff - a.diff));
}

/**
 * Checks and advances Groups + Playoffs progression.
 */
export function checkGroupsPlayoffsProgression(
  matches: Record<string, Match>,
  rounds: Round[],
  groups: GroupsState,
  targetPoints: number,
  completedMatch?: Match
): { tournamentCompleted: boolean; tournamentWinnerId: string | null } {
  if (groups.playoffsGenerated) {
    if (!completedMatch) {
      return { tournamentCompleted: false, tournamentWinnerId: null };
    }
    if (completedMatch.id === 'playoff_semi_1' && matches['playoff_final']) {
      matches['playoff_final'].player1Id = completedMatch.winnerId;
    } else if (completedMatch.id === 'playoff_semi_2' && matches['playoff_final']) {
      matches['playoff_final'].player2Id = completedMatch.winnerId;
    } else if (completedMatch.id === 'playoff_final') {
      return { tournamentCompleted: true, tournamentWinnerId: completedMatch.winnerId };
    }
    return { tournamentCompleted: false, tournamentWinnerId: null };
  }

  const allGroupMatches = Object.values(matches).filter((m) => m.group === 'A' || m.group === 'B');
  if (allGroupMatches.length === 0 || !allGroupMatches.every((m) => m.status === 'completed')) {
    return { tournamentCompleted: false, tournamentWinnerId: null };
  }

  const sortedA = calcGroupStandings(matches, groups.groupA, 'A');
  const sortedB = calcGroupStandings(matches, groups.groupB, 'B');

  const a1 = sortedA[0]?.id ?? null;
  const a2 = sortedA[1]?.id ?? null;
  const b1 = sortedB[0]?.id ?? null;
  const b2 = sortedB[1]?.id ?? null;

  const semi1Id = 'playoff_semi_1';
  const semi2Id = 'playoff_semi_2';
  const grandFinalId = 'playoff_final';

  matches[grandFinalId] = {
    id: grandFinalId,
    isPlayoff: true,
    roundIndex: 3,
    matchIndex: 0,
    name: '🏆 Gran Final (Ganador Semi 1 vs Ganador Semi 2)',
    player1Id: null,
    player2Id: null,
    score1: 0,
    score2: 0,
    targetPoints,
    status: 'pending',
    winnerId: null,
    loserId: null,
    history: [],
    nextMatchId: null
  };

  matches[semi1Id] = {
    id: semi1Id,
    isPlayoff: true,
    roundIndex: 2,
    matchIndex: 0,
    name: 'Semifinal 1 (1º Grupo A vs 2º Grupo B)',
    player1Id: a1,
    player2Id: b2,
    score1: 0,
    score2: 0,
    targetPoints,
    status: 'pending',
    winnerId: null,
    loserId: null,
    isBye: false,
    history: [],
    nextMatchId: grandFinalId,
    nextMatchSlot: 1
  };

  matches[semi2Id] = {
    id: semi2Id,
    isPlayoff: true,
    roundIndex: 2,
    matchIndex: 1,
    name: 'Semifinal 2 (1º Grupo B vs 2º Grupo A)',
    player1Id: b1,
    player2Id: a2,
    score1: 0,
    score2: 0,
    targetPoints,
    status: 'pending',
    winnerId: null,
    loserId: null,
    isBye: false,
    history: [],
    nextMatchId: grandFinalId,
    nextMatchSlot: 2
  };

  // Auto-BYE if any semifinal has only 1 player (e.g., 3-player tournament)
  if (a1 && !b2) {
    matches[semi1Id].isBye = true;
    matches[semi1Id].status = 'completed';
    matches[semi1Id].winnerId = a1;
    matches[semi1Id].score1 = targetPoints;
    matches[grandFinalId].player1Id = a1;
  }
  if (b1 && !a2) {
    matches[semi2Id].isBye = true;
    matches[semi2Id].status = 'completed';
    matches[semi2Id].winnerId = b1;
    matches[semi2Id].score1 = targetPoints;
    matches[grandFinalId].player2Id = b1;
  }

  rounds.push({
    roundIndex: 2,
    name: '⚔️ Semifinales de Playoffs',
    matchIds: [semi1Id, semi2Id]
  });
  rounds.push({
    roundIndex: 3,
    name: '🏆 Gran Final',
    matchIds: [grandFinalId]
  });
  groups.playoffsGenerated = true;

  return { tournamentCompleted: false, tournamentWinnerId: null };
}
