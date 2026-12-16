import type { Config } from './game.ts'

type Stats = { score: number; lines: number; games: number }
export type PersonalBest = Stats & { username: string | null }
export type Leaderboard = Stats & {
  config: Config
  username: string | null
  players: PersonalBest[]
}
export type RecordsBySetup = Record<string, Leaderboard>
type SavedBoard = Stats & {
  config: Config
  username?: string
  players?: PersonalBest[]
}

function rank(config: Config, players: PersonalBest[]): Leaderboard {
  // Stable sorting preserves the first holder when someone ties the record.
  players.sort((a, b) => b.score - a.score)
  const { score, username } = players[0]
  return {
    config,
    username,
    score,
    players,
    games: players.reduce((sum, p) => sum + p.games, 0),
    lines: players.reduce((max, p) => Math.max(max, p.lines), 0),
  }
}

export function loadRecords(data: Record<string, SavedBoard>): RecordsBySetup {
  return Object.fromEntries(
    Object.entries(data).map(([id, entry]) => {
      const { config, score, lines, games, username } = entry
      return [
        id,
        rank(
          config,
          entry.players ?? [
            { score, lines, games, username: username ?? null },
          ],
        ),
      ]
    }),
  )
}

export function updateRecord(
  board: Leaderboard | undefined,
  config: Config,
  username: string,
  run: Stats,
): Leaderboard {
  if (!username.trim()) throw new Error('A username is required')
  const players = board?.players.slice() ?? []
  const i = players.findIndex((p) => p.username === username)
  const prior = players[i]
  players[i < 0 ? players.length : i] = {
    username,
    score: Math.max(run.score, prior?.score ?? 0),
    lines: Math.max(run.lines, prior?.lines ?? 0),
    games: (prior?.games ?? 0) + run.games,
  }
  return rank(config, players)
}

export function assignLegacy(board: Leaderboard, username: string) {
  const old = board.players.find((p) => p.username === null)
  if (!old) return board
  return updateRecord(
    { ...board, players: board.players.filter((p) => p !== old) },
    board.config,
    username,
    old,
  )
}
