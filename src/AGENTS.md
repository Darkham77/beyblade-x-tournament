# Purpose

Core data structures, types, and domain constants for Beyblade X Tournament.

## Ownership

Beyblade X Tournament Architecture & Development Team.

## Local Contracts

- **Domain Integrity**: All finish types and tournament formats must strictly type-check.
- **Completed Tournament Winner Invariant**: All tournaments with status 'completed' must have their `winnerId` deterministically computed and persisted, ensuring podium banners and export summaries never encounter null champions.
- **Double Elimination BYE & Grand Final Invariant**: `buildDoubleEliminationRounds` and `advanceDoubleElimination` MUST support arbitrary bracket sizes (`4, 8, 16, 32...` for `N >= 2`), propagate dead/BYE slots across both Winners and Losers brackets (`slot1Dead`/`slot2Dead`), and guarantee that the Winners Bracket champion and Losers Bracket champion meet in `grand_final`.
- **Standalone Engine Parity**: Tournament engine logic in `src/` (`bracket.ts`, `double-elimination.ts`, `groups-playoffs.ts`, `koth.ts`, `round-robin.ts`, `swiss.ts`) MUST stay behaviorally aligned with `TournamentEngine` in `index.html` and remain verified by `tests/tournaments.test.ts`.

## Key Files

- [`bracket.ts`](./bracket.ts): Single elimination bracket generator and winner advancement logic.
- [`double-elimination.ts`](./double-elimination.ts): Double elimination (Winners, Losers, and Grand Final) bracket generator and progression engine.
- [`groups-playoffs.ts`](./groups-playoffs.ts): Groups + Playoffs tournament generator and progression engine.
- [`index.ts`](./index.ts): Main exports and engine re-exports.
- [`koth.ts`](./koth.ts): King of the Hill (Coliseo) challenger queue and streak engine.
- [`migration.ts`](./migration.ts): Schema migration pipeline for legacy backups.
- [`normalize.ts`](./normalize.ts): State normalization, structural validation, auto-completion detection, and tournament query/filtering helpers.
- [`round-robin.ts`](./round-robin.ts): Round-robin league schedule generator and standings calculations.
- [`swiss.ts`](./swiss.ts): Swiss system pairings, progression, and Buchholz tiebreaker engine.
- [`types.ts`](./types.ts): Domain models, finish point rules, tournament sort and filter types, and state interfaces.

## Work Guidance

- Keep domain constants aligned with official WBO and Beyblade X rules.

## Verification

- Type check validation: `npm run auditor:type-check`

## Child DOX Index

- _This directory contains specialized modules with no subdirectories._
