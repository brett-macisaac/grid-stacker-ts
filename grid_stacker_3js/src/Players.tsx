import { gridLabel } from './game'
﻿import { useState } from 'react'
import { Check, Play, Trophy, UserRound } from 'lucide-react'
import type { Leaderboard, RecordsBySetup } from './records'

export function PlayerPicker({
  recent,
  choose,
  assign = false,
  current,
}: {
  recent: string[]
  choose: (username: string) => void
  assign?: boolean
  current?: string
}) {
  const [value, setValue] = useState(current ?? '')
  const username = value.trim()
  return (
    <form
      className="player-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (username) choose(username)
      }}
    >
      <p>
        {assign
          ? 'Choose who earned this older score. This will save the name with the record.'
          : current !== undefined
            ? 'Choose a username for your next game. Current and past scores keep their original names.'
            : 'Enter a username or choose a recent player. Scores are saved on this device.'}
      </p>
      <label htmlFor="username">Username</label>
      <div className="name-field">
        <UserRound />
        <input
          id="username"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          required
          placeholder="Enter username"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      {recent.length > 0 && (
        <>
          <label>Recent players</label>
          <div className="recent-players">
            {recent.map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={username === name}
                onClick={() => setValue(name)}
              >
                {username === name && <Check />}
                <bdi>{name}</bdi>
              </button>
            ))}
          </div>
        </>
      )}
      <button type="submit" className="primary" disabled={!username}>
        {assign || current !== undefined ? (
          <>
            <Check />
            Save name
          </>
        ) : (
          <>
            <Play fill="currentColor" />
            Play
          </>
        )}
      </button>
    </form>
  )
}

function SetupName({ board }: { board: Leaderboard }) {
  const c = board.config
  return (
    <div>
      {gridLabel(c)} · {c.gravity}
      <small>{c.pool.join(' ')}</small>
    </div>
  )
}

export function Scores({
  records,
  current,
  recent,
  assign,
}: {
  records: RecordsBySetup
  current: string
  recent: string[]
  assign: (key: string, name: string) => void
}) {
  const [selected, setSelected] = useState(current)
  const [naming, setNaming] = useState(false)
  const board = records[selected]
  if (naming && board)
    return (
      <>
        <div className="row help">
          <SetupName board={board} />
          <b>{board.players.find((p) => p.username === null)?.score}</b>
        </div>
        <PlayerPicker
          assign
          recent={recent}
          choose={(name) => {
            assign(selected, name)
            setNaming(false)
          }}
        />
        <button className="plain" onClick={() => setNaming(false)}>
          Cancel
        </button>
      </>
    )
  return (
    <>
      <label>{selected === current ? 'Current setup' : 'Selected setup'}</label>
      {board ? (
        <>
          <div className="row help">
            <SetupName board={board} />
            <Trophy color="#ffd479" />
          </div>
          <div className="ranking">
            {board.players.map((player, i) => (
              <div className="row help" key={JSON.stringify(player.username)}>
                <span className="place">{i + 1}</span>
                <div className="player-result">
                  {player.username === null ? (
                    <button className="assign" onClick={() => setNaming(true)}>
                      Assign name
                    </button>
                  ) : (
                    <bdi>{player.username}</bdi>
                  )}
                  <small>
                    Best lines · {player.lines} <br />
                    Games completed · {player.games}
                  </small>
                </div>
                <b>{player.score}</b>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>
          Clear a line or finish a game to save your first result for this
          setup.
        </p>
      )}
      {Object.keys(records).length > 0 && (
        <>
          <label>Records by setup</label>
          {Object.entries(records)
            .sort(([, a], [, b]) => b.score - a.score)
            .map(([key, entry]) => (
              <button
                type="button"
                className="row setup-record"
                key={key}
                aria-pressed={selected === key}
                onClick={(e) => {
                  setSelected(key)
                  e.currentTarget.closest('dialog')?.scrollTo(0, 0)
                }}
              >
                <SetupName board={entry} />
                <span>
                  <b>{entry.score}</b>
                  <small>
                    <bdi>{entry.username ?? 'Unassigned'}</bdi>
                  </small>
                </span>
              </button>
            ))}
        </>
      )}
    </>
  )
}
