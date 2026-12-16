import type { Action } from './game'
export const banks = [
  'Typewriter',
  'Mechanical',
  'Beep',
  'Coins',
  'Metal',
  'Arcade',
]
let ctx: AudioContext | undefined
const cache = new Map<string, Promise<AudioBuffer>>()
function load(audio: AudioContext, file: string) {
  if (!cache.has(file)) {
    const url =
      (window as Window & { samples?: Record<string, string> }).samples?.[
        file
      ] ?? './sounds/' + file
    cache.set(
      file,
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => audio.decodeAudioData(b))
        .catch((error) => {
          cache.delete(file)
          throw error
        }),
    )
  }
  return cache.get(file)!
}
const mech = [2, 3, 7, 10, 11, 13, 14, 15, 16]
export function prepare(bank: string) {
  if (!ctx) return
  const files =
    bank === 'Typewriter'
      ? [1, 2, 3, 4, 5].map((i) => 'typewriter_' + i + '.mp3')
      : bank === 'Mechanical'
        ? mech.map((i) => 'keyboard_mech_' + i + '.mp3')
        : [
            bank === 'Metal'
              ? 'metal_impact.wav'
              : bank === 'Coins'
                ? 'coins.mp3'
                : 'arcade_beep.wav',
          ]
  for (const file of files) void load(ctx, file).catch(() => {})
}
export function unlock() {
  if (!window.AudioContext) return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}
export async function play(
  bank: string,
  volume: number,
  action: Action | 'lock' | 'clear' = 'tick',
) {
  if (!ctx || !volume || ctx.state !== 'running') return
  const audio = ctx

  const file =
    bank === 'Typewriter'
      ? 'typewriter_' + (1 + Math.floor(Math.random() * 5)) + '.mp3'
      : bank === 'Mechanical'
        ? 'keyboard_mech_' +
          mech[Math.floor(Math.random() * mech.length)] +
          '.mp3'
        : bank === 'Coins'
          ? 'coins.mp3'
          : bank === 'Metal'
            ? 'metal_impact.wav'
            : bank === 'Arcade'
              ? ((
                  {
                    cw: 'drill_1.mp3',
                    ccw: 'drill_2.mp3',
                    flip: 'drill_3.mp3',
                    swap: 'drill_3.mp3',
                    hold: 'drill_3.mp3',
                    lock: 'metal_impact.wav',
                  } as Record<string, string>
                )[action] ?? 'arcade_beep.wav')
              : 'arcade_beep.wav'
  try {
    const src = audio.createBufferSource(),
      gain = audio.createGain()
    src.buffer = await load(audio, file)
    gain.gain.value = (volume / 100) * (action === 'tick' ? 0.25 : 0.67)
    src.playbackRate.value = action === 'lock' ? 0.79 : 1
    src.connect(gain).connect(audio.destination)
    src.start()
  } catch {
    cache.delete(file)
  }
}
