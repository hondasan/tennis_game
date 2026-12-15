import { CharacterId, CharacterSpec, CourtId, CourtSpec, ShotParam, ShotType } from './types'

export const COURT_HALF_WIDTH = 4.5
export const SINGLES_HALF_WIDTH = 4.11
export const COURT_HALF_LENGTH = 12.0
export const SERVICE_LINE_Y = 6.4
export const NET_HEIGHT = 0.95

export const BASE_MOVE_SPEED = 6.2
export const CHARGE_MOVE_MULT = 0.35
export const BASE_SWING_REACH = 1.2
export const BASE_DIVE_REACH = 2.4
export const DIVE_STUN_DURATION = 0.45

export const CHARGE_LV1_TIME = 0.25
export const CHARGE_LV2_TIME = 0.60
export const CHARGE_SPEED_MULT: readonly [number, number, number] = [1.0, 1.15, 1.35]

export const LV2_HITSTOP = 0.04
export const SMASH_HITSTOP = 0.055

export const COMBO_WINDOW = 0.25
export const SIMUL_WINDOW = 0.08
export const AIM_BUFFER_WINDOW = 0.15

export const FIXED_DT = 1 / 60

export const CHARACTERS: Record<CharacterId, CharacterSpec> = {
  allround: {
    id: 'allround',
    name: 'オールラウンド',
    shortName: 'オール',
    color: '#e53935',
    accentColor: '#ffffff',
    skinColor: '#ffcc99',
    speed: 1.0,
    shotSpeed: 1.0,
    angle: 1.0,
    curve: 1.0,
    chargeSpeed: 1.0,
    reach: 1.0,
    description: 'クセがなく万能な基準タイプ',
  },
  power: {
    id: 'power',
    name: 'パワー',
    shortName: 'パワー',
    color: '#fb8c00',
    accentColor: '#3e2723',
    skinColor: '#ffca88',
    speed: 0.86,
    shotSpeed: 1.18,
    angle: 0.92,
    curve: 0.9,
    chargeSpeed: 1.05,
    reach: 1.05,
    description: '強打・フラットが強烈だが足が遅い',
  },
  speed: {
    id: 'speed',
    name: 'スピード',
    shortName: 'スピード',
    color: '#1e88e5',
    accentColor: '#ffeb3b',
    skinColor: '#ffd2a6',
    speed: 1.2,
    shotSpeed: 0.88,
    angle: 0.98,
    curve: 0.95,
    chargeSpeed: 1.0,
    reach: 1.0,
    description: '圧倒的な守備範囲でドロップにも強い',
  },
  technique: {
    id: 'technique',
    name: 'テクニック',
    shortName: 'テク',
    color: '#43a047',
    accentColor: '#fff59d',
    skinColor: '#ffd4ac',
    speed: 0.98,
    shotSpeed: 0.95,
    angle: 1.18,
    curve: 1.05,
    chargeSpeed: 1.15,
    reach: 0.98,
    description: 'チャージが速く鋭角コース狙いが得意',
  },
  tricky: {
    id: 'tricky',
    name: 'トリッキー',
    shortName: 'トリック',
    color: '#8e24aa',
    accentColor: '#ffeb3b',
    skinColor: '#f8c8a0',
    speed: 0.96,
    shotSpeed: 0.92,
    angle: 1.05,
    curve: 1.35,
    chargeSpeed: 1.05,
    reach: 1.02,
    description: 'スライス／スピンの曲がりが大きく読みにくい',
  },
}

export const CHARACTER_LIST: CharacterSpec[] = [
  CHARACTERS.allround,
  CHARACTERS.power,
  CHARACTERS.speed,
  CHARACTERS.technique,
  CHARACTERS.tricky,
]

export const COURTS: Record<CourtId, CourtSpec> = {
  hard: {
    id: 'hard',
    name: 'ハード',
    bounceSpeedMult: 1.0,
    bounceHeightMult: 1.0,
    surfaceColor: '#1e5aa8',
    surfaceAltColor: '#194d91',
    apronColor: '#256c47',
    lineColor: '#f8fafc',
    description: '標準バランス。全タイプが力を発揮しやすい',
  },
  clay: {
    id: 'clay',
    name: 'クレー',
    bounceSpeedMult: 0.85,
    bounceHeightMult: 1.15,
    surfaceColor: '#c45a33',
    surfaceAltColor: '#b34f2b',
    apronColor: '#8d3a1f',
    lineColor: '#f5efe6',
    description: '球足が遅く高く弾む。ロングラリー向き',
  },
  grass: {
    id: 'grass',
    name: 'グラス',
    bounceSpeedMult: 1.14,
    bounceHeightMult: 0.82,
    surfaceColor: '#2f8a3c',
    surfaceAltColor: '#257331',
    apronColor: '#1c5925',
    lineColor: '#ffffff',
    description: '低く速く滑る。サーブ・フラットが強力',
  },
}

export const COURT_LIST: CourtSpec[] = [COURTS.hard, COURTS.clay, COURTS.grass]

export const SHOT_PARAMS: Record<ShotType, ShotParam> = {
  topspin: {
    id: 'topspin',
    label: 'トップスピン',
    color: '#ff3b30',
    bounceVyMult: 1.1,
    bounceRestitution: 0.85,
  },
  slice: {
    id: 'slice',
    label: 'スライス',
    color: '#007aff',
    bounceVyMult: 0.78,
    bounceRestitution: 0.55,
  },
  flat: {
    id: 'flat',
    label: 'フラット',
    color: '#af52de',
    bounceVyMult: 0.95,
    bounceRestitution: 0.72,
  },
  lob: {
    id: 'lob',
    label: 'ロブ',
    color: '#ffcc00',
    bounceVyMult: 0.82,
    bounceRestitution: 0.78,
  },
  drop: {
    id: 'drop',
    label: 'ドロップ',
    color: '#5ac8fa',
    bounceVyMult: 0.5,
    bounceRestitution: 0.35,
  },
  smash: {
    id: 'smash',
    label: 'スマッシュ',
    color: '#ffd700',
    bounceVyMult: 1.15,
    bounceRestitution: 0.88,
  },
}

export const FORMAT_LABELS: Record<'tiebreak' | 'games2' | 'set6', string> = {
  tiebreak: 'タイブレーク (7点先取)',
  games2: '2ゲーム先取 (標準)',
  set6: '1セット (6ゲーム先取)',
}
