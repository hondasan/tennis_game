import { CpuController } from './ai'
import {
  AIM_BUFFER_WINDOW,
  BASE_DIVE_REACH,
  BASE_MOVE_SPEED,
  BASE_SWING_REACH,
  CHARACTERS,
  CHARGE_LV1_TIME,
  CHARGE_LV2_TIME,
  CHARGE_MOVE_MULT,
  COMBO_WINDOW,
  DIVE_STUN_DURATION,
  FIXED_DT,
  LV2_HITSTOP,
  SHOT_PARAMS,
  SIMUL_WINDOW,
  SINGLES_HALF_WIDTH,
  SMASH_HITSTOP,
} from './constants'
import { P2PNetwork } from './network'
import {
  computeShotTrajectory,
  createBallFromPacket,
  createBallFromTrajectory,
  predictBallIntercept,
  stepBall,
} from './physics'
import { TennisRenderer } from './renderer'
import { awardPoint, createInitialScore, getServeSide } from './scoring'
import { sound } from './sound'
import {
  AimDir,
  BallState,
  BannerEvent,
  CharacterId,
  CourtId,
  Difficulty,
  GameMode,
  GameSnapshot,
  MatchFormat,
  MatchPhase,
  Particle,
  PlayerEntity,
  PlayerRole,
  PlayerSyncPacket,
  PointResultPacket,
  ScoreState,
  ServeFaultType,
  ServeStartPacket,
  ShotPacket,
  ShotType,
} from './types'

export interface MatchConfig {
  mode: GameMode
  myRole: PlayerRole
  p1Char: CharacterId
  p2Char: CharacterId
  courtId: CourtId
  format: MatchFormat
  difficulty: Difficulty
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function createPlayer(role: PlayerRole, characterId: CharacterId): PlayerEntity {
  const y = role === 'P1' ? -11.4 : 11.4
  return {
    role,
    characterId,
    x: 1.5 * (role === 'P1' ? 1 : -1),
    y,
    vx: 0,
    vy: 0,
    netTargetX: 1.5 * (role === 'P1' ? 1 : -1),
    netTargetY: y,
    isCharging: false,
    chargeHoldTime: 0,
    chargeLv: 0,
    pendingShotType: 'topspin',
    swingTimer: 0,
    swingDuration: 0.24,
    swingHand: 'FORE',
    isDiving: false,
    diveTimer: 0,
    diveDuration: 0.34,
    diveDirX: 0,
    diveDirY: 0,
    stunTimer: 0,
    tossTimer: 0,
    tossHeight: 0,
  }
}

function createEmptyBall(): BallState {
  return {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    gravity: 18,
    curveAcc: 0,
    shotType: 'topspin',
    chargeLv: 0,
    hitter: 'P1',
    bounces: 0,
    targetX: 0,
    targetY: 0,
    flightTime: 1,
    elapsed: 0,
    isServe: false,
    isNiceServe: false,
    isSmash: false,
    isDive: false,
    isChanceBall: false,
    starX: 0,
    starY: 0,
    starTime: 0,
    serveSide: 'DEUCE',
    hitSeq: 0,
    trail: [],
    dead: false,
  }
}

export class TennisEngine {
  private canvas: HTMLCanvasElement | null = null
  private renderer = new TennisRenderer()
  private config: MatchConfig
  private network: P2PNetwork | null
  private cpu: CpuController
  private onSnapshot: (snap: GameSnapshot) => void

  private rafId: number | null = null
  private lastFrameTime = 0
  private accumulator = 0
  private simTime = 0
  private snapshotTimer = 0
  private syncSendTimer = 0

  private phase: MatchPhase = 'SERVE_WAIT'
  private phaseTimer = 0
  private score: ScoreState
  private p1: PlayerEntity
  private p2: PlayerEntity
  private ball: BallState = createEmptyBall()
  private particles: Particle[] = []
  private banner: BannerEvent | null = null
  private hitstopTimer = 0
  private shakeIntensity = 0
  private hitSeq = 0
  private pointSeq = 0
  private pendingDoubleBounceTimer = -1
  private pendingDoubleBounceLoser: PlayerRole | null = null

  // 入力状態
  private heldKeys = new Set<string>()
  private touchAim: AimDir = 0
  private bufferedAim: AimDir = 0
  private aimBufferTimer = 0
  private activeTouchButtons = new Set<string>()

  // コンボ判定用
  private lastPressButton: 'A' | 'B' | null = null
  private lastPressTime = -10
  private pressTimeA = -10
  private pressTimeB = -10
  private isButtonHeld = false

  constructor(
    config: MatchConfig,
    network: P2PNetwork | null,
    onSnapshot: (snap: GameSnapshot) => void,
  ) {
    this.config = config
    this.network = network
    this.onSnapshot = onSnapshot
    this.cpu = new CpuController(config.difficulty)
    this.score = createInitialScore(config.format)
    this.p1 = createPlayer('P1', config.p1Char)
    this.p2 = createPlayer('P2', config.p2Char)
    this.setupServePositions()
  }

  private get flipCamera(): boolean {
    return this.config.mode === 'ONLINE' && this.config.myRole === 'P2'
  }

  private get localPlayer(): PlayerEntity {
    return this.config.myRole === 'P1' ? this.p1 : this.p2
  }

  private get remotePlayer(): PlayerEntity {
    return this.config.myRole === 'P1' ? this.p2 : this.p1
  }

  attachCanvas(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas
    const onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e)
    const onKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e)
    const onBlur = () => this.clearInputs()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    this.lastFrameTime = performance.now()
    const loop = (now: number) => {
      this.tick(now)
      this.rafId = requestAnimationFrame(loop)
    }
    this.rafId = requestAnimationFrame(loop)
    this.emitSnapshot()

    return () => {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId)
        this.rafId = null
      }
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      this.canvas = null
    }
  }

  private clearInputs(): void {
    this.heldKeys.clear()
    this.activeTouchButtons.clear()
    this.touchAim = 0
    this.isButtonHeld = false
    this.localPlayer.isCharging = false
    this.localPlayer.chargeHoldTime = 0
    this.localPlayer.chargeLv = 0
  }

  // --- タッチ入力ブリッジ ---
  setTouchAim(dir: AimDir): void {
    this.touchAim = dir
    if (dir !== 0) {
      this.bufferedAim = dir
      this.aimBufferTimer = AIM_BUFFER_WINDOW
    }
  }

  pressTouchButton(btn: 'A' | 'B' | 'flat' | 'lob' | 'drop'): void {
    sound.unlock()
    if (this.activeTouchButtons.has(btn)) return
    this.activeTouchButtons.add(btn)
    this.handleActionPress(btn)
  }

  releaseTouchButton(btn: 'A' | 'B' | 'flat' | 'lob' | 'drop'): void {
    if (!this.activeTouchButtons.has(btn)) return
    this.activeTouchButtons.delete(btn)
    if (this.activeTouchButtons.size === 0) {
      this.handleActionRelease()
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    sound.unlock()
    const code = e.code
    if (
      [
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Space',
        'KeyA',
        'KeyD',
        'KeyJ',
        'KeyK',
        'KeyL',
        'KeyZ',
        'KeyX',
        'KeyC',
      ].includes(code)
    ) {
      e.preventDefault()
    }
    if (e.repeat) return
    this.heldKeys.add(code)

    if (code === 'KeyA' || code === 'ArrowLeft') {
      this.bufferedAim = -1
      this.aimBufferTimer = AIM_BUFFER_WINDOW
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      this.bufferedAim = 1
      this.aimBufferTimer = AIM_BUFFER_WINDOW
    } else if (code === 'KeyJ' || code === 'KeyZ') {
      this.handleActionPress('A')
    } else if (code === 'KeyK' || code === 'KeyX') {
      this.handleActionPress('B')
    } else if (code === 'KeyL' || code === 'KeyC') {
      this.handleActionPress('flat')
    } else if (code === 'Space') {
      this.handleActionPress('A')
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code
    this.heldKeys.delete(code)

    if (
      code === 'KeyJ' ||
      code === 'KeyZ' ||
      code === 'KeyK' ||
      code === 'KeyX' ||
      code === 'KeyL' ||
      code === 'KeyC' ||
      code === 'Space'
    ) {
      const stillActionHeld =
        this.heldKeys.has('KeyJ') ||
        this.heldKeys.has('KeyZ') ||
        this.heldKeys.has('KeyK') ||
        this.heldKeys.has('KeyX') ||
        this.heldKeys.has('KeyL') ||
        this.heldKeys.has('KeyC') ||
        this.heldKeys.has('Space') ||
        this.activeTouchButtons.size > 0
      if (!stillActionHeld) {
        this.handleActionRelease()
      }
    }
  }

  private getCurrentScreenAim(): AimDir {
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') || this.touchAim === -1
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') || this.touchAim === 1
    if (left && !right) return -1
    if (right && !left) return 1
    if (this.aimBufferTimer > 0) return this.bufferedAim
    return 0
  }

  private getWorldAim(): AimDir {
    const screenAim = this.getCurrentScreenAim()
    if (screenAim === 0) return 0
    return this.flipCamera ? ((-screenAim) as AimDir) : screenAim
  }

  private handleActionPress(btn: 'A' | 'B' | 'flat' | 'lob' | 'drop'): void {
    const me = this.localPlayer
    const now = this.simTime

    // サーブフェーズ処理
    if (this.phase === 'SERVE_WAIT' && this.score.server === this.config.myRole) {
      this.startServeToss(me)
      return
    }
    if (this.phase === 'SERVE_TOSS' && this.score.server === this.config.myRole) {
      this.executePlayerServeSwing(me)
      return
    }

    // 球種判定（ダイレクト補助 or コンボ or 単押し）
    let resolvedShot: ShotType = 'topspin'
    if (btn === 'flat' || btn === 'lob' || btn === 'drop') {
      resolvedShot = btn
      this.lastPressButton = null
    } else if (btn === 'A') {
      this.pressTimeA = now
      if (now - this.pressTimeB <= SIMUL_WINDOW) {
        resolvedShot = 'flat'
      } else if (this.lastPressButton === 'B' && now - this.lastPressTime <= COMBO_WINDOW) {
        resolvedShot = 'drop'
      } else if (this.lastPressButton === 'A' && now - this.lastPressTime <= COMBO_WINDOW) {
        resolvedShot = 'flat'
      } else {
        resolvedShot = 'topspin'
      }
      this.lastPressButton = 'A'
      this.lastPressTime = now
    } else if (btn === 'B') {
      this.pressTimeB = now
      if (now - this.pressTimeA <= SIMUL_WINDOW) {
        resolvedShot = 'flat'
      } else if (this.lastPressButton === 'A' && now - this.lastPressTime <= COMBO_WINDOW) {
        resolvedShot = 'lob'
      } else {
        resolvedShot = 'slice'
      }
      this.lastPressButton = 'B'
      this.lastPressTime = now
    }

    this.isButtonHeld = true
    me.pendingShotType = resolvedShot

    // ラリー中でボールが相手から飛んで来ている場合はチャージ開始
    if (
      this.phase === 'RALLY' &&
      this.ball.active &&
      !this.ball.dead &&
      this.ball.hitter !== me.role &&
      !me.isDiving &&
      me.stunTimer <= 0
    ) {
      // 既に十分近ければ即ヒット試み、そうでなければチャージ開始
      const hitAttempted = this.tryPlayerSwing(me, resolvedShot, true)
      if (!hitAttempted) {
        me.isCharging = true
        me.chargeHoldTime = 0
        me.chargeLv = 0
      }
    }
  }

  private handleActionRelease(): void {
    this.isButtonHeld = false
    const me = this.localPlayer
    if (me.isCharging && this.phase === 'RALLY' && this.ball.active && !this.ball.dead && this.ball.hitter !== me.role) {
      // 離した瞬間に打てる距離なら打つ
      this.tryPlayerSwing(me, me.pendingShotType, false)
    }
    me.isCharging = false
    me.chargeHoldTime = 0
    me.chargeLv = 0
  }

  // --- ネットワーク受信ハンドラ ---
  applyNetworkShot(pkt: ShotPacket): void {
    if (pkt.seq <= this.hitSeq) return
    this.hitSeq = pkt.seq

    // もしP1側でP2のダブルバウンド猶予待ち中だった場合、P2の打球が間に合ったのでキャンセル
    this.pendingDoubleBounceTimer = -1
    this.pendingDoubleBounceLoser = null

    this.ball = createBallFromPacket(pkt)
    const hitterPlayer = pkt.hitter === 'P1' ? this.p1 : this.p2
    hitterPlayer.swingDuration = pkt.isDive ? 0.32 : 0.24
    hitterPlayer.swingTimer = hitterPlayer.swingDuration
    hitterPlayer.swingHand = pkt.startPos.x >= hitterPlayer.x ? 'FORE' : 'BACK'
    hitterPlayer.isCharging = false
    hitterPlayer.chargeHoldTime = 0
    hitterPlayer.chargeLv = 0
    hitterPlayer.tossTimer = 0
    hitterPlayer.tossHeight = 0

    if (pkt.isDive) {
      hitterPlayer.isDiving = true
      hitterPlayer.diveDuration = 0.28
      hitterPlayer.diveTimer = 0.28
      hitterPlayer.stunTimer = DIVE_STUN_DURATION
    }

    if (this.phase === 'SERVE_TOSS' || this.phase === 'SERVE_WAIT') {
      this.phase = 'RALLY'
    }

    this.spawnHitParticles(pkt.startPos.x, pkt.startPos.y, pkt.startPos.z, pkt.shotType, pkt.chargeLv, pkt.isSmash)
    sound.playHit(pkt.chargeLv, pkt.shotType, pkt.isDive, pkt.isNiceServe)

    if (pkt.isNiceServe) {
      this.showBanner('NICE SERVE!', undefined, '#e879f9', 0.95)
    } else if (pkt.isSmash) {
      this.showBanner('SMASH!', undefined, '#ffd700', 0.85)
      this.shakeIntensity = 0.85
      this.hitstopTimer = SMASH_HITSTOP
    } else if (pkt.chargeLv === 2) {
      this.shakeIntensity = 0.55
      this.hitstopTimer = LV2_HITSTOP
    }
  }

  applyNetworkPlayerSync(pkt: PlayerSyncPacket): void {
    if (pkt.role === this.config.myRole) return
    const remote = this.remotePlayer
    remote.netTargetX = pkt.x
    remote.netTargetY = pkt.y
    remote.chargeLv = pkt.chargeLv
    remote.isCharging = pkt.isCharging
    remote.isDiving = pkt.isDiving
    remote.stunTimer = pkt.stunTimer
    remote.tossHeight = pkt.tossHeight
  }

  applyNetworkPointResult(pkt: PointResultPacket): void {
    if (pkt.seq <= this.pointSeq) return
    this.pointSeq = pkt.seq
    this.score = pkt.score
    this.ball.dead = true
    this.pendingDoubleBounceTimer = -1
    this.pendingDoubleBounceLoser = null
    this.phase = pkt.matchOver ? 'MATCH_OVER' : 'POINT_OVER'
    this.phaseTimer = pkt.matchOver ? 999 : 1.75

    const iWon = pkt.winner === this.config.myRole
    if (pkt.matchOver) {
      sound.playGameSet(iWon)
      this.showBanner('GAME SET!', iWon ? 'WIN!' : 'LOSE...', iWon ? '#fde047' : '#94a3b8', 3.5)
    } else {
      sound.playPoint(iWon)
      this.showBanner(pkt.reasonText, pkt.reasonSub, iWon ? '#38bdf8' : '#fb7185', 1.45)
    }
    this.emitSnapshot()
  }

  applyNetworkServeStart(pkt: ServeStartPacket): void {
    this.score = pkt.score
    this.startNextServe(pkt.bannerText, pkt.bannerColor)
  }

  restartMatch(): void {
    this.score = createInitialScore(this.config.format)
    this.hitSeq = 0
    this.pointSeq = 0
    this.pendingDoubleBounceTimer = -1
    this.pendingDoubleBounceLoser = null
    this.setupServePositions()
    this.phase = 'SERVE_WAIT'
    this.showBanner('PLAY!', undefined, '#38bdf8', 0.9)
    this.emitSnapshot()
  }

  // --- メインループ ---
  private tick(now: number): void {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000))
    this.lastFrameTime = now
    this.accumulator += rawDt

    let steps = 0
    while (this.accumulator >= FIXED_DT && steps < 5) {
      this.stepSimulation(FIXED_DT)
      this.accumulator -= FIXED_DT
      steps++
    }

    this.renderFrame()

    this.snapshotTimer += rawDt
    if (this.snapshotTimer >= 0.08) {
      this.snapshotTimer = 0
      this.emitSnapshot()
    }
  }

  private stepSimulation(dt: number): void {
    this.simTime += dt

    if (this.aimBufferTimer > 0) {
      this.aimBufferTimer = Math.max(0, this.aimBufferTimer - dt)
    }

    if (this.banner) {
      this.banner.timer -= dt
      if (this.banner.timer <= 0) this.banner = null
    }

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.8)
    }

    this.updateParticles(dt)

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt)
      return
    }

    // オンライン時：自プレイヤー位置・状態を15Hz送信
    if (this.config.mode === 'ONLINE' && this.network) {
      this.syncSendTimer += dt
      if (this.syncSendTimer >= 1 / 15) {
        this.syncSendTimer = 0
        const me = this.localPlayer
        this.network.sendPlayerSync({
          role: me.role,
          x: me.x,
          y: me.y,
          chargeLv: me.chargeLv,
          isCharging: me.isCharging,
          isDiving: me.isDiving,
          stunTimer: me.stunTimer,
          swingTimer: me.swingTimer,
          tossHeight: me.tossHeight,
        })
      }

      // 相手キャラを滑らかに補間
      const rem = this.remotePlayer
      const alpha = Math.min(1, dt * 14)
      rem.x += (rem.netTargetX - rem.x) * alpha
      rem.y += (rem.netTargetY - rem.y) * alpha
      if (rem.swingTimer > 0) rem.swingTimer = Math.max(0, rem.swingTimer - dt)
      if (rem.diveTimer > 0) {
        rem.diveTimer = Math.max(0, rem.diveTimer - dt)
        if (rem.diveTimer <= 0) rem.isDiving = false
      }
    }

    // フェーズ別進行
    if (this.phase === 'POINT_OVER') {
      if (this.ball.active) stepBall(this.ball, dt, this.config.courtId)
      if (this.config.mode === 'CPU' || this.config.myRole === 'P1') {
        this.phaseTimer -= dt
        if (this.phaseTimer <= 0) {
          this.startNextServe()
          if (this.config.mode === 'ONLINE' && this.network) {
            this.network.sendServeStart({ seq: this.pointSeq, score: this.score })
          }
        }
      }
      return
    }

    if (this.phase === 'MATCH_OVER') {
      if (this.ball.active) stepBall(this.ball, dt, this.config.courtId)
      return
    }

    if (this.phase === 'SERVE_WAIT') {
      if (this.config.mode === 'CPU' && this.score.server === 'P2') {
        if (this.cpu.updateServeWait(dt)) {
          this.startServeToss(this.p2)
        }
      }
      return
    }

    if (this.phase === 'SERVE_TOSS') {
      const serverPlayer = this.score.server === 'P1' ? this.p1 : this.p2
      serverPlayer.tossTimer += dt
      const t = serverPlayer.tossTimer
      // 放物線トス高さ（頂点 t ≈ 0.72s）
      serverPlayer.tossHeight = Math.max(0, 1.3 + 4.4 * t - 3.05 * t * t)

      if (this.config.mode === 'CPU' && this.score.server === 'P2') {
        const dec = this.cpu.shouldSwingServe(t)
        if (dec.swing) {
          this.launchServe(serverPlayer, dec.isNice, dec.fault, dec.aim)
          return
        }
      }

      // トスを打ち損ねて落下した場合（サーバー側クライアントが判定）
      if (t >= 1.28 && this.score.server === this.config.myRole) {
        serverPlayer.tossTimer = 0
        serverPlayer.tossHeight = 0
        this.phase = 'SERVE_WAIT'
        this.showBanner('やり直し', 'トスを打ち直してください', '#cbd5e1', 0.8)
      }
      return
    }

    // === RALLY フェーズ ===
    this.stepPlayerEntity(this.localPlayer, dt, true)
    if (this.config.mode === 'CPU') {
      this.stepCpuInRally(dt)
    }

    // 自キャラのチャージ＆スイング／ダイブ判定
    this.processLocalPlayerRallyAction(dt)

    // ボール物理更新
    const event = stepBall(this.ball, dt, this.config.courtId)
    if (event.type === 'BOUNCE_IN') {
      sound.playBounce(event.courtId)
    } else if (event.type === 'NET') {
      sound.playNet()
      if (this.ball.isServe) {
        this.handleServeFault(event.hitter, 'NET!')
      } else if (this.config.mode === 'CPU' || this.config.myRole === 'P1') {
        const winner: PlayerRole = event.hitter === 'P1' ? 'P2' : 'P1'
        this.resolvePoint(winner, 'NET!', 'ネットに引っかかった')
      }
    } else if (event.type === 'OUT') {
      sound.playFault()
      if (event.isServe) {
        this.handleServeFault(event.hitter, 'FAULT!')
      } else if (this.config.mode === 'CPU' || this.config.myRole === 'P1') {
        const winner: PlayerRole = event.hitter === 'P1' ? 'P2' : 'P1'
        this.resolvePoint(winner, 'OUT!', 'ラインを割った')
      }
    } else if (event.type === 'DOUBLE_BOUNCE') {
      if (this.config.mode === 'CPU') {
        const winner: PlayerRole = event.loser === 'P1' ? 'P2' : 'P1'
        this.resolvePoint(winner, 'POINT!', '2バウンド決着')
      } else if (this.config.myRole === 'P1') {
        // P2側での2バウンドは通信遅延分の猶予(0.13s)を置いてから確定
        if (event.loser === 'P2') {
          this.pendingDoubleBounceTimer = 0.13
          this.pendingDoubleBounceLoser = 'P2'
        } else {
          this.resolvePoint('P2', 'POINT!', '2バウンド決着')
        }
      }
    }

    if (this.pendingDoubleBounceTimer >= 0) {
      this.pendingDoubleBounceTimer -= dt
      if (this.pendingDoubleBounceTimer <= 0 && this.pendingDoubleBounceLoser) {
        const loser = this.pendingDoubleBounceLoser
        this.pendingDoubleBounceTimer = -1
        this.pendingDoubleBounceLoser = null
        this.resolvePoint(loser === 'P1' ? 'P2' : 'P1', 'POINT!', '2バウンド決着')
      }
    }
  }

  private stepPlayerEntity(player: PlayerEntity, dt: number, isControlledLocally: boolean): void {
    if (player.swingTimer > 0) {
      player.swingTimer = Math.max(0, player.swingTimer - dt)
    }

    if (player.isDiving) {
      player.diveTimer -= dt
      const diveSpeed = 7.6
      player.x += player.diveDirX * diveSpeed * dt
      player.y += player.diveDirY * diveSpeed * dt
      player.x = clamp(player.x, -SINGLES_HALF_WIDTH - 2.2, SINGLES_HALF_WIDTH + 2.2)
      player.y =
        player.role === 'P1'
          ? clamp(player.y, -14.2, -0.8)
          : clamp(player.y, 0.8, 14.2)

      if (player.diveTimer <= 0) {
        player.isDiving = false
      }
      return
    }

    if (player.stunTimer > 0) {
      player.stunTimer = Math.max(0, player.stunTimer - dt)
      player.vx = 0
      player.vy = 0
      return
    }

    if (!isControlledLocally) return

    // チャージ時間更新
    if (player.isCharging) {
      const char = CHARACTERS[player.characterId]
      const prevLv = player.chargeLv
      player.chargeHoldTime += dt
      const eff = player.chargeHoldTime * char.chargeSpeed
      player.chargeLv = eff >= CHARGE_LV2_TIME ? 2 : eff >= CHARGE_LV1_TIME ? 1 : 0
      if (player.chargeLv > prevLv && (player.chargeLv === 1 || player.chargeLv === 2)) {
        if (player.role === this.config.myRole) {
          sound.playChargeLevel(player.chargeLv)
        }
      }
    }

    // オート移動ターゲット算出
    const sideSign = player.role === 'P1' ? -1 : 1
    let goalX = 0
    let goalY = sideSign * 11.4

    if (this.ball.active && !this.ball.dead && this.ball.hitter !== player.role) {
      const intercept = predictBallIntercept(this.ball, player.role, this.config.courtId)
      goalX = intercept.x
      goalY = intercept.y
    } else {
      // 自分の打球後はベースライン中央寄りへ自動復帰
      goalX = clamp(player.x * 0.25, -1.6, 1.6)
      goalY = sideSign * 11.4
    }

    const dx = goalX - player.x
    const dy = goalY - player.y
    const dist = Math.hypot(dx, dy)

    const char = CHARACTERS[player.characterId]
    // 重要：チャージ中は移動速度が通常の35%に低下する
    const maxSpeed = BASE_MOVE_SPEED * char.speed * (player.isCharging ? CHARGE_MOVE_MULT : 1.0)

    if (dist > 0.04) {
      const stepDist = Math.min(dist, maxSpeed * dt)
      player.vx = (dx / dist) * (stepDist / dt)
      player.vy = (dy / dist) * (stepDist / dt)
      player.x += (dx / dist) * stepDist
      player.y += (dy / dist) * stepDist
    } else {
      player.vx = 0
      player.vy = 0
    }
  }

  private stepCpuInRally(dt: number): void {
    const cpuP = this.p2
    const dec = this.cpu.decideRally(cpuP, this.p1, this.ball)

    if (!cpuP.isDiving && cpuP.stunTimer <= 0 && this.ball.active && !this.ball.dead && this.ball.hitter !== 'P2') {
      if (dec.wantCharge && !cpuP.isCharging) {
        cpuP.isCharging = true
        cpuP.chargeHoldTime = 0
        cpuP.chargeLv = 0
        cpuP.pendingShotType = dec.shotType
      } else if (!dec.wantCharge && cpuP.isCharging) {
        cpuP.pendingShotType = dec.shotType
      }
    } else {
      cpuP.isCharging = false
      cpuP.chargeHoldTime = 0
      cpuP.chargeLv = 0
    }

    this.stepPlayerEntity(cpuP, dt, true)

    // CPUの打球／ダイブ判定
    if (this.ball.active && !this.ball.dead && this.ball.hitter !== 'P2' && !cpuP.isDiving && cpuP.stunTimer <= 0) {
      this.checkAutoHitOrDive(cpuP, dec.shotType, dec.aim, true)
    }
  }

  private processLocalPlayerRallyAction(_dt: number): void {
    const me = this.localPlayer
    if (!this.ball.active || this.ball.dead || this.ball.hitter === me.role) return
    if (me.isDiving || me.stunTimer > 0) return

    const worldAim = this.getWorldAim()

    // ボタン押下中・チャージ中の場合は打点到達で自動ヒット、または押しっぱなしでない場合もダイブ範囲なら飛びつく
    if (this.isButtonHeld || me.isCharging) {
      this.checkAutoHitOrDive(me, me.pendingShotType, worldAim, true)
    } else {
      // ボタン未押下でも、球が抜ける直前にダイブ範囲内なら緊急オートダイブ
      this.checkAutoHitOrDive(me, 'topspin', worldAim, false)
    }
  }

  private tryPlayerSwing(player: PlayerEntity, shotType: ShotType, allowDive: boolean): boolean {
    if (!this.ball.active || this.ball.dead || this.ball.hitter === player.role) return false
    if (player.isDiving || player.stunTimer > 0) return false

    const char = CHARACTERS[player.characterId]
    const swingReach = BASE_SWING_REACH * char.reach
    const diveReach = BASE_DIVE_REACH * char.reach
    const dist = Math.hypot(this.ball.x - player.x, this.ball.y - player.y)
    const worldAim = this.getWorldAim()

    // スマッシュ可能条件
    const canSmash =
      this.ball.isChanceBall &&
      this.ball.bounces === 0 &&
      dist <= swingReach + 0.55 &&
      this.ball.z >= 1.35 &&
      this.ball.z <= 2.95

    if (canSmash) {
      this.executeHit(player, 'smash', player.chargeLv, worldAim, false, true)
      return true
    }

    if (dist <= swingReach && this.ball.z <= 2.35) {
      this.executeHit(player, shotType, player.chargeLv, worldAim, false, false)
      return true
    }

    if (allowDive && dist > swingReach && dist <= diveReach && this.ball.z <= 1.95 && this.ball.bounces >= 1) {
      this.executeHit(player, 'topspin', 0, worldAim, true, false)
      return true
    }

    return false
  }

  private checkAutoHitOrDive(
    player: PlayerEntity,
    shotType: ShotType,
    worldAim: AimDir,
    wantsHit: boolean,
  ): void {
    const char = CHARACTERS[player.characterId]
    const swingReach = BASE_SWING_REACH * char.reach
    const diveReach = BASE_DIVE_REACH * char.reach
    const dist = Math.hypot(this.ball.x - player.x, this.ball.y - player.y)
    const sideSign = player.role === 'P1' ? -1 : 1
    const ballMovingPast =
      (player.role === 'P1' && this.ball.vy < 0 && this.ball.y <= player.y + 0.25) ||
      (player.role === 'P2' && this.ball.vy > 0 && this.ball.y >= player.y - 0.25)

    // スマッシュ判定
    if (
      wantsHit &&
      this.ball.isChanceBall &&
      this.ball.bounces === 0 &&
      dist <= swingReach + 0.5 &&
      this.ball.z >= 1.4 &&
      this.ball.z <= 2.85
    ) {
      this.executeHit(player, 'smash', player.chargeLv, worldAim, false, true)
      return
    }

    // 通常打球判定：バウンド後で高さが良いか、打点を通過する瞬間
    if (wantsHit && dist <= swingReach && this.ball.z <= 2.2) {
      const optimalZ = this.ball.bounces >= 1 ? this.ball.z >= 0.25 && this.ball.z <= 1.5 : this.ball.z <= 1.75
      if (optimalZ || ballMovingPast) {
        this.executeHit(player, shotType, player.chargeLv, worldAim, false, false)
        return
      }
    }

    // ダイブ（飛びつき）判定：通常範囲外〜ダイブ範囲内で2バウンド直前／後方へ抜ける瞬間
    if (
      dist > swingReach &&
      dist <= diveReach &&
      this.ball.bounces === 1 &&
      this.ball.z <= 1.15 &&
      (ballMovingPast || (this.ball.vz < 0 && this.ball.z <= 0.42)) &&
      this.ball.y * sideSign > 0.5
    ) {
      this.executeHit(player, 'topspin', 0, worldAim, true, false)
    }
  }

  private executeHit(
    player: PlayerEntity,
    shotType: ShotType,
    chargeLv: 0 | 1 | 2,
    worldAim: AimDir,
    isDive: boolean,
    isSmash: boolean,
  ): void {
    const startPos = {
      x: isDive ? (player.x + this.ball.x) * 0.5 : this.ball.x,
      y: isDive ? (player.y + this.ball.y) * 0.5 : this.ball.y,
      z: clamp(this.ball.z, 0.35, 2.5),
    }

    const effectiveShot: ShotType = isSmash ? 'smash' : isDive ? 'topspin' : shotType
    const effectiveCharge: 0 | 1 | 2 = isDive ? 0 : chargeLv

    const traj = computeShotTrajectory({
      hitter: player.role,
      characterId: player.characterId,
      courtId: this.config.courtId,
      startPos,
      shotType: effectiveShot,
      chargeLv: effectiveCharge,
      worldAim,
      isDive,
      isSmash,
      isServe: false,
      isNiceServe: false,
      serveSide: getServeSide(this.score),
    })

    this.hitSeq += 1
    this.ball = createBallFromTrajectory(
      {
        hitter: player.role,
        characterId: player.characterId,
        courtId: this.config.courtId,
        startPos,
        shotType: effectiveShot,
        chargeLv: effectiveCharge,
        worldAim,
        isDive,
        isSmash,
        isServe: false,
        isNiceServe: false,
        serveSide: getServeSide(this.score),
      },
      traj,
      this.hitSeq,
    )

    // プレイヤーアニメーション更新
    player.swingHand = this.ball.x >= player.x ? 'FORE' : 'BACK'
    player.swingDuration = isDive ? 0.32 : 0.24
    player.swingTimer = player.swingDuration
    player.isCharging = false
    player.chargeHoldTime = 0
    player.chargeLv = 0

    if (isDive) {
      const dx = this.ball.x - player.x
      const dy = this.ball.y - player.y
      const len = Math.max(0.01, Math.hypot(dx, dy))
      player.isDiving = true
      player.diveDuration = 0.28
      player.diveTimer = 0.28
      player.diveDirX = dx / len
      player.diveDirY = dy / len
      player.stunTimer = DIVE_STUN_DURATION
    }

    this.spawnHitParticles(startPos.x, startPos.y, startPos.z, effectiveShot, effectiveCharge, isSmash)
    sound.playHit(effectiveCharge, effectiveShot, isDive, false)

    if (isSmash) {
      this.showBanner('SMASH!', undefined, '#ffd700', 0.85)
      this.shakeIntensity = 0.85
      this.hitstopTimer = SMASH_HITSTOP
    } else if (effectiveCharge === 2) {
      this.shakeIntensity = 0.55
      this.hitstopTimer = LV2_HITSTOP
    }

    // オンラインなら自クライアント権威で即座に相手へ送信
    if (this.config.mode === 'ONLINE' && this.network && player.role === this.config.myRole) {
      this.network.sendShot({
        seq: this.hitSeq,
        hitter: player.role,
        shotType: effectiveShot,
        chargeLv: effectiveCharge,
        aim: worldAim,
        startPos,
        targetPos: traj.targetPos,
        flightTime: traj.flightTime,
        gravity: traj.gravity,
        curveAcc: traj.curveAcc,
        isDive,
        isSmash,
        isServe: false,
        isNiceServe: false,
        isChanceBall: traj.isChanceBall,
        starX: traj.starX,
        starY: traj.starY,
        starTime: traj.starTime,
        serveSide: getServeSide(this.score),
        serveFaultType: 'NONE',
      })
    }
  }

  // --- サーブ制御 ---
  private setupServePositions(): void {
    const side = getServeSide(this.score)
    const serverRole = this.score.server
    const serveX = side === 'DEUCE' ? (serverRole === 'P1' ? 1.5 : -1.5) : serverRole === 'P1' ? -1.5 : 1.5
    const recvX = -serveX

    this.p1.x = serverRole === 'P1' ? serveX : recvX
    this.p1.y = -11.9
    this.p2.x = serverRole === 'P2' ? serveX : recvX
    this.p2.y = 11.9

    for (const p of [this.p1, this.p2]) {
      p.vx = 0
      p.vy = 0
      p.isCharging = false
      p.chargeHoldTime = 0
      p.chargeLv = 0
      p.isDiving = false
      p.diveTimer = 0
      p.stunTimer = 0
      p.swingTimer = 0
      p.tossTimer = 0
      p.tossHeight = 0
      p.netTargetX = p.x
      p.netTargetY = p.y
    }

    this.ball = createEmptyBall()
    if (this.config.mode === 'CPU' && serverRole === 'P2') {
      this.cpu.resetServePlan()
    }
  }

  private startServeToss(server: PlayerEntity): void {
    this.phase = 'SERVE_TOSS'
    server.tossTimer = 0
    server.tossHeight = 1.3
  }

  private executePlayerServeSwing(server: PlayerEntity): void {
    const t = server.tossTimer
    let isNice = false
    let fault: ServeFaultType = 'NONE'

    if (t >= 0.62 && t <= 0.83) {
      isNice = true
    } else if (t < 0.43) {
      fault = 'NET'
    } else if (t > 0.98) {
      fault = 'LONG'
    }

    const worldAim = this.getWorldAim()
    this.launchServe(server, isNice, fault, worldAim)
  }

  private launchServe(
    server: PlayerEntity,
    isNice: boolean,
    fault: ServeFaultType,
    worldAim: AimDir,
  ): void {
    const serveSide = getServeSide(this.score)
    const startPos = {
      x: server.x + (server.role === 'P1' ? 0.22 : -0.22),
      y: server.y + (server.role === 'P1' ? 0.35 : -0.35),
      z: clamp(server.tossHeight + 0.55, 1.8, 2.75),
    }

    const shotType: ShotType = isNice ? 'flat' : 'topspin'
    const chargeLv: 0 | 1 | 2 = isNice ? 2 : 0

    const traj = computeShotTrajectory({
      hitter: server.role,
      characterId: server.characterId,
      courtId: this.config.courtId,
      startPos,
      shotType,
      chargeLv,
      worldAim,
      isDive: false,
      isSmash: false,
      isServe: true,
      isNiceServe: isNice,
      serveSide,
      serveFaultType: fault,
    })

    this.hitSeq += 1
    this.ball = createBallFromTrajectory(
      {
        hitter: server.role,
        characterId: server.characterId,
        courtId: this.config.courtId,
        startPos,
        shotType,
        chargeLv,
        worldAim,
        isDive: false,
        isSmash: false,
        isServe: true,
        isNiceServe: isNice,
        serveSide,
        serveFaultType: fault,
      },
      traj,
      this.hitSeq,
    )

    server.tossTimer = 0
    server.tossHeight = 0
    server.swingDuration = 0.25
    server.swingTimer = 0.25
    server.swingHand = 'FORE'
    this.phase = 'RALLY'

    this.spawnHitParticles(startPos.x, startPos.y, startPos.z, shotType, chargeLv, isNice)
    sound.playHit(chargeLv, shotType, false, isNice)

    if (isNice) {
      this.showBanner('NICE SERVE!', undefined, '#e879f9', 0.95)
      this.shakeIntensity = 0.45
    }

    if (this.config.mode === 'ONLINE' && this.network && server.role === this.config.myRole) {
      this.network.sendShot({
        seq: this.hitSeq,
        hitter: server.role,
        shotType,
        chargeLv,
        aim: worldAim,
        startPos,
        targetPos: traj.targetPos,
        flightTime: traj.flightTime,
        gravity: traj.gravity,
        curveAcc: traj.curveAcc,
        isDive: false,
        isSmash: false,
        isServe: true,
        isNiceServe: isNice,
        isChanceBall: false,
        starX: traj.starX,
        starY: traj.starY,
        starTime: 0,
        serveSide,
        serveFaultType: fault,
      })
    }
  }

  private handleServeFault(serverRole: PlayerRole, label: string): void {
    // ホストまたはCPUモードが判定
    if (this.config.mode === 'ONLINE' && this.config.myRole !== 'P1') return

    this.score.faults += 1
    if (this.score.faults >= 2) {
      const winner: PlayerRole = serverRole === 'P1' ? 'P2' : 'P1'
      this.resolvePoint(winner, 'DOUBLE FAULT!', '2連続フォルト')
      return
    }

    // 1stフォルト：やり直し
    this.pointSeq += 1
    this.phase = 'POINT_OVER'
    this.phaseTimer = 1.15
    this.showBanner(label, 'セカンドサーブ', '#fbbf24', 1.1)

    if (this.config.mode === 'ONLINE' && this.network) {
      this.network.sendServeStart({
        seq: this.pointSeq,
        score: this.score,
        bannerText: label,
        bannerColor: '#fbbf24',
      })
    }
    this.emitSnapshot()
  }

  private resolvePoint(winner: PlayerRole, reasonText: string, reasonSub?: string): void {
    if (this.phase === 'POINT_OVER' || this.phase === 'MATCH_OVER') return
    this.pendingDoubleBounceTimer = -1
    this.pendingDoubleBounceLoser = null

    const result = awardPoint(this.score, winner)
    this.score = result.nextScore
    this.pointSeq += 1
    const matchOver = result.matchWonBy !== null
    this.phase = matchOver ? 'MATCH_OVER' : 'POINT_OVER'
    this.phaseTimer = matchOver ? 999 : 1.75

    const iWon = winner === this.config.myRole
    if (matchOver) {
      sound.playGameSet(iWon)
      this.showBanner('GAME SET!', iWon ? 'WIN!' : 'LOSE...', iWon ? '#fde047' : '#94a3b8', 3.5)
    } else {
      sound.playPoint(iWon)
      const displayBanner = result.specialBanner ?? reasonText
      const displaySub = result.specialBanner ? reasonText : reasonSub
      this.showBanner(displayBanner, displaySub, iWon ? '#38bdf8' : '#fb7185', 1.45)
    }

    if (this.config.mode === 'ONLINE' && this.network && this.config.myRole === 'P1') {
      this.network.sendPointResult({
        seq: this.pointSeq,
        winner,
        reasonText: result.specialBanner ?? reasonText,
        reasonSub: result.specialBanner ? reasonText : reasonSub,
        score: this.score,
        matchOver,
      })
    }

    this.emitSnapshot()
  }

  private startNextServe(bannerText?: string, bannerColor?: string): void {
    this.phase = 'SERVE_WAIT'
    this.setupServePositions()
    if (bannerText) {
      this.showBanner(bannerText, 'セカンドサーブ', bannerColor ?? '#fbbf24', 1.0)
    }
    this.emitSnapshot()
  }

  // --- エフェクト & 描画 ---
  private showBanner(text: string, subText: string | undefined, color: string, duration: number): void {
    this.banner = { text, subText, color, timer: duration, duration }
  }

  private spawnHitParticles(
    x: number,
    y: number,
    z: number,
    shotType: ShotType,
    chargeLv: 0 | 1 | 2,
    isStrong: boolean,
  ): void {
    const count = isStrong ? 18 : chargeLv === 2 ? 14 : chargeLv === 1 ? 9 : 5
    const baseColor = SHOT_PARAMS[shotType].color
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2
      const spd = 1.5 + Math.random() * (isStrong ? 5.5 : 3.2)
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.0 + Math.random() * 3.5,
        color: isStrong && i % 2 === 0 ? '#ffd700' : baseColor,
        size: isStrong ? 0.09 : 0.06,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
      })
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      if (p.life <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      p.vz -= 12 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z = Math.max(0, p.z + p.vz * dt)
    }
  }

  private renderFrame(): void {
    const canvas = this.canvas
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const rect = canvas.getBoundingClientRect()
    const targetW = Math.max(1, Math.round(rect.width * dpr))
    const targetH = Math.max(1, Math.round(rect.height * dpr))

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    ctx.save()
    ctx.scale(dpr, dpr)
    this.renderer.render(ctx, rect.width, rect.height, {
      courtId: this.config.courtId,
      flipCamera: this.flipCamera,
      phase: this.phase,
      p1: this.p1,
      p2: this.p2,
      ball: this.ball,
      particles: this.particles,
      banner: this.banner,
      shakeIntensity: this.shakeIntensity,
      time: this.simTime,
      localRole: this.config.myRole,
    })
    ctx.restore()
  }

  private emitSnapshot(): void {
    let serveHint: string | null = null
    if (this.phase === 'SERVE_WAIT') {
      serveHint =
        this.score.server === this.config.myRole
          ? 'A / B / Space でサーブトス！'
          : '相手のサーブを待っています...'
    } else if (this.phase === 'SERVE_TOSS' && this.score.server === this.config.myRole) {
      serveHint = '頂点（紫ゾーン）でショット！左右キーで打ち分け'
    }

    this.onSnapshot({
      phase: this.phase,
      score: { ...this.score },
      p1Char: this.config.p1Char,
      p2Char: this.config.p2Char,
      courtId: this.config.courtId,
      myRole: this.config.myRole,
      mode: this.config.mode,
      bannerText: this.banner?.text ?? null,
      serveHint,
      p1ChargeLv: this.p1.chargeLv,
      p2ChargeLv: this.p2.chargeLv,
    })
  }
}
