import {
  CHARACTERS,
  CHARGE_LV2_TIME,
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH,
  COURTS,
  NET_HEIGHT,
  SERVICE_LINE_Y,
  SHOT_PARAMS,
  SINGLES_HALF_WIDTH,
} from './constants'
import { BallState, BannerEvent, CourtId, MatchPhase, Particle, PlayerEntity } from './types'

export interface RenderState {
  courtId: CourtId
  flipCamera: boolean
  phase: MatchPhase
  p1: PlayerEntity
  p2: PlayerEntity
  ball: BallState
  particles: Particle[]
  banner: BannerEvent | null
  shakeIntensity: number
  time: number
  localRole: 'P1' | 'P2'
}

interface ProjectedPoint {
  sx: number
  sy: number
  scale: number
}

interface CameraParams {
  cx: number
  baseY: number
  camY: number
  camZ: number
  focalX: number
  focalY: number
  tiltCos: number
  tiltSin: number
}

function getCameraParams(width: number, height: number): CameraParams {
  const aspect = width / Math.max(1, height)
  const isPortrait = aspect < 0.85

  // カメラ位置：手前ベースライン後方(-22.5)の上空(z=10.5)からネット方向を見下ろす
  const camY = isPortrait ? -25.2 : -22.2
  const camZ = isPortrait ? 13.5 : 10.6
  const pitch = isPortrait ? 0.44 : 0.39 // 見下ろし角度(rad)

  // 横幅(x=±6.2くらい)と縦幅(y=-15..+15)が両方収まるように焦点距離を調整
  const focalX = isPortrait ? width * 1.45 : Math.min(width * 0.92, height * 1.48)
  const focalY = isPortrait ? height * 1.18 : height * 1.24

  return {
    cx: width * 0.5,
    baseY: isPortrait ? height * 0.47 : height * 0.44,
    camY,
    camZ,
    focalX,
    focalY,
    tiltCos: Math.cos(pitch),
    tiltSin: Math.sin(pitch),
  }
}

export function worldToScreen(
  wx: number,
  wy: number,
  wz: number,
  flipCamera: boolean,
  cam: CameraParams,
): ProjectedPoint {
  // P2視点の場合はネット中心に180度回転し、常に自分が手前(-y)になるようにする
  const x = flipCamera ? -wx : wx
  const y = flipCamera ? -wy : wy

  const dy = y - cam.camY
  const dz = wz - cam.camZ

  // カメラ空間への回転（X軸周り見下ろし）
  const camSpaceY = dy * cam.tiltSin - dz * cam.tiltCos // 画面下向き成分
  const depth = Math.max(1.5, dy * cam.tiltCos + dz * cam.tiltSin)

  const scale = 1 / depth
  const sx = cam.cx + x * scale * cam.focalX
  const sy = cam.baseY + camSpaceY * scale * cam.focalY

  return { sx, sy, scale }
}

// クレーコート質感用の擬似乱数ノイズ座標を事前生成
const CLAY_SPECKS: Array<{ x: number; y: number; r: number; dark: boolean }> = Array.from({ length: 180 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453
  const s2 = Math.sin(i * 78.233) * 43758.5453
  const fx = s1 - Math.floor(s1)
  const fy = s2 - Math.floor(s2)
  return {
    x: (fx - 0.5) * 12.5,
    y: (fy - 0.5) * 28.0,
    r: 0.7 + (i % 3) * 0.5,
    dark: i % 2 === 0,
  }
})

export class TennisRenderer {
  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState): void {
    ctx.save()
    ctx.clearRect(0, 0, width, height)

    // 背景グラデーション（空〜スタジアム壁）
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height)
    skyGrad.addColorStop(0, '#0a192f')
    skyGrad.addColorStop(0.32, '#13315c')
    skyGrad.addColorStop(0.55, '#192a3e')
    skyGrad.addColorStop(1, '#0b1623')
    ctx.fillStyle = skyGrad
    ctx.fillRect(0, 0, width, height)

    const cam = getCameraParams(width, height)

    // 微振動（Lv.2 / スマッシュ時）
    if (state.shakeIntensity > 0.01) {
      const ox = (Math.random() - 0.5) * state.shakeIntensity * 12
      const oy = (Math.random() - 0.5) * state.shakeIntensity * 10
      ctx.translate(ox, oy)
    }

    // 1. コート描画
    this.drawCourt(ctx, cam, state.courtId, state.flipCamera, state.time)

    // 2. 着弾予測リング & ★スマッシュマーカー
    if (state.ball.active && !state.ball.dead) {
      this.drawTargetMarker(ctx, cam, state.ball, state.flipCamera, state.time)
    }

    // 奥と手前のプレイヤー判定
    const farPlayer = state.flipCamera ? state.p1 : state.p2
    const nearPlayer = state.flipCamera ? state.p2 : state.p1

    // 3. 奥側プレイヤー
    this.drawPlayer(ctx, cam, farPlayer, state.flipCamera, state.time, state.phase, false)

    // 4. ボールが奥半分にある場合はネット前に描画
    const ballCamY = state.flipCamera ? -state.ball.y : state.ball.y
    if (state.ball.active && ballCamY >= 0) {
      this.drawBallAndTrail(ctx, cam, state.ball, state.flipCamera)
    }

    // 5. ネット描画
    this.drawNet(ctx, cam, state.flipCamera)

    // 6. ボールが手前半分にある場合はネット後に描画
    if (state.ball.active && ballCamY < 0) {
      this.drawBallAndTrail(ctx, cam, state.ball, state.flipCamera)
    }

    // 7. 手前プレイヤー
    this.drawPlayer(ctx, cam, nearPlayer, state.flipCamera, state.time, state.phase, true)

    // 8. ヒットパーティクル
    this.drawParticles(ctx, cam, state.particles, state.flipCamera)

    // 9. サーブトスゲージ（自分のサーブトス中のみ表示）
    const localPlayer = state.localRole === 'P1' ? state.p1 : state.p2
    if (state.phase === 'SERVE_TOSS' && localPlayer.tossTimer > 0) {
      this.drawServeGauge(ctx, cam, localPlayer, state.flipCamera)
    }

    // 10. テロップ演出
    if (state.banner) {
      this.drawBanner(ctx, width, height, state.banner)
    }

    ctx.restore()
  }

  private fillQuad(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    flip: boolean,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
  ): void {
    const p1 = worldToScreen(x1, y1, 0, flip, cam)
    const p2 = worldToScreen(x2, y1, 0, flip, cam)
    const p3 = worldToScreen(x2, y2, 0, flip, cam)
    const p4 = worldToScreen(x1, y2, 0, flip, cam)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(p1.sx, p1.sy)
    ctx.lineTo(p2.sx, p2.sy)
    ctx.lineTo(p3.sx, p3.sy)
    ctx.lineTo(p4.sx, p4.sy)
    ctx.closePath()
    ctx.fill()
  }

  private drawLine3D(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    flip: boolean,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color: string,
    baseWidth: number,
  ): void {
    const p1 = worldToScreen(x1, y1, z1, flip, cam)
    const p2 = worldToScreen(x2, y2, z2, flip, cam)
    const avgScale = (p1.scale + p2.scale) * 0.5
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1.2, baseWidth * avgScale * 22)
    ctx.beginPath()
    ctx.moveTo(p1.sx, p1.sy)
    ctx.lineTo(p2.sx, p2.sy)
    ctx.stroke()
  }

  private drawCourt(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    courtId: CourtId,
    flip: boolean,
    _time: number,
  ): void {
    const court = COURTS[courtId]

    // 外周エプロン
    const apronW = 7.4
    const apronL = 16.0
    this.fillQuad(ctx, cam, flip, -apronW, -apronL, apronW, apronL, court.apronColor)

    // スタジアム背景フェンス（奥側）
    const f1 = worldToScreen(-apronW, apronL, 0, flip, cam)
    const f2 = worldToScreen(apronW, apronL, 0, flip, cam)
    const f3 = worldToScreen(apronW, apronL, 1.45, flip, cam)
    const f4 = worldToScreen(-apronW, apronL, 1.45, flip, cam)
    ctx.fillStyle = '#0f253d'
    ctx.beginPath()
    ctx.moveTo(f1.sx, f1.sy)
    ctx.lineTo(f2.sx, f2.sy)
    ctx.lineTo(f3.sx, f3.sy)
    ctx.lineTo(f4.sx, f4.sy)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // コート内側サーフェス
    if (courtId === 'grass') {
      // 芝の濃淡2色ストライプ
      const strips = 10
      const stepY = (COURT_HALF_LENGTH * 2) / strips
      for (let i = 0; i < strips; i++) {
        const yA = -COURT_HALF_LENGTH + i * stepY
        const yB = yA + stepY
        const c = i % 2 === 0 ? court.surfaceColor : court.surfaceAltColor
        this.fillQuad(ctx, cam, flip, -COURT_HALF_WIDTH, yA, COURT_HALF_WIDTH, yB, c)
      }
    } else {
      this.fillQuad(
        ctx,
        cam,
        flip,
        -COURT_HALF_WIDTH,
        -COURT_HALF_LENGTH,
        COURT_HALF_WIDTH,
        COURT_HALF_LENGTH,
        court.surfaceColor,
      )
      // クレーコートは細かな土の質感ドットを描画
      if (courtId === 'clay') {
        for (const sp of CLAY_SPECKS) {
          const p = worldToScreen(sp.x, sp.y, 0, flip, cam)
          ctx.fillStyle = sp.dark ? 'rgba(110, 40, 18, 0.25)' : 'rgba(235, 165, 125, 0.2)'
          ctx.fillRect(p.sx, p.sy, sp.r * 2.2, sp.r * 1.4)
        }
      }
    }

    // コート白線
    const lc = court.lineColor
    // ダブルス外枠
    this.drawLine3D(ctx, cam, flip, -COURT_HALF_WIDTH, -COURT_HALF_LENGTH, 0, COURT_HALF_WIDTH, -COURT_HALF_LENGTH, 0, lc, 2.2)
    this.drawLine3D(ctx, cam, flip, -COURT_HALF_WIDTH, COURT_HALF_LENGTH, 0, COURT_HALF_WIDTH, COURT_HALF_LENGTH, 0, lc, 2.2)
    this.drawLine3D(ctx, cam, flip, -COURT_HALF_WIDTH, -COURT_HALF_LENGTH, 0, -COURT_HALF_WIDTH, COURT_HALF_LENGTH, 0, lc, 2.0)
    this.drawLine3D(ctx, cam, flip, COURT_HALF_WIDTH, -COURT_HALF_LENGTH, 0, COURT_HALF_WIDTH, COURT_HALF_LENGTH, 0, lc, 2.0)

    // シングルスライン (±4.11)
    this.drawLine3D(ctx, cam, flip, -SINGLES_HALF_WIDTH, -COURT_HALF_LENGTH, 0, -SINGLES_HALF_WIDTH, COURT_HALF_LENGTH, 0, lc, 1.9)
    this.drawLine3D(ctx, cam, flip, SINGLES_HALF_WIDTH, -COURT_HALF_LENGTH, 0, SINGLES_HALF_WIDTH, COURT_HALF_LENGTH, 0, lc, 1.9)

    // サービスライン (±6.4)
    this.drawLine3D(ctx, cam, flip, -SINGLES_HALF_WIDTH, -SERVICE_LINE_Y, 0, SINGLES_HALF_WIDTH, -SERVICE_LINE_Y, 0, lc, 1.8)
    this.drawLine3D(ctx, cam, flip, -SINGLES_HALF_WIDTH, SERVICE_LINE_Y, 0, SINGLES_HALF_WIDTH, SERVICE_LINE_Y, 0, lc, 1.8)

    // センターサービスライン
    this.drawLine3D(ctx, cam, flip, 0, -SERVICE_LINE_Y, 0, 0, SERVICE_LINE_Y, 0, lc, 1.7)

    // センターマーク
    this.drawLine3D(ctx, cam, flip, 0, -COURT_HALF_LENGTH, 0, 0, -COURT_HALF_LENGTH + 0.45, 0, lc, 1.8)
    this.drawLine3D(ctx, cam, flip, 0, COURT_HALF_LENGTH - 0.45, 0, 0, COURT_HALF_LENGTH, 0, lc, 1.8)
  }

  private drawNet(ctx: CanvasRenderingContext2D, cam: CameraParams, flip: boolean): void {
    const netHalfW = 4.95

    // ネット下の影
    const s1 = worldToScreen(-netHalfW, -0.2, 0, flip, cam)
    const s2 = worldToScreen(netHalfW, -0.2, 0, flip, cam)
    const s3 = worldToScreen(netHalfW, 0.25, 0, flip, cam)
    const s4 = worldToScreen(-netHalfW, 0.25, 0, flip, cam)
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.beginPath()
    ctx.moveTo(s1.sx, s1.sy)
    ctx.lineTo(s2.sx, s2.sy)
    ctx.lineTo(s3.sx, s3.sy)
    ctx.lineTo(s4.sx, s4.sy)
    ctx.closePath()
    ctx.fill()

    // ネット本体（半透明＋格子）
    const nBL = worldToScreen(-netHalfW, 0, 0.08, flip, cam)
    const nBR = worldToScreen(netHalfW, 0, 0.08, flip, cam)
    const nTR = worldToScreen(netHalfW, 0, NET_HEIGHT, flip, cam)
    const nTL = worldToScreen(-netHalfW, 0, NET_HEIGHT, flip, cam)

    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)'
    ctx.beginPath()
    ctx.moveTo(nBL.sx, nBL.sy)
    ctx.lineTo(nBR.sx, nBR.sy)
    ctx.lineTo(nTR.sx, nTR.sy)
    ctx.lineTo(nTL.sx, nTL.sy)
    ctx.closePath()
    ctx.fill()

    // 縦メッシュ線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)'
    ctx.lineWidth = 1
    const cols = 22
    for (let i = 1; i < cols; i++) {
      const t = i / cols
      const x = -netHalfW + t * netHalfW * 2
      const b = worldToScreen(x, 0, 0.08, flip, cam)
      const top = worldToScreen(x, 0, NET_HEIGHT, flip, cam)
      ctx.beginPath()
      ctx.moveTo(b.sx, b.sy)
      ctx.lineTo(top.sx, top.sy)
      ctx.stroke()
    }
    // 横メッシュ線
    for (let j = 1; j <= 3; j++) {
      const z = (NET_HEIGHT * j) / 4
      const l = worldToScreen(-netHalfW, 0, z, flip, cam)
      const r = worldToScreen(netHalfW, 0, z, flip, cam)
      ctx.beginPath()
      ctx.moveTo(l.sx, l.sy)
      ctx.lineTo(r.sx, r.sy)
      ctx.stroke()
    }

    // ネット上端の白テープ
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = Math.max(2.5, nTL.scale * 95)
    ctx.beginPath()
    ctx.moveTo(nTL.sx, nTL.sy)
    ctx.lineTo(nTR.sx, nTR.sy)
    ctx.stroke()

    // 両端ポール
    for (const side of [-netHalfW, netHalfW]) {
      const pb = worldToScreen(side, 0, 0, flip, cam)
      const pt = worldToScreen(side, 0, NET_HEIGHT + 0.12, flip, cam)
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = Math.max(3, pb.scale * 110)
      ctx.beginPath()
      ctx.moveTo(pb.sx, pb.sy)
      ctx.lineTo(pt.sx, pt.sy)
      ctx.stroke()
    }
  }

  private drawTargetMarker(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    ball: BallState,
    flip: boolean,
    time: number,
  ): void {
    const color = ball.isSmash
      ? SHOT_PARAMS.smash.color
      : ball.isNiceServe
        ? SHOT_PARAMS.flat.color
        : SHOT_PARAMS[ball.shotType].color

    // 着弾予測リング（1バウンド前のみ）
    if (ball.bounces === 0) {
      const p = worldToScreen(ball.targetX, ball.targetY, 0.02, flip, cam)
      const r = Math.max(6, p.scale * 360)
      const pulse = 0.85 + 0.2 * Math.sin(time * 12)

      ctx.save()
      ctx.strokeStyle = color
      ctx.lineWidth = 2.4
      ctx.globalAlpha = 0.85
      ctx.beginPath()
      ctx.ellipse(p.sx, p.sy, r * pulse, r * 0.52 * pulse, 0, 0, Math.PI * 2)
      ctx.stroke()

      ctx.fillStyle = color
      ctx.globalAlpha = 0.22
      ctx.fill()
      ctx.restore()
    }

    // スマッシュ可能時の回転する★マーカー
    if (ball.isChanceBall && ball.bounces === 0) {
      const sp = worldToScreen(ball.starX, ball.starY, 0.04, flip, cam)
      const outerR = Math.max(10, sp.scale * 520)
      const innerR = outerR * 0.45

      ctx.save()
      ctx.translate(sp.sx, sp.sy)
      ctx.scale(1, 0.56)
      ctx.rotate(time * 3.8)
      ctx.fillStyle = '#ffd700'
      ctx.strokeStyle = '#ff6f00'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outerR : innerR
        const ang = (i * Math.PI) / 5
        const px = Math.cos(ang) * rad
        const py = Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
  }

  private drawBallAndTrail(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    ball: BallState,
    flip: boolean,
  ): void {
    // 地面の影
    const shadowPos = worldToScreen(ball.x, ball.y, 0.01, flip, cam)
    const shadowScale = Math.max(0.35, 1 - ball.z * 0.14)
    const shadowR = Math.max(3, shadowPos.scale * 135 * shadowScale)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)'
    ctx.beginPath()
    ctx.ellipse(shadowPos.sx, shadowPos.sy, shadowR, shadowR * 0.52, 0, 0, Math.PI * 2)
    ctx.fill()

    // 軌跡トレイル
    if (ball.trail.length >= 2) {
      for (let i = 1; i < ball.trail.length; i++) {
        const prev = ball.trail[i - 1]
        const curr = ball.trail[i]
        const p1 = worldToScreen(prev.x, prev.y, prev.z, flip, cam)
        const p2 = worldToScreen(curr.x, curr.y, curr.z, flip, cam)
        const alpha = Math.max(0, 1 - curr.age / 0.34) * 0.72
        const w = Math.max(1.5, p2.scale * 190 * (i / ball.trail.length))

        ctx.strokeStyle =
          ball.isSmash || ball.chargeLv === 2
            ? i % 2 === 0
              ? '#ffd700'
              : curr.color
            : curr.color
        ctx.globalAlpha = alpha
        ctx.lineWidth = w
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(p1.sx, p1.sy)
        ctx.lineTo(p2.sx, p2.sy)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }

    // ボール本体
    const bp = worldToScreen(ball.x, ball.y, ball.z, flip, cam)
    const br = Math.max(3.5, bp.scale * 145)

    // 強打オーラ
    if (ball.chargeLv > 0 || ball.isSmash || ball.isNiceServe) {
      const auraColor = ball.isSmash
        ? '#ffd700'
        : ball.isNiceServe
          ? '#af52de'
          : SHOT_PARAMS[ball.shotType].color
      ctx.fillStyle = auraColor
      ctx.globalAlpha = 0.35
      ctx.beginPath()
      ctx.arc(bp.sx, bp.sy, br * 1.65, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }

    const grad = ctx.createRadialGradient(bp.sx - br * 0.3, bp.sy - br * 0.3, br * 0.15, bp.sx, bp.sy, br)
    grad.addColorStop(0, '#f7ff8f')
    grad.addColorStop(0.65, '#d4e91f')
    grad.addColorStop(1, '#8ca80c')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(bp.sx, bp.sy, br, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    player: PlayerEntity,
    flip: boolean,
    time: number,
    _phase: MatchPhase,
    isNear: boolean,
  ): void {
    const char = CHARACTERS[player.characterId]
    const basePos = worldToScreen(player.x, player.y, 0, flip, cam)
    const px = basePos.sx
    const py = basePos.sy
    const unitPx = Math.max(12, basePos.scale * 760) // 身長約1.5m相当のスケール

    // 1. 足元の影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'
    ctx.beginPath()
    ctx.ellipse(px, py, unitPx * 0.44, unitPx * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()

    // 2. チャージオーラ＆足元ゲージ
    if (player.isCharging && !player.isDiving) {
      const effectiveTime = player.chargeHoldTime * char.chargeSpeed
      const ratio =
        player.chargeHoldTime > 0
          ? Math.min(1, effectiveTime / CHARGE_LV2_TIME)
          : player.chargeLv === 2
            ? 1
            : player.chargeLv === 1
              ? 0.5
              : 0.2
      const auraColor =
        player.chargeLv === 2
          ? '#ffd700'
          : player.chargeLv === 1
            ? SHOT_PARAMS[player.pendingShotType].color
            : '#94a3b8'
      const ringR = unitPx * (0.62 + 0.08 * Math.sin(time * 18))

      ctx.save()
      ctx.translate(px, py)
      ctx.scale(1, 0.52)

      // オーラ発光
      ctx.fillStyle = auraColor
      ctx.globalAlpha = player.chargeLv === 2 ? 0.38 : 0.22
      ctx.beginPath()
      ctx.arc(0, 0, ringR, 0, Math.PI * 2)
      ctx.fill()

      // 背景トラック
      ctx.globalAlpha = 0.65
      ctx.strokeStyle = '#1e293b'
      ctx.lineWidth = Math.max(3, unitPx * 0.1)
      ctx.beginPath()
      ctx.arc(0, 0, ringR, 0, Math.PI * 2)
      ctx.stroke()

      // チャージ弧ゲージ
      ctx.globalAlpha = 1
      ctx.strokeStyle = auraColor
      ctx.lineWidth = Math.max(3, unitPx * 0.1)
      ctx.beginPath()
      ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio)
      ctx.stroke()

      ctx.restore()
    }

    // 3. キャラ本体（ダイブ中・硬直中・通常）
    ctx.save()
    ctx.translate(px, py)

    if (player.isDiving) {
      const sign = (flip ? -player.diveDirX : player.diveDirX) >= 0 ? 1 : -1
      ctx.translate(0, -unitPx * 0.35)
      ctx.rotate(sign * 1.1)
    } else if (player.stunTimer > 0) {
      ctx.rotate(Math.sin(time * 24) * 0.09)
    } else {
      // 走りバウンド
      const speed = Math.hypot(player.vx, player.vy)
      if (speed > 0.5) {
        const bob = Math.abs(Math.sin(time * 16)) * unitPx * 0.07
        ctx.translate(0, -bob)
      }
    }

    // 脚
    const legSwing = Math.hypot(player.vx, player.vy) > 0.5 ? Math.sin(time * 16) * unitPx * 0.1 : 0
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(-unitPx * 0.18, -unitPx * 0.34 + legSwing * 0.4, unitPx * 0.13, unitPx * 0.34)
    ctx.fillRect(unitPx * 0.05, -unitPx * 0.34 - legSwing * 0.4, unitPx * 0.13, unitPx * 0.34)

    // シューズ
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(-unitPx * 0.2, -unitPx * 0.07 + legSwing * 0.4, unitPx * 0.16, unitPx * 0.08)
    ctx.fillRect(unitPx * 0.04, -unitPx * 0.07 - legSwing * 0.4, unitPx * 0.16, unitPx * 0.08)

    // 胴体（ウェア）
    ctx.fillStyle = char.color
    ctx.beginPath()
    ctx.roundRect(-unitPx * 0.26, -unitPx * 0.82, unitPx * 0.52, unitPx * 0.5, unitPx * 0.12)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // 胸のワンポイントストライプ / ボタン
    ctx.fillStyle = char.accentColor
    ctx.fillRect(-unitPx * 0.26, -unitPx * 0.62, unitPx * 0.52, unitPx * 0.09)

    // 頭部
    ctx.fillStyle = char.skinColor
    ctx.beginPath()
    ctx.arc(0, -unitPx * 1.0, unitPx * 0.22, 0, Math.PI * 2)
    ctx.fill()

    // 奥側は後頭部、手前側は後頭部〜キャップつばが見える
    ctx.fillStyle = char.color
    ctx.beginPath()
    ctx.arc(0, -unitPx * 1.06, unitPx * 0.23, Math.PI, 0)
    ctx.fill()

    // キャップのつば・バッジ（キャラ判別アクセント）
    ctx.fillStyle = char.accentColor
    if (isNear) {
      // 手前キャラは後ろ姿＋後ろ向きキャップまたはバンド
      ctx.fillRect(-unitPx * 0.12, -unitPx * 1.06, unitPx * 0.24, unitPx * 0.07)
    } else {
      // 奥キャラは正面向き：つば＋目
      ctx.fillRect(-unitPx * 0.18, -unitPx * 1.05, unitPx * 0.36, unitPx * 0.06)
      ctx.fillStyle = '#0f172a'
      ctx.beginPath()
      ctx.arc(-unitPx * 0.07, -unitPx * 0.96, unitPx * 0.028, 0, Math.PI * 2)
      ctx.arc(unitPx * 0.07, -unitPx * 0.96, unitPx * 0.028, 0, Math.PI * 2)
      ctx.fill()
    }

    // ラケット描画＆スイングアニメ
    const isSwinging = player.swingTimer > 0
    const swingProgress = isSwinging ? 1 - player.swingTimer / Math.max(0.01, player.swingDuration) : 0
    const handSide = player.swingHand === 'FORE' ? 1 : -1
    let racketAngle = handSide * 0.5
    if (isSwinging) {
      racketAngle = handSide * (1.2 - swingProgress * 2.4)
    } else if (player.isCharging) {
      racketAngle = handSide * 1.45
    }

    ctx.save()
    ctx.translate(handSide * unitPx * 0.28, -unitPx * 0.62)
    ctx.rotate(racketAngle)

    // スイング残像弧
    if (isSwinging && swingProgress < 0.75) {
      ctx.strokeStyle = SHOT_PARAMS[player.pendingShotType].color
      ctx.globalAlpha = 0.55 * (1 - swingProgress)
      ctx.lineWidth = Math.max(3, unitPx * 0.1)
      ctx.beginPath()
      ctx.arc(0, 0, unitPx * 0.58, -1.2, 0.4)
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    // グリップ＋フレーム
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = Math.max(2, unitPx * 0.055)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -unitPx * 0.34)
    ctx.stroke()

    ctx.strokeStyle = char.accentColor
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
    ctx.lineWidth = Math.max(2, unitPx * 0.05)
    ctx.beginPath()
    ctx.ellipse(0, -unitPx * 0.5, unitPx * 0.13, unitPx * 0.19, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    ctx.restore()
    ctx.restore()

    // 4. 硬直中のピヨピヨ星エフェクト
    if (player.stunTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const ang = time * 8 + (i * Math.PI * 2) / 3
        const sx = px + Math.cos(ang) * unitPx * 0.28
        const sy = py - unitPx * 1.32 + Math.sin(ang) * unitPx * 0.08
        ctx.fillStyle = '#fde047'
        ctx.beginPath()
        ctx.arc(sx, sy, Math.max(2.5, unitPx * 0.055), 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 5. チャージLvバッジ（頭上小インジケータ）
    if (player.isCharging && player.chargeLv >= 1) {
      const lv2 = player.chargeLv === 2
      ctx.fillStyle = lv2 ? '#ffd700' : '#38bdf8'
      ctx.font = `900 ${Math.max(10, Math.round(unitPx * 0.24))}px sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(lv2 ? 'MAX!' : 'CHG', px, py - unitPx * 1.38)
    }

    // 6. サーブトス中のボール描画
    if (player.tossHeight > 0.05) {
      const ballX = player.x + (player.role === 'P1' ? 0.22 : -0.22)
      const ballY = player.y + (player.role === 'P1' ? 0.35 : -0.35)
      const tp = worldToScreen(ballX, ballY, player.tossHeight, flip, cam)
      const tr = Math.max(3.5, tp.scale * 145)
      ctx.fillStyle = '#e7f82a'
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(tp.sx, tp.sy, tr, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }

  private drawServeGauge(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    player: PlayerEntity,
    flip: boolean,
  ): void {
    const p = worldToScreen(player.x, player.y, 1.4, flip, cam)
    const gx = p.sx + 38
    const gy = p.sy
    const gh = 86
    const gw = 12

    ctx.save()
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)'
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(gx, gy - gh / 2, gw, gh, 6)
    ctx.fill()
    ctx.stroke()

    // NICE SERVE ジャストゾーン (t = 0.64 .. 0.80 / 1.15s)
    const niceTop = gy - gh / 2 + gh * 0.24
    const niceH = gh * 0.18
    ctx.fillStyle = '#af52de'
    ctx.fillRect(gx + 2, niceTop, gw - 4, niceH)

    // トス位置バー（0 -> 1.15s）
    const ratio = Math.min(1, player.tossTimer / 1.15)
    const markerY = gy + gh / 2 - ratio * gh
    ctx.fillStyle = '#fde047'
    ctx.fillRect(gx - 4, markerY - 2.5, gw + 8, 5)
    ctx.restore()
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    cam: CameraParams,
    particles: Particle[],
    flip: boolean,
  ): void {
    for (const pt of particles) {
      const p = worldToScreen(pt.x, pt.y, pt.z, flip, cam)
      const alpha = Math.max(0, pt.life / pt.maxLife)
      ctx.fillStyle = pt.color
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(p.sx, p.sy, Math.max(1.5, pt.size * p.scale * 380), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private drawBanner(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    banner: BannerEvent,
  ): void {
    const progress = 1 - banner.timer / Math.max(0.01, banner.duration)
    const popScale = progress < 0.14 ? 0.7 + (progress / 0.14) * 0.42 : progress < 0.25 ? 1.12 - ((progress - 0.14) / 0.11) * 0.12 : 1.0
    const alpha = progress > 0.8 ? (1 - progress) / 0.2 : 1.0

    ctx.save()
    ctx.translate(width * 0.5, height * 0.34)
    ctx.scale(popScale, popScale)
    ctx.globalAlpha = Math.max(0, alpha)

    const fontSize = Math.min(54, Math.max(28, Math.round(width * 0.068)))
    ctx.font = `900 italic ${fontSize}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.lineWidth = Math.max(6, fontSize * 0.18)
    ctx.strokeStyle = 'rgba(9, 15, 30, 0.92)'
    ctx.strokeText(banner.text, 0, 0)

    ctx.fillStyle = banner.color
    ctx.fillText(banner.text, 0, 0)

    if (banner.subText) {
      const subSize = Math.max(14, Math.round(fontSize * 0.36))
      ctx.font = `800 ${subSize}px system-ui, sans-serif`
      ctx.lineWidth = 4
      ctx.strokeText(banner.subText, 0, fontSize * 0.78)
      ctx.fillStyle = '#f8fafc'
      ctx.fillText(banner.subText, 0, fontSize * 0.78)
    }

    ctx.restore()
  }
}
