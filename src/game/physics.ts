import {
  CHARACTERS,
  CHARGE_SPEED_MULT,
  COURTS,
  NET_HEIGHT,
  SERVICE_LINE_Y,
  SHOT_PARAMS,
  SINGLES_HALF_WIDTH,
} from './constants'
import {
  AimDir,
  BallState,
  CharacterId,
  CourtId,
  PlayerRole,
  ServeFaultType,
  ShotPacket,
  ShotType,
  Vec3,
} from './types'

export interface TrajectoryInput {
  hitter: PlayerRole
  characterId: CharacterId
  courtId: CourtId
  startPos: Vec3
  shotType: ShotType
  chargeLv: 0 | 1 | 2
  worldAim: AimDir
  isDive: boolean
  isSmash: boolean
  isServe: boolean
  isNiceServe: boolean
  serveSide: 'DEUCE' | 'AD'
  serveFaultType?: ServeFaultType
  timingSpeedMult?: number
  timingAngleMult?: number
}

export interface ComputedTrajectory {
  targetPos: { x: number; y: number }
  flightTime: number
  gravity: number
  curveAcc: number
  vx: number
  vy: number
  vz: number
  isChanceBall: boolean
  starX: number
  starY: number
  starTime: number
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function getServeBoxSignX(hitter: PlayerRole, serveSide: 'DEUCE' | 'AD'): 1 | -1 {
  // P1 DEUCE stands at x=+1.5 (right) -> diagonal left box (-1)
  // P1 AD    stands at x=-1.5 (left)  -> diagonal right box (+1)
  // P2 DEUCE stands at x=-1.5 (left)  -> diagonal right box (+1)
  // P2 AD    stands at x=+1.5 (right) -> diagonal left box (-1)
  if (hitter === 'P1') {
    return serveSide === 'DEUCE' ? -1 : 1
  }
  return serveSide === 'DEUCE' ? 1 : -1
}

export function computeShotTrajectory(input: TrajectoryInput): ComputedTrajectory {
  const char = CHARACTERS[input.characterId]
  const oppDir = input.hitter === 'P1' ? 1 : -1 // P1 hits toward +y, P2 hits toward -y
  const chargeMult = CHARGE_SPEED_MULT[input.chargeLv]
  const serveFaultType: ServeFaultType = input.serveFaultType ?? 'NONE'
  const timingSpeedMult = input.timingSpeedMult ?? 1.0
  const timingAngleMult = input.timingAngleMult ?? 1.0

  // 1. Determine target (tx, ty)
  let tx = 0
  let ty = oppDir * 8.5

  if (input.isServe) {
    const boxSignX = getServeBoxSignX(input.hitter, input.serveSide)
    // worldAim: -1 = left, 0 = center of box, +1 = right
    const boxCenterX = boxSignX * 2.05
    const spreadX = 1.45 * char.angle
    tx = clamp(boxCenterX + input.worldAim * spreadX, boxSignX > 0 ? 0.35 : -3.85, boxSignX > 0 ? 3.85 : -0.35)

    if (serveFaultType === 'LONG') {
      ty = oppDir * 7.65
    } else if (serveFaultType === 'NET') {
      ty = oppDir * 2.2
    } else {
      ty = oppDir * (input.isNiceServe ? 5.65 : 5.05)
    }
  } else if (input.isDive) {
    // ダイブ返球は打ち分け精度が大きく低下し、甘いチャンスボールになる
    tx = clamp(input.worldAim * 1.15, -2.1, 2.1)
    ty = oppDir * 5.3
  } else if (input.isSmash) {
    const maxW = (SINGLES_HALF_WIDTH - 0.24) * Math.min(1.06, 0.92 + 0.08 * char.angle)
    tx = input.worldAim === 0 ? 0 : input.worldAim * clamp(maxW, 2.5, SINGLES_HALF_WIDTH - 0.14)
    ty = oppDir * 7.4
  } else if (input.shotType === 'drop') {
    const netDist = Math.abs(input.startPos.y)
    const angleBonus = (netDist < 7 ? 1.0 : 0.85) * char.angle * timingAngleMult
    tx = input.worldAim * clamp(2.85 * angleBonus, 1.3, SINGLES_HALF_WIDTH - 0.35)
    ty = oppDir * (1.75 + (input.chargeLv === 0 ? 0.6 : input.chargeLv === 1 ? 0.3 : 0.0))
  } else if (input.shotType === 'lob') {
    tx = input.worldAim * clamp(2.7 * char.angle * timingAngleMult, 1.3, SINGLES_HALF_WIDTH - 0.35)
    ty = oppDir * (10.5 + input.chargeLv * 0.32)
  } else {
    // topspin / slice / flat
    const netProximity = clamp((13 - Math.abs(input.startPos.y)) / 10, 0, 1)
    const chargeAngleBonus = input.chargeLv === 2 ? 1.07 : input.chargeLv === 1 ? 1.02 : 0.92
    const maxLat = clamp(
      (SINGLES_HALF_WIDTH - 0.35) * (0.86 + 0.12 * char.angle) * chargeAngleBonus * timingAngleMult +
        netProximity * 0.15,
      1.8,
      SINGLES_HALF_WIDTH - 0.14,
    )
    tx =
      input.worldAim === 0
        ? Math.abs(input.startPos.x) > 2.2
          ? -Math.sign(input.startPos.x) * 0.8
          : 0
        : input.worldAim * maxLat

    if (input.shotType === 'flat') {
      ty = oppDir * (9.9 + input.chargeLv * 0.65)
    } else if (input.shotType === 'slice') {
      ty = oppDir * (8.6 + input.chargeLv * 0.5)
    } else {
      // topspin
      ty = oppDir * (9.2 + input.chargeLv * 0.6)
    }
  }

  // 2. Determine flight time T and gravity
  const dist = Math.hypot(tx - input.startPos.x, ty - input.startPos.y)
  let baseSpeed = 19.0
  let gravity = 19.5

  if (input.isServe) {
    baseSpeed = input.isNiceServe ? 33.5 : 24.5
    gravity = input.isNiceServe ? 16.0 : 18.0
  } else if (input.isDive) {
    baseSpeed = 10.6
    gravity = 16.5
  } else if (input.isSmash) {
    baseSpeed = 34.0 * chargeMult
    gravity = 14.0
  } else {
    switch (input.shotType) {
      case 'topspin':
        baseSpeed = 19.2 * chargeMult
        gravity = 21.0
        break
      case 'slice':
        baseSpeed = 17.5 * chargeMult
        gravity = 15.5
        break
      case 'flat':
        baseSpeed = 27.5 * chargeMult
        gravity = 14.5
        break
      case 'lob':
        baseSpeed = 13.0 * (1 + input.chargeLv * 0.06)
        gravity = 16.5
        break
      case 'drop':
        baseSpeed = 12.2
        gravity = 19.5
        break
      case 'smash':
        baseSpeed = 34.0 * chargeMult
        gravity = 14.0
        break
    }
  }

  const speedScale = input.isDive ? 1.0 : char.shotSpeed * timingSpeedMult
  let T = clamp(dist / (baseSpeed * speedScale), 0.32, 1.85)
  if (input.shotType === 'lob' && !input.isDive && !input.isServe) {
    T = clamp(T * 1.18, 1.12, 1.75)
  } else if (input.shotType === 'drop' && !input.isDive && !input.isServe) {
    T = clamp(T * 0.9, 0.62, 0.92)
  }

  // 3. Determine lateral curveAcc（スライス・トップスピンの曲がりを大幅に強調）
  let curveAcc = 0
  if (!input.isDive && !input.isServe && !input.isSmash) {
    const curveChargeBonus = 1 + input.chargeLv * 0.25
    const aimSign = input.worldAim !== 0 ? input.worldAim : input.startPos.x >= 0 ? -1 : 1
    if (input.shotType === 'slice') {
      curveAcc = aimSign * 6.8 * char.curve * curveChargeBonus
    } else if (input.shotType === 'topspin') {
      curveAcc = aimSign * 2.2 * char.curve * curveChargeBonus
    }
  }

  // 4. Solve velocities & ensure net clearance (unless serveFaultType === 'NET')
  const z0 = input.startPos.z
  const vy = (ty - input.startPos.y) / T
  const vx = (tx - input.startPos.x - 0.5 * curveAcc * T * T) / T

  if (serveFaultType === 'NET') {
    // わざとネットに引っかかる低い弾道にする
    const tNet = clamp(-input.startPos.y / vy, 0.05, T * 0.95)
    gravity = 12.0
    const vzForNet = (0.58 - z0 + 0.5 * gravity * tNet * tNet) / tNet
    return {
      targetPos: { x: tx, y: ty },
      flightTime: T,
      gravity,
      curveAcc,
      vx,
      vy,
      vz: vzForNet,
      isChanceBall: false,
      starX: tx,
      starY: ty,
      starTime: 0,
    }
  }

  // ネット通過時の高さを確認し、必要なら重力を上げて山なりにしネットを越す
  const crossesNet = input.startPos.y * ty < 0
  if (crossesNet && Math.abs(vy) > 0.01) {
    const tNet = -input.startPos.y / vy
    if (tNet > 0 && tNet < T) {
      const minNetClearance =
        input.shotType === 'lob'
          ? NET_HEIGHT + 2.8
          : input.isDive
            ? NET_HEIGHT + 1.15
            : input.shotType === 'flat'
              ? NET_HEIGHT + 0.12
              : NET_HEIGHT + 0.2
      const linearZAtNet = z0 * (1 - tNet / T)
      const neededGravity = (2 * (minNetClearance - linearZAtNet)) / (tNet * (T - tNet))
      if (neededGravity > gravity) {
        gravity = Math.min(neededGravity, 44.0)
      }
    }
  }

  const vz = (0.5 * gravity * T * T - z0) / T

  // 5. Check if this produces a smashable chance ball
  let isChanceBall = false
  let starX = tx
  let starY = ty
  let starTime = 0

  if (!input.isServe && !input.isSmash && (input.isDive || input.shotType === 'lob')) {
    const peakT = vz / gravity
    const peakZ = z0 + vz * peakT - 0.5 * gravity * peakT * peakT
    const smashHeight = 2.05
    if (peakZ >= smashHeight + 0.35 && peakT > 0 && peakT < T) {
      // 落下側で z = smashHeight となる時刻を算出
      const disc = vz * vz - 2 * gravity * (smashHeight - z0)
      if (disc >= 0) {
        const tSmash = (vz + Math.sqrt(disc)) / gravity
        const sy = input.startPos.y + vy * tSmash
        const sx = input.startPos.x + vx * tSmash + 0.5 * curveAcc * tSmash * tSmash
        // ロブ／ダイブ返球がスマッシュ可能高さを通過すれば★マーカーを表示
        if ((input.isDive || Math.abs(sy) < 10.2) && sy * oppDir > 0.8) {
          isChanceBall = true
          starX = sx
          starY = sy
          starTime = tSmash
        }
      }
    }
  }

  return {
    targetPos: { x: tx, y: ty },
    flightTime: T,
    gravity,
    curveAcc,
    vx,
    vy,
    vz,
    isChanceBall,
    starX,
    starY,
    starTime,
  }
}

export function createBallFromTrajectory(
  input: TrajectoryInput,
  traj: ComputedTrajectory,
  seq: number,
): BallState {
  const shotColor = input.isSmash
    ? SHOT_PARAMS.smash.color
    : input.isNiceServe
      ? SHOT_PARAMS.flat.color
      : SHOT_PARAMS[input.shotType].color

  return {
    active: true,
    x: input.startPos.x,
    y: input.startPos.y,
    z: input.startPos.z,
    vx: traj.vx,
    vy: traj.vy,
    vz: traj.vz,
    gravity: traj.gravity,
    curveAcc: traj.curveAcc,
    shotType: input.isSmash ? 'smash' : input.shotType,
    chargeLv: input.chargeLv,
    hitter: input.hitter,
    bounces: 0,
    targetX: traj.targetPos.x,
    targetY: traj.targetPos.y,
    flightTime: traj.flightTime,
    elapsed: 0,
    isServe: input.isServe,
    isNiceServe: input.isNiceServe,
    isSmash: input.isSmash,
    isDive: input.isDive,
    isChanceBall: traj.isChanceBall,
    starX: traj.starX,
    starY: traj.starY,
    starTime: traj.starTime,
    serveSide: input.serveSide,
    hitSeq: seq,
    trail: [{ x: input.startPos.x, y: input.startPos.y, z: input.startPos.z, color: shotColor, age: 0 }],
    dead: false,
  }
}

export function createBallFromPacket(pkt: ShotPacket): BallState {
  const T = Math.max(0.15, pkt.flightTime)
  const vx = (pkt.targetPos.x - pkt.startPos.x - 0.5 * pkt.curveAcc * T * T) / T
  const vy = (pkt.targetPos.y - pkt.startPos.y) / T

  let vz: number
  let gravity = pkt.gravity
  if (pkt.serveFaultType === 'NET') {
    const tNet = clamp(-pkt.startPos.y / vy, 0.05, T * 0.95)
    gravity = 12.0
    vz = (0.58 - pkt.startPos.z + 0.5 * gravity * tNet * tNet) / tNet
  } else {
    vz = (0.5 * gravity * T * T - pkt.startPos.z) / T
  }

  const shotColor = pkt.isSmash
    ? SHOT_PARAMS.smash.color
    : pkt.isNiceServe
      ? SHOT_PARAMS.flat.color
      : SHOT_PARAMS[pkt.shotType].color

  return {
    active: true,
    x: pkt.startPos.x,
    y: pkt.startPos.y,
    z: pkt.startPos.z,
    vx,
    vy,
    vz,
    gravity,
    curveAcc: pkt.curveAcc,
    shotType: pkt.isSmash ? 'smash' : pkt.shotType,
    chargeLv: pkt.chargeLv,
    hitter: pkt.hitter,
    bounces: 0,
    targetX: pkt.targetPos.x,
    targetY: pkt.targetPos.y,
    flightTime: T,
    elapsed: 0,
    isServe: pkt.isServe,
    isNiceServe: pkt.isNiceServe,
    isSmash: pkt.isSmash,
    isDive: pkt.isDive,
    isChanceBall: pkt.isChanceBall,
    starX: pkt.starX,
    starY: pkt.starY,
    starTime: pkt.starTime,
    serveSide: pkt.serveSide,
    hitSeq: pkt.seq,
    trail: [{ x: pkt.startPos.x, y: pkt.startPos.y, z: pkt.startPos.z, color: shotColor, age: 0 }],
    dead: false,
  }
}

export type BallStepEvent =
  | { type: 'NONE' }
  | { type: 'NET'; hitter: PlayerRole }
  | { type: 'BOUNCE_IN'; courtId: CourtId; hitter: PlayerRole }
  | { type: 'OUT'; hitter: PlayerRole; isServe: boolean }
  | { type: 'DOUBLE_BOUNCE'; loser: PlayerRole }

export function isBounceInBounds(ball: BallState): boolean {
  const receiverSide = ball.hitter === 'P1' ? 1 : -1
  // 相手側コートに入っているか
  if (ball.y * receiverSide <= 0) return false

  if (ball.isServe) {
    // 対角サービスボックス内か判定
    const expectedSignX = getServeBoxSignX(ball.hitter, ball.serveSide)
    const absY = Math.abs(ball.y)
    const inX =
      expectedSignX > 0
        ? ball.x >= -0.05 && ball.x <= SINGLES_HALF_WIDTH + 0.05
        : ball.x <= 0.05 && ball.x >= -SINGLES_HALF_WIDTH - 0.05
    return inX && absY <= SERVICE_LINE_Y + 0.06
  }

  return Math.abs(ball.x) <= SINGLES_HALF_WIDTH + 0.06 && Math.abs(ball.y) <= 12.0 + 0.06
}

export function stepBall(ball: BallState, dt: number, courtId: CourtId): BallStepEvent {
  if (!ball.active) return { type: 'NONE' }

  const prevY = ball.y
  const prevX = ball.x

  ball.elapsed += dt
  ball.vx += ball.curveAcc * dt
  ball.vz -= ball.gravity * dt

  ball.x += ball.vx * dt
  ball.y += ball.vy * dt
  ball.z += ball.vz * dt

  // 軌跡更新
  const trailColor = ball.isSmash
    ? SHOT_PARAMS.smash.color
    : ball.isNiceServe
      ? SHOT_PARAMS.flat.color
      : SHOT_PARAMS[ball.shotType].color
  for (let i = ball.trail.length - 1; i >= 0; i--) {
    ball.trail[i].age += dt
    if (ball.trail[i].age > 0.34) {
      ball.trail.splice(i, 1)
    }
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, color: trailColor, age: 0 })

  if (ball.dead) {
    if (ball.z <= 0) {
      ball.z = 0
      ball.vz = Math.abs(ball.vz) * 0.45
      ball.vx *= 0.65
      ball.vy *= 0.65
    }
    return { type: 'NONE' }
  }

  // ネット判定
  if ((prevY < 0 && ball.y >= 0) || (prevY > 0 && ball.y <= 0)) {
    const tFrac = Math.abs(prevY) / (Math.abs(prevY) + Math.abs(ball.y) + 1e-6)
    const xAtNet = prevX + (ball.x - prevX) * tFrac
    if (Math.abs(xAtNet) <= 5.05 && ball.z < NET_HEIGHT) {
      ball.y = prevY < 0 ? -0.05 : 0.05
      ball.vy = -ball.vy * 0.18
      ball.vx *= 0.3
      ball.vz = 1.2
      ball.dead = true
      return { type: 'NET', hitter: ball.hitter }
    }
  }

  // バウンド判定
  if (ball.z <= 0 && ball.vz < 0) {
    ball.z = 0
    ball.bounces += 1
    if (ball.bounces === 1) {
      const court = COURTS[courtId]
      const shotParam = SHOT_PARAMS[ball.shotType]
      ball.vy = ball.vy * shotParam.bounceVyMult * court.bounceSpeedMult
      ball.vz = Math.abs(ball.vz) * shotParam.bounceRestitution * court.bounceHeightMult
      ball.curveAcc *= 0.15
      ball.isChanceBall = false

      if (isBounceInBounds(ball)) {
        return { type: 'BOUNCE_IN', courtId, hitter: ball.hitter }
      }
      ball.dead = true
      return { type: 'OUT', hitter: ball.hitter, isServe: ball.isServe }
    }

    if (ball.bounces >= 2) {
      ball.dead = true
      const receiver: PlayerRole = ball.hitter === 'P1' ? 'P2' : 'P1'
      return { type: 'DOUBLE_BOUNCE', loser: receiver }
    }
  }

  return { type: 'NONE' }
}

/**
 * オート移動が目指すインターセプト座標を予測する
 */
export function predictBallIntercept(
  ball: BallState,
  receiverRole: PlayerRole,
  courtId: CourtId,
): { x: number; y: number } {
  const sideSign = receiverRole === 'P1' ? -1 : 1
  if (!ball.active || ball.dead || ball.hitter === receiverRole) {
    return { x: 0, y: sideSign * 11.4 }
  }

  // チャンスボール（スマッシュ狙い）なら★位置へ向かう
  if (ball.isChanceBall && ball.bounces === 0 && ball.starY * sideSign > 0.8) {
    return {
      x: clamp(ball.starX, -SINGLES_HALF_WIDTH - 0.6, SINGLES_HALF_WIDTH + 0.6),
      y: clamp(ball.starY, sideSign > 0 ? 1.0 : -13.5, sideSign > 0 ? 13.5 : -1.0),
    }
  }

  // 簡易前方シミュレーションで最適な打点を探す
  let sx = ball.x
  let sy = ball.y
  let sz = ball.z
  let svx = ball.vx
  let svy = ball.vy
  let svz = ball.vz
  let sCurve = ball.curveAcc
  let bounces = ball.bounces
  const court = COURTS[courtId]
  const shotParam = SHOT_PARAMS[ball.shotType]
  const step = 1 / 60

  let fallbackX = clamp(ball.targetX, -SINGLES_HALF_WIDTH - 1.2, SINGLES_HALF_WIDTH + 1.2)
  let fallbackY = clamp(ball.targetY + sideSign * 0.8, sideSign > 0 ? 1.2 : -13.6, sideSign > 0 ? 13.6 : -1.2)

  for (let i = 0; i < 150; i++) {
    svx += sCurve * step
    svz -= ball.gravity * step
    sx += svx * step
    sy += svy * step
    sz += svz * step

    if (sz <= 0 && svz < 0) {
      sz = 0
      bounces += 1
      if (bounces === 1) {
        svy = svy * shotParam.bounceVyMult * court.bounceSpeedMult
        svz = Math.abs(svz) * shotParam.bounceRestitution * court.bounceHeightMult
        sCurve *= 0.15
        fallbackX = sx
        fallbackY = sy
        if (ball.shotType === 'drop' || Math.abs(sy) < 5.2) {
          return {
            x: clamp(sx, -SINGLES_HALF_WIDTH - 1.0, SINGLES_HALF_WIDTH + 1.0),
            y: clamp(sy + sideSign * 0.25, sideSign > 0 ? 0.9 : -13.5, sideSign > 0 ? 13.5 : -0.9),
          }
        }
      } else {
        break
      }
    }

    // バウンド後、打ちやすい高さ（0.65〜1.35）でベースライン付近に到達した瞬間を目標に
    if (bounces === 1 && sy * sideSign > 1.2 && sz >= 0.45 && sz <= 1.35) {
      const distFromBaseline = Math.abs(sy)
      if (svz <= 0 || distFromBaseline >= 9.5 || Math.abs(sy) >= 13.0) {
        return {
          x: clamp(sx, -SINGLES_HALF_WIDTH - 1.5, SINGLES_HALF_WIDTH + 1.5),
          y: clamp(sy, sideSign > 0 ? 1.0 : -13.8, sideSign > 0 ? 13.8 : -1.0),
        }
      }
    }
  }

  return {
    x: clamp(fallbackX, -SINGLES_HALF_WIDTH - 1.5, SINGLES_HALF_WIDTH + 1.5),
    y: clamp(fallbackY, sideSign > 0 ? 1.0 : -13.8, sideSign > 0 ? 13.8 : -1.0),
  }
}
