export type PlayerRole = 'P1' | 'P2'
export type GameMode = 'CPU' | 'ONLINE'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type MatchFormat = 'tiebreak' | 'games2' | 'set6'
export type CharacterId = 'allround' | 'power' | 'speed' | 'technique' | 'tricky'
export type CourtId = 'hard' | 'clay' | 'grass'
export type ShotType = 'topspin' | 'slice' | 'flat' | 'lob' | 'drop' | 'smash'

export type MatchPhase = 'SERVE_WAIT' | 'SERVE_TOSS' | 'RALLY' | 'POINT_OVER' | 'MATCH_OVER'

export type AimDir = -1 | 0 | 1

export type ServeFaultType = 'NONE' | 'LONG' | 'NET'

export interface CharacterSpec {
  id: CharacterId
  name: string
  shortName: string
  color: string
  accentColor: string
  skinColor: string
  speed: number
  shotSpeed: number
  angle: number
  curve: number
  chargeSpeed: number
  reach: number
  description: string
}

export interface CourtSpec {
  id: CourtId
  name: string
  bounceSpeedMult: number
  bounceHeightMult: number
  surfaceColor: string
  surfaceAltColor: string
  apronColor: string
  lineColor: string
  description: string
}

export interface ShotParam {
  id: ShotType
  label: string
  color: string
  bounceVyMult: number
  bounceRestitution: number
}

export type Vec3 = {
  x: number
  y: number
  z: number
}

export interface BallTrailPoint {
  x: number
  y: number
  z: number
  color: string
  age: number
}

export interface BallState {
  active: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  gravity: number
  curveAcc: number
  shotType: ShotType
  chargeLv: 0 | 1 | 2
  hitter: PlayerRole
  bounces: number
  targetX: number
  targetY: number
  flightTime: number
  elapsed: number
  isServe: boolean
  isNiceServe: boolean
  isSmash: boolean
  isDive: boolean
  isChanceBall: boolean
  starX: number
  starY: number
  starTime: number
  serveSide: 'DEUCE' | 'AD'
  hitSeq: number
  trail: BallTrailPoint[]
  dead: boolean
}

export interface PlayerEntity {
  role: PlayerRole
  characterId: CharacterId
  x: number
  y: number
  vx: number
  vy: number
  /** 補間用（オンライン相手） */
  netTargetX: number
  netTargetY: number
  /** チャージ状態 */
  isCharging: boolean
  chargeHoldTime: number
  chargeLv: 0 | 1 | 2
  pendingShotType: ShotType
  /** スイング／ダイブ／硬直アニメ */
  swingTimer: number
  swingDuration: number
  swingHand: 'FORE' | 'BACK'
  isDiving: boolean
  diveTimer: number
  diveDuration: number
  diveDirX: number
  diveDirY: number
  stunTimer: number
  /** サーブトス状態 */
  tossTimer: number
  tossHeight: number
}

export type ScoreState = {
  format: MatchFormat
  p1Games: number
  p2Games: number
  p1Points: number
  p2Points: number
  isTiebreak: boolean
  server: PlayerRole
  faults: number
  winner: PlayerRole | null
  pointNumberInTiebreak: number
}

export type HitTiming = 'JUST' | 'NORMAL' | 'EARLY' | 'LATE'

export interface ImpactRing {
  x: number
  y: number
  z: number
  color: string
  timer: number
  duration: number
}

export interface BannerEvent {
  text: string
  subText?: string
  color: string
  timer: number
  duration: number
}

export interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  color: string
  size: number
  life: number
  maxLife: number
}

export interface GameSnapshot {
  phase: MatchPhase
  score: ScoreState
  p1Char: CharacterId
  p2Char: CharacterId
  courtId: CourtId
  myRole: PlayerRole
  mode: GameMode
  bannerText: string | null
  banner: { text: string; subText?: string; color: string } | null
  serveHint: string | null
  serveGauge: { active: boolean; heightRatio: number; inNiceZone: boolean } | null
  p1ChargeLv: 0 | 1 | 2
  p2ChargeLv: 0 | 1 | 2
  rallyCount: number
  shotFeedback: { text: string; subText?: string; color: string } | null
  inputState: {
    left: boolean
    right: boolean
    btnA: boolean
    btnB: boolean
    btnFlat: boolean
    activeShot: ShotType | null
    isCharging: boolean
    chargeLv: 0 | 1 | 2
  }
}

export interface LobbyState {
  courtId: CourtId
  format: MatchFormat
  p1Char: CharacterId
  p2Char: CharacterId
  p1Ready: boolean
  p2Ready: boolean
  started: boolean
}

export type ShotPacket = {
  seq: number
  hitter: PlayerRole
  shotType: ShotType
  chargeLv: 0 | 1 | 2
  aim: AimDir
  startPos: Vec3
  targetPos: { x: number; y: number }
  flightTime: number
  gravity: number
  curveAcc: number
  isDive: boolean
  isSmash: boolean
  isServe: boolean
  isNiceServe: boolean
  isChanceBall: boolean
  starX: number
  starY: number
  starTime: number
  serveSide: 'DEUCE' | 'AD'
  serveFaultType: ServeFaultType
}

export type PlayerSyncPacket = {
  role: PlayerRole
  x: number
  y: number
  vx: number
  vy: number
  chargeLv: 0 | 1 | 2
  isCharging: boolean
  pendingShotType: ShotType
  swingHand: 'FORE' | 'BACK'
  isDiving: boolean
  diveDirX: number
  diveDirY: number
  stunTimer: number
  swingTimer: number
  tossHeight: number
}

export type PointResultPacket = {
  seq: number
  winner: PlayerRole
  reasonText: string
  reasonSub?: string
  score: ScoreState
  matchOver: boolean
}

export type ServeStartPacket = {
  seq: number
  score: ScoreState
  bannerText?: string
  bannerColor?: string
  isFaultNotice?: boolean
}
