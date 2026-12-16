export type SoundEvent = 'paddle' | 'wall' | 'score' | 'smash' | 'win' | 'lose'

export type PongAudio = {
  start: () => void
  pause: () => void
  finish: (event: 'win' | 'lose') => void
  play: (event: SoundEvent) => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

export function createPongAudio(): PongAudio {
  const AudioContextClass = window.AudioContext
  const context = new AudioContextClass()
  const melody = [220, 277, 330, 440, 330, 277, 247, 330]
  let beat = 0
  let timer: number | undefined
  let finishTimer: number | undefined
  let muted = false

  const tone = (frequency: number, duration: number, volume: number, wave: OscillatorType = 'sine', delay = 0) => {
    if (muted || context.state === 'closed') return
    const now = context.currentTime + delay
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(frequency, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + duration + 0.02)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
  }

  const stopMusic = () => {
    if (timer !== undefined) window.clearInterval(timer)
    timer = undefined
  }

  const start = () => {
    if (muted || context.state === 'closed') return
    if (finishTimer !== undefined) window.clearTimeout(finishTimer)
    finishTimer = undefined
    void context.resume()
    if (timer !== undefined) return
    const playBeat = () => {
      const note = melody[beat % melody.length]
      tone(note, 0.2, 0.025, 'triangle')
      if (beat % 4 === 0) tone(note / 2, 0.34, 0.018, 'square')
      beat += 1
    }
    playBeat()
    timer = window.setInterval(playBeat, 320)
  }

  return {
    start,
    pause: () => {
      if (finishTimer !== undefined) window.clearTimeout(finishTimer)
      finishTimer = undefined
      stopMusic()
      void context.suspend()
    },
    finish: (event) => {
      stopMusic()
      if (event === 'win') {
        ;[523, 659, 784, 1047].forEach((note, index) => tone(note, 0.28, 0.085, 'square', index * 0.13))
      } else {
        ;[392, 330, 262, 196].forEach((note, index) => tone(note, 0.32, 0.085, 'triangle', index * 0.16))
      }
      if (finishTimer !== undefined) window.clearTimeout(finishTimer)
      finishTimer = window.setTimeout(() => {
        finishTimer = undefined
        if (timer === undefined && context.state !== 'closed') void context.suspend()
      }, 1000)
    },
    play: (event) => {
      if (event === 'paddle') tone(520, 0.11, 0.09, 'square')
      else if (event === 'wall') tone(330, 0.08, 0.055, 'triangle')
      else if (event === 'score') { tone(660, 0.16, 0.08, 'square'); tone(880, 0.2, 0.07, 'square', 0.09) }
      else if (event === 'smash') { tone(150, 0.18, 0.15, 'sawtooth'); tone(720, 0.12, 0.08, 'square', 0.025) }
    },
    setMuted: (value) => {
      muted = value
      if (muted) {
        if (finishTimer !== undefined) window.clearTimeout(finishTimer)
        finishTimer = undefined
        stopMusic()
        void context.suspend()
      }
    },
    dispose: () => {
      stopMusic()
      if (finishTimer !== undefined) window.clearTimeout(finishTimer)
      if (context.state !== 'closed') void context.close()
    },
  }
}
