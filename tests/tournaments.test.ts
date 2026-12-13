import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { describe, expect, it } from 'vite-plus/test';

import {
  advanceBracketWinner,
  advanceDoubleElimination,
  advanceKoth,
  buildBracketRounds,
  buildDoubleEliminationRounds,
  buildGroupsPlayoffsRounds,
  buildKothRounds,
  buildRoundRobinRounds,
  buildSwissOpeningRound,
  calculateLeagueStandings,
  calculateSwissStandings,
  checkGroupsPlayoffsProgression,
  checkRoundRobinProgression,
  generateNextSwissRound,
  type Match,
  type Tournament
} from '../src/index.ts';

function makePlayers(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `blader_${i + 1}`);
}

function completePlayableMatch(match: Match, winnerSlot: 1 | 2 = 1): void {
  match.status = 'completed';
  if (winnerSlot === 1) {
    match.score1 = match.targetPoints;
    match.score2 = 1;
    match.winnerId = match.player1Id;
    match.loserId = match.player2Id;
  } else {
    match.score1 = 1;
    match.score2 = match.targetPoints;
    match.winnerId = match.player2Id;
    match.loserId = match.player1Id;
  }
}

describe('All Tournament Formats End-to-End Verification', () => {
  describe('Double Elimination (Winners, Losers & Grand Final)', () => {
    it.each([2, 3, 4, 5, 6, 7, 8, 10, 12])(
      'completes full double elimination with WB vs LB Grand Final for %i players',
      (count) => {
        const players = makePlayers(count);
        const { matches, rounds } = buildDoubleEliminationRounds(players, 4);

        let guard = 0;
        let completed = false;
        let championId: string | null = null;

        while (!completed && guard < 200) {
          guard += 1;
          const nextPlayable = Object.values(matches).find(
            (m) => m.status === 'pending' && m.player1Id && m.player2Id
          );
          if (!nextPlayable) break;

          // Alternate winner slots so both WB and LB paths are exercised
          const winnerSlot: 1 | 2 = guard % 2 === 0 ? 2 : 1;
          completePlayableMatch(nextPlayable, winnerSlot);
          const res = advanceDoubleElimination(matches, nextPlayable);
          completed = res.tournamentCompleted;
          championId = res.tournamentWinnerId;
        }

        const grandFinal = matches['grand_final']!;
        expect(completed).toBe(true);
        expect(grandFinal.status).toBe('completed');
        expect(grandFinal.player1Id).toBeTruthy();
        expect(grandFinal.player2Id).toBeTruthy();
        expect(grandFinal.player1Id).not.toBe(grandFinal.player2Id);
        expect(championId).toBe(grandFinal.winnerId);
        expect(rounds.length).toBeGreaterThanOrEqual(5);

        const stuckPending = Object.values(matches).filter((m) => m.status === 'pending');
        expect(stuckPending).toHaveLength(0);
      }
    );

    it('allows a Winners Bracket loser to win Losers Bracket and win Grand Final', () => {
      const players = makePlayers(4);
      const { matches } = buildDoubleEliminationRounds(players, 4);

      // WB R0: p1 beats p4, p2 beats p3
      const wb00 = matches['wb_0_0']!;
      const wb01 = matches['wb_0_1']!;
      completePlayableMatch(wb00, 1);
      advanceDoubleElimination(matches, wb00);
      completePlayableMatch(wb01, 1);
      advanceDoubleElimination(matches, wb01);

      const dropped1 = wb00.loserId!;
      const dropped2 = wb01.loserId!;

      // LB R0: dropped1 beats dropped2
      const lb00 = matches['lb_0_0']!;
      expect([lb00.player1Id, lb00.player2Id].sort()).toEqual([dropped1, dropped2].sort());
      completePlayableMatch(lb00, 1);
      advanceDoubleElimination(matches, lb00);
      const lbSurvivor = lb00.winnerId!;

      // WB Final: wb00.winnerId beats wb01.winnerId
      const wbFinal = matches['wb_1_0']!;
      completePlayableMatch(wbFinal, 1);
      advanceDoubleElimination(matches, wbFinal);
      const wbChamp = wbFinal.winnerId!;
      const wbRunnerUp = wbFinal.loserId!;

      // LB Final: lbSurvivor beats wbRunnerUp
      const lbFinal = matches['lb_1_0']!;
      expect(lbFinal.player1Id).toBe(lbSurvivor);
      expect(lbFinal.player2Id).toBe(wbRunnerUp);
      completePlayableMatch(lbFinal, 1);
      advanceDoubleElimination(matches, lbFinal);

      // Grand Final: WB Champ vs LB Champ, LB Champ wins!
      const grandFinal = matches['grand_final']!;
      expect(grandFinal.player1Id).toBe(wbChamp);
      expect(grandFinal.player2Id).toBe(lbSurvivor);
      completePlayableMatch(grandFinal, 2);
      const res = advanceDoubleElimination(matches, grandFinal);

      expect(res.tournamentCompleted).toBe(true);
      expect(res.tournamentWinnerId).toBe(lbSurvivor);
    });
  });

  describe('Single Elimination Brackets', () => {
    it.each([2, 3, 4, 5, 7, 8, 11])(
      'completes single elimination bracket cleanly for %i players',
      (count) => {
        const players = makePlayers(count);
        const { matches } = buildBracketRounds(players, 4);

        let guard = 0;
        let completed = false;
        let championId: string | null = null;

        while (!completed && guard < 100) {
          guard += 1;
          const nextPlayable = Object.values(matches).find(
            (m) => m.status === 'pending' && m.player1Id && m.player2Id
          );
          if (!nextPlayable) break;
          completePlayableMatch(nextPlayable, 1);
          const res = advanceBracketWinner(matches, nextPlayable);
          completed = res.tournamentCompleted;
          championId = res.tournamentWinnerId;
        }

        expect(completed).toBe(true);
        expect(championId).toBeTruthy();
        expect(Object.values(matches).filter((m) => m.status === 'pending')).toHaveLength(0);
      }
    );
  });

  describe('Round Robin (League)', () => {
    it.each([3, 4, 5, 6])(
      'generates all unique pairings and completes league for %i players',
      (count) => {
        const players = makePlayers(count);
        const { matches } = buildRoundRobinRounds(players, 4);
        const expectedMatches = (count * (count - 1)) / 2;
        expect(Object.keys(matches)).toHaveLength(expectedMatches);

        for (const match of Object.values(matches)) {
          completePlayableMatch(match, 1);
        }

        const prog = checkRoundRobinProgression(players, matches);
        const standings = calculateLeagueStandings(players, matches);
        expect(prog.completed).toBe(true);
        expect(standings).toHaveLength(count);
        expect(prog.winnerId).toBe(standings[0]!.id);
      }
    );
  });

  describe('Swiss System', () => {
    it.each([3, 4, 5, 6, 8])(
      'progresses all Swiss rounds and determines champion for %i players',
      (count) => {
        const players = makePlayers(count);
        const { matches, rounds, swiss } = buildSwissOpeningRound(players, 4);

        for (let r = 0; r < swiss.totalRounds; r++) {
          const currentRound = rounds[swiss.currentRound]!;
          for (const mId of currentRound.matchIds) {
            const m = matches[mId]!;
            if (m.status === 'pending') {
              completePlayableMatch(m, 1);
            }
          }
          if (r < swiss.totalRounds - 1) {
            const next = generateNextSwissRound(players, matches, 4, swiss);
            expect(next).toBeTruthy();
            if (next) {
              Object.assign(matches, next.newMatches);
              rounds.push(next.newRound);
              swiss.currentRound += 1;
            }
          }
        }

        const standings = calculateSwissStandings(players, matches);
        expect(rounds).toHaveLength(swiss.totalRounds);
        expect(standings).toHaveLength(count);
        expect(standings[0]!.pj).toBe(swiss.totalRounds);
      }
    );
  });

  describe('Groups + Playoffs', () => {
    it.each([2, 3, 4, 6, 8])(
      'completes group phase and playoffs cleanly for %i players',
      (count) => {
        const players = makePlayers(count);
        const { matches, rounds, groups } = buildGroupsPlayoffsRounds(players, 4);

        let guard = 0;
        let completed = false;
        let championId: string | null = null;

        while (!completed && guard < 100) {
          guard += 1;
          const nextPlayable = Object.values(matches).find(
            (m) => m.status === 'pending' && m.player1Id && m.player2Id
          );
          if (!nextPlayable) break;

          completePlayableMatch(nextPlayable, 1);
          const res = checkGroupsPlayoffsProgression(matches, rounds, groups, 4, nextPlayable);
          completed = res.tournamentCompleted;
          championId = res.tournamentWinnerId;
        }

        expect(completed).toBe(true);
        expect(championId).toBeTruthy();
        expect(groups.playoffsGenerated).toBe(true);
        expect(matches['playoff_final']?.status).toBe('completed');
      }
    );
  });

  describe('King of the Hill (Coliseo)', () => {
    it('rotates challengers without self-matches when king is dethroned', () => {
      const players = makePlayers(4);
      const { matches, rounds, koth } = buildKothRounds(players, 4, 3);

      // Opening match: blader_1 vs blader_2; blader_2 dethrones blader_1
      const m0 = matches['koth_0']!;
      expect(m0.player1Id).toBe('blader_1');
      expect(m0.player2Id).toBe('blader_2');
      completePlayableMatch(m0, 2);
      const r1 = advanceKoth(matches, rounds, koth, m0);

      expect(r1.tournamentCompleted).toBe(false);
      const m1 = matches[r1.nextMatchId!]!;
      expect(m1.player1Id).toBe('blader_2');
      expect(m1.player2Id).toBe('blader_3');
      expect(m1.player1Id).not.toBe(m1.player2Id);

      // blader_2 wins twice more to reach streak 3
      completePlayableMatch(m1, 1);
      const r2 = advanceKoth(matches, rounds, koth, m1);
      expect(r2.tournamentCompleted).toBe(false);

      const m2 = matches[r2.nextMatchId!]!;
      expect(m2.player1Id).toBe('blader_2');
      expect(m2.player2Id).toBe('blader_4');
      completePlayableMatch(m2, 1);
      const r3 = advanceKoth(matches, rounds, koth, m2);

      expect(r3.tournamentCompleted).toBe(true);
      expect(r3.tournamentWinnerId).toBe('blader_2');
    });
  });

  describe('index.html Standalone TournamentEngine Integration', () => {
    function loadIndexHtmlEngine() {
      const htmlPath = path.resolve(import.meta.dirname, '..', 'index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      const match =
        /const DefaultRules =[\s\S]*?const TournamentEngine = \{[\s\S]*?\n      \};/.exec(html);
      if (!match) {
        throw new Error('Could not locate TournamentEngine in index.html');
      }

      const appState = {
        activeTournamentId: null as string | null,
        activeMatchId: null as string | null,
        activeArenaMatchIds: [] as string[],
        players: {} as Record<string, unknown>,
        tournaments: {} as Record<string, Tournament>
      };

      const sandbox: Record<string, unknown> = {
        AppState: appState,
        generateId: () => `id_${Math.random().toString(36).slice(2, 9)}`,
        generateDefaultTournamentName: (fmt: string) => `Torneo ${fmt}`,
        shuffleArray: <T>(arr: T[]) => [...arr],
        saveState: () => {},
        alert: () => {}
      };

      vm.createContext(sandbox);
      vm.runInContext(`${match[0]}\nthis.__TournamentEngine = TournamentEngine;`, sandbox);
      return sandbox['__TournamentEngine'] as {
        create: (
          name: string,
          format: string,
          preset: string,
          custom: unknown,
          playerIds: string[]
        ) => Tournament;
        advanceBracketWinner: (t: Tournament, m: Match) => void;
        advanceDoubleElimination: (t: Tournament, m: Match) => void;
        checkSwissRoundProgression: (t: Tournament) => void;
        checkGroupsPlayoffsProgression: (t: Tournament, m: Match) => void;
        advanceKoth: (t: Tournament, m: Match) => void;
        checkRoundRobinProgression: (t: Tournament) => void;
      };
    }

    it('runs all 6 formats to completion in index.html TournamentEngine', () => {
      const engine = loadIndexHtmlEngine();
      const formats = [
        'brackets',
        'double_elimination',
        'round_robin',
        'swiss',
        'groups_playoffs',
        'king_of_the_hill'
      ] as const;

      for (const fmt of formats) {
        const players = makePlayers(6);
        const t = engine.create(`Test ${fmt}`, fmt, 'official_standard_4', null, players);
        expect(t).toBeTruthy();

        let guard = 0;
        while (t.status !== 'completed' && guard < 200) {
          guard += 1;
          const nextPlayable = Object.values(t.matches).find(
            (m) => m.status === 'pending' && m.player1Id && m.player2Id
          );
          expect(nextPlayable).toBeTruthy();
          if (!nextPlayable) break;

          completePlayableMatch(nextPlayable, 1);
          if (fmt === 'brackets') engine.advanceBracketWinner(t, nextPlayable);
          else if (fmt === 'double_elimination') engine.advanceDoubleElimination(t, nextPlayable);
          else if (fmt === 'swiss') engine.checkSwissRoundProgression(t);
          else if (fmt === 'groups_playoffs')
            engine.checkGroupsPlayoffsProgression(t, nextPlayable);
          else if (fmt === 'king_of_the_hill') engine.advanceKoth(t, nextPlayable);
          else if (fmt === 'round_robin') engine.checkRoundRobinProgression(t);
        }

        expect(t.status).toBe('completed');
        expect(t.winnerId).toBeTruthy();

        if (fmt === 'double_elimination') {
          const gf = t.matches['grand_final']!;
          expect(gf.player1Id).toBeTruthy();
          expect(gf.player2Id).toBeTruthy();
          expect(gf.player1Id).not.toBe(gf.player2Id);
        }
      }
    });
  });
});
