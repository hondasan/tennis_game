import { CHARACTERS, CHARGE_LV1_TIME, CHARGE_LV2_TIME } from './constants'
import { AimDir, BallState, Difficulty, PlayerEntity, ServeFaultType, ShotType } from './types'

export interface CpuDecision {
  wantCharge: boolean
  shotType: ShotType
  aim: AimDir
}

export class CpuController {
  private difficulty: Difficulty
  private decisionSeed = 0
  private chosenShot: ShotType = 'topspin'
  private chosenAim: AimDir = 0
  private desiredChargeLv: 0 | 1 | 2 = 1
  private lastBallSeq = -1
  private serveWaitTimer = 0
  private serveTossTargetTime = 0.50
  private serveIsNice = false
  private serveFault: ServeFaultType = 'NONE'

  constructor(difficulty: Difficulty) {
    this.difficulty = difficulty
  }

  setDifficulty(d: Difficulty): void {
    this.difficulty = d
  }

  resetServePlan(): void {
    this.serveWaitTimer = this.difficulty === 'easy' ? 0.9 : this.difficulty === 'normal' ? 0.65 : 0.45
    const r = Math.random()
    // トス物理 z(t) = 1.1 + 5.2*t - 5.2*t^2（頂点 t = 0.50s）に合わせる
    if (this.difficulty === 'hard') {
      this.serveIsNice = r < 0.48
      this.serveFault = r > 0.97 ? 'LONG' : 'NONE'
      this.serveTossTargetTime = this.serveIsNice ? 0.50 : 0.42
    } else if (this.difficulty === 'normal') {
      this.serveIsNice = r < 0.22
      this.serveFault = r > 0.92 ? (Math.random() < 0.5 ? 'NET' : 'LONG') : 'NONE'
      this.serveTossTargetTime = this.serveIsNice ? 0.50 : 0.60
    } else {
      this.serveIsNice = r < 0.06
      this.serveFault = r > 0.84 ? (Math.random() < 0.5 ? 'NET' : 'LONG') : 'NONE'
      this.serveTossTargetTime = this.serveIsNice ? 0.50 : 0.39
    }
    this.chosenAim = Math.random() < 0.5 ? -1 : 1
  }

  updateServeWait(dt: number): boolean {
    this.serveWaitTimer -= dt
    return this.serveWaitTimer <= 0
  }

  shouldSwingServe(tossTimer: number): { swing: boolean; isNice: boolean; fault: ServeFaultType; aim: AimDir } {
    const triggerTime = this.serveFault === 'NET' ? 0.21 : this.serveFault === 'LONG' ? 0.78 : this.serveTossTargetTime
    if (tossTimer >= triggerTime) {
      return {
        swing: true,
        isNice: this.serveIsNice,
        fault: this.serveFault,
        aim: this.chosenAim,
      }
    }
    return { swing: false, isNice: false, fault: 'NONE', aim: 0 }
  }

  decideRally(
    cpu: PlayerEntity,
    opponent: PlayerEntity,
    ball: BallState,
    interceptTarget: { x: number; y: number },
  ): CpuDecision {
    if (!ball.active || ball.dead || ball.hitter === cpu.role) {
      return { wantCharge: false, shotType: this.chosenShot, aim: this.chosenAim }
    }

    if (this.lastBallSeq !== ball.hitSeq) {
      this.lastBallSeq = ball.hitSeq
      this.decisionSeed = Math.random()
      this.planShot(cpu, opponent, ball)
    }

    const distToTarget = Math.hypot(interceptTarget.x - cpu.x, interceptTarget.y - cpu.y)
    const char = CHARACTERS[cpu.characterId]
    const reach = 1.2 * char.reach

    // インターセプト地点までの距離に基づき、遠すぎる場合は走って近づいてからチャージする
    let chargeStartDist = 2.0
    if (this.difficulty === 'easy') chargeStartDist = 1.1
    else if (this.difficulty === 'hard') chargeStartDist = 2.5

    const needTime =
      this.desiredChargeLv === 2
        ? CHARGE_LV2_TIME / char.chargeSpeed
        : this.desiredChargeLv === 1
          ? CHARGE_LV1_TIME / char.chargeSpeed
          : 0

    const wantCharge =
      this.desiredChargeLv > 0 &&
      distToTarget <= Math.max(reach * 0.9, chargeStartDist) &&
      cpu.chargeHoldTime < needTime + 0.35

    return {
      wantCharge,
      shotType: this.chosenShot,
      aim: this.chosenAim,
    }
  }

  private planShot(cpu: PlayerEntity, opponent: PlayerEntity, ball: BallState): void {
    const oppDistFromNet = Math.abs(opponent.y)
    const r = this.decisionSeed

    // チャンスボールならスマッシュ狙い
    if (ball.isChanceBall && this.difficulty !== 'easy') {
      this.chosenShot = 'topspin'
      this.desiredChargeLv = 2
      this.chosenAim = opponent.x >= 0 ? -1 : 1
      return
    }

    // 難易度ごとの球種・コース選択
    if (this.difficulty === 'easy') {
      this.chosenShot = r < 0.6 ? 'topspin' : r < 0.9 ? 'slice' : 'lob'
      this.desiredChargeLv = r < 0.35 ? 1 : 0
      this.chosenAim = r < 0.3 ? -1 : r < 0.6 ? 1 : 0
      return
    }

    if (this.difficulty === 'normal') {
      if (oppDistFromNet < 5.2 && r < 0.45) {
        this.chosenShot = 'lob'
      } else if (oppDistFromNet > 10.6 && r < 0.25) {
        this.chosenShot = 'drop'
      } else if (r < 0.45) {
        this.chosenShot = 'topspin'
      } else if (r < 0.75) {
        this.chosenShot = 'slice'
      } else {
        this.chosenShot = 'flat'
      }
      this.desiredChargeLv = r < 0.6 ? 1 : 2
      if (Math.random() < 0.7) {
        this.chosenAim = opponent.x > 0.3 ? -1 : opponent.x < -0.3 ? 1 : Math.random() < 0.5 ? -1 : 1
      } else {
        this.chosenAim = 0
      }
      return
    }

    // hard: 戦術的に揺さぶる
    if (oppDistFromNet < 5.6 && r < 0.6) {
      this.chosenShot = 'lob'
      this.desiredChargeLv = 1
    } else if (oppDistFromNet > 10.2 && r < 0.32) {
      this.chosenShot = 'drop'
      this.desiredChargeLv = 0
    } else if (cpu.characterId === 'power' && r < 0.55) {
      this.chosenShot = 'flat'
      this.desiredChargeLv = 2
    } else if (cpu.characterId === 'tricky' && r < 0.6) {
      this.chosenShot = 'slice'
      this.desiredChargeLv = 2
    } else {
      this.chosenShot = r < 0.48 ? 'topspin' : r < 0.78 ? 'flat' : 'slice'
      this.desiredChargeLv = 2
    }

    this.chosenAim = opponent.x >= 0 ? -1 : 1
  }
}
