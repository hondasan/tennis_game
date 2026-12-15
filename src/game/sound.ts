import { CourtId, ShotType } from './types'

class SoundEngine {
  private ctx: AudioContext | null = null
  private muted = false

  private ensureContext(): AudioContext | null {
    if (this.muted) return null
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  unlock(): void {
    this.ensureContext()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  isMuted(): boolean {
    return this.muted
  }

  playUiClick(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(660, now)
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.05)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.065)
  }

  playChargeLevel(lv: 1 | 2): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = lv === 2 ? 'sawtooth' : 'sine'
    const startFreq = lv === 1 ? 420 : 680
    const endFreq = lv === 1 ? 640 : 1180
    osc.frequency.setValueAtTime(startFreq, now)
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.11)
    gain.gain.setValueAtTime(lv === 2 ? 0.09 : 0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.14)
  }

  playHit(
    chargeLv: 0 | 1 | 2,
    shotType: ShotType,
    isDive: boolean,
    isNiceServe: boolean,
    isJust = false,
  ): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    // 打球アタック（ノイズ＋ピッチドロップ）
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    let baseFreq = 260
    if (shotType === 'smash' || isNiceServe) baseFreq = 460
    else if (chargeLv === 2) baseFreq = 380
    else if (chargeLv === 1) baseFreq = 310
    else if (shotType === 'drop') baseFreq = 210
    else if (isDive) baseFreq = 180

    osc.type = chargeLv === 2 || shotType === 'smash' || isNiceServe ? 'sawtooth' : 'triangle'
    osc.frequency.setValueAtTime(baseFreq, now)
    osc.frequency.exponentialRampToValueAtTime(75, now + (shotType === 'smash' ? 0.18 : 0.12))

    const vol = shotType === 'smash' || isNiceServe ? 0.24 : chargeLv === 2 ? 0.2 : 0.14
    gain.gain.setValueAtTime(vol, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + (shotType === 'smash' ? 0.2 : 0.13))

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.21)

    // ガット反発のパンッという高域成分
    const bufferSize = Math.floor(ctx.sampleRate * 0.045)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = shotType === 'smash' ? 2100 : chargeLv === 2 ? 1700 : 1200
    filter.Q.value = 1.6
    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(isDive ? 0.08 : 0.16, now)
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045)

    noise.connect(filter)
    filter.connect(nGain)
    nGain.connect(ctx.destination)
    noise.start(now)

    // MAXチャージやスマッシュ時はキラキラ倍音を追加
    if (chargeLv === 2 || shotType === 'smash' || isNiceServe) {
      const shimmer = ctx.createOscillator()
      const sGain = ctx.createGain()
      shimmer.type = 'sine'
      shimmer.frequency.setValueAtTime(shotType === 'smash' ? 1200 : 920, now)
      shimmer.frequency.exponentialRampToValueAtTime(1750, now + 0.12)
      sGain.gain.setValueAtTime(0.07, now)
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14)
      shimmer.connect(sGain)
      sGain.connect(ctx.destination)
      shimmer.start(now)
      shimmer.stop(now + 0.15)
    }

    // JUSTタイミング時の爽快な高音確認音
    if (isJust && !isDive) {
      const justOsc = ctx.createOscillator()
      const jGain = ctx.createGain()
      justOsc.type = 'triangle'
      justOsc.frequency.setValueAtTime(1320, now)
      justOsc.frequency.exponentialRampToValueAtTime(1760, now + 0.08)
      jGain.gain.setValueAtTime(0.085, now)
      jGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
      justOsc.connect(jGain)
      jGain.connect(ctx.destination)
      justOsc.start(now)
      justOsc.stop(now + 0.1)
    }
  }

  playBounce(courtId: CourtId): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    // コートごとにバウンド音質を変化
    const freqMap: Record<CourtId, [number, number]> = {
      hard: [220, 95],
      clay: [155, 68],
      grass: [290, 125],
    }
    const [f1, f2] = freqMap[courtId]
    osc.type = courtId === 'clay' ? 'sine' : 'triangle'
    osc.frequency.setValueAtTime(f1, now)
    osc.frequency.exponentialRampToValueAtTime(f2, now + 0.065)

    gain.gain.setValueAtTime(courtId === 'clay' ? 0.11 : 0.09, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.075)
  }

  playNet(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(135, now)
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14)
    gain.gain.setValueAtTime(0.11, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.16)
  }

  playFault(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[340, 250].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      const t = now + idx * 0.11
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.08, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.11)
    })
  }

  playPoint(won: boolean): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 293.66]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      const t = now + idx * 0.08
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.1, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.19)
    })
  }

  playGameSet(won: boolean): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
      : [440, 392, 349.23, 261.63]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = won ? 'triangle' : 'sine'
      const t = now + idx * 0.11
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.12, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.35)
    })
  }
}

export const sound = new SoundEngine()
