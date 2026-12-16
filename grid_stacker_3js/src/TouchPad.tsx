import { memo } from 'react'
import type { Action } from './game'

// Original 7x7 GridSymbol masks, indexed by game action.
const symbols = {
  left: [
    '0001110',
    '0011100',
    '0111000',
    '1110000',
    '0111000',
    '0011100',
    '0001110',
  ],
  right: [
    '0111000',
    '0011100',
    '0001110',
    '0000111',
    '0001110',
    '0011100',
    '0111000',
  ],
  leftMax: [
    '0001010',
    '0010100',
    '0101000',
    '1010000',
    '0101000',
    '0010100',
    '0001010',
  ],
  rightMax: [
    '0101000',
    '0010100',
    '0001010',
    '0000101',
    '0001010',
    '0010100',
    '0101000',
  ],
  drop: [
    '0000000',
    '1000001',
    '0100010',
    '1010101',
    '0101010',
    '0010100',
    '0001000',
  ],
  cw: [
    '0001000',
    '0000100',
    '0111110',
    '1000101',
    '1001001',
    '1000001',
    '0111110',
  ],
  ccw: [
    '0001000',
    '0010000',
    '0111110',
    '1010001',
    '1001001',
    '1000001',
    '0111110',
  ],
  flip: [
    '0010000',
    '0011100',
    '0000000',
    '1010101',
    '0000000',
    '0011100',
    '0000100',
  ],
  hold: [
    '1010101',
    '0000000',
    '1010001',
    '0011100',
    '1000001',
    '0000000',
    '1010101',
  ],
  swap: [
    '0010000',
    '0101000',
    '1000100',
    '0000000',
    '0010001',
    '0001010',
    '0000100',
  ],
}
type Key = keyof typeof symbols
const labels: Record<Key, string> = {
  left: 'Move left',
  right: 'Move right',
  leftMax: 'Shift left',
  rightMax: 'Shift right',
  drop: 'Hard drop',
  hold: 'Hold',
  swap: 'Swap held and next',
  cw: 'Rotate clockwise',
  ccw: 'Rotate anticlockwise',
  flip: 'Rotate 180°',
}
const portrait: Key[] = [
  'left',
  'leftMax',
  'hold',
  'rightMax',
  'right',
  'ccw',
  'swap',
  'flip',
  'drop',
  'cw',
]
const landscape: Key[] = [
  'drop',
  'leftMax',
  'left',
  'ccw',
  'hold',
  'swap',
  'rightMax',
  'right',
  'cw',
  'flip',
]
export const SymbolGrid = memo(function SymbolGrid({ name }: { name: Key }) {
  return (
    <svg className="pixel" viewBox="0 0 70 70" aria-hidden="true">
      {symbols[name]
        .join('')
        .split('')
        .map((v, i) =>
          v === '1' ? (
            <rect
              key={i}
              x={(i % 7) * 10 + 0.55}
              y={Math.floor(i / 7) * 10 + 0.55}
              rx={1.25}
              width={8.9}
              height={8.9}
              fill="currentColor"
            />
          ) : null,
        )}
    </svg>
  )
})
type Props = { act: (a: Action) => void }
export function PadButton({ name, act }: { name: Key } & Props) {
  return (
    <button
      className="block-key"
      data-action={name}
      aria-label={labels[name]}
      title={labels[name]}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.classList.add('pressed')
        act(name)
      }}
      onLostPointerCapture={(e) => e.currentTarget.classList.remove('pressed')}
      onClick={(e) => {
        if (!e.detail) act(name)
      }}
    >
      <SymbolGrid name={name} />
    </button>
  )
}
export function TouchPad({ act }: Props) {
  return (
    <div className="touch-pad" role="group" aria-label="Touch controls">
      {portrait.map((name) => (
        <div
          className="slot"
          key={name}
          style={{ gridArea: 'k' + landscape.indexOf(name) }}
        >
          <PadButton name={name} act={act} />
        </div>
      ))}
    </div>
  )
}
