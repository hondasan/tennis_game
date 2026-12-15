import * as THREE from 'three'
import {
  CHARACTERS,
  CHARGE_LV2_TIME,
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH,
  NET_HEIGHT,
  SERVICE_LINE_Y,
  SHOT_PARAMS,
  SINGLES_HALF_WIDTH,
} from './constants'
import { AimDir, BallState, CharacterId, CourtId, ImpactRing, MatchPhase, Particle, PlayerEntity } from './types'

export interface RenderState {
  courtId: CourtId
  flipCamera: boolean
  phase: MatchPhase
  p1: PlayerEntity
  p2: PlayerEntity
  ball: BallState
  particles: Particle[]
  impactRings: ImpactRing[]
  time: number
  localRole: 'P1' | 'P2'
  cameraShake: number
  zoomPunch: number
  localScreenAim: AimDir
  showAimGuide: boolean
}

interface PlayerRig {
  root: THREE.Group
  bodyPivot: THREE.Group
  torsoMesh: THREE.Mesh
  accentBandMesh: THREE.Mesh
  capCrownMesh: THREE.Mesh
  capBrimMesh: THREE.Mesh
  leftLegPivot: THREE.Group
  rightLegPivot: THREE.Group
  leftArmPivot: THREE.Group
  rightArmPivot: THREE.Group
  racketGroup: THREE.Group
  swingArcMesh: THREE.Mesh
  shadowMesh: THREE.Mesh
  chargeGroup: THREE.Group
  chargeFillMesh: THREE.Mesh
  chargeAuraMesh: THREE.Mesh
  stunGroup: THREE.Group
  tossBallMesh: THREE.Mesh
  tossShadowMesh: THREE.Mesh
  lastCharId: CharacterId | null
}

function createCourtSurfaceTexture(courtId: CourtId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  if (courtId === 'hard') {
    ctx.fillStyle = '#204d82'
    ctx.fillRect(0, 0, 512, 1024)
    for (let i = 0; i < 6500; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(8,22,42,0.06)'
      ctx.fillRect(Math.abs(x) * 512, Math.abs(y) * 1024, 2, 2)
    }
  } else if (courtId === 'clay') {
    ctx.fillStyle = '#b45332'
    ctx.fillRect(0, 0, 512, 1024)
    for (let y = 0; y < 1024; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(130,45,20,0.08)' : 'rgba(235,160,120,0.05)'
      ctx.fillRect(0, y, 512, 3)
    }
    for (let i = 0; i < 8000; i++) {
      const x = (Math.sin(i * 19.31) * 29432.12) % 1
      const y = (Math.sin(i * 41.73) * 18432.51) % 1
      ctx.fillStyle = i % 3 === 0 ? 'rgba(90,30,12,0.13)' : 'rgba(245,190,150,0.09)'
      ctx.fillRect(Math.abs(x) * 512, Math.abs(y) * 1024, 2, 2)
    }
  } else {
    const strips = 10
    const stripH = 1024 / strips
    for (let s = 0; s < strips; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#2f7a39' : '#266830'
      ctx.fillRect(0, s * stripH, 512, stripH + 1)
    }
    for (let i = 0; i < 7000; i++) {
      const x = (Math.sin(i * 23.17) * 31942.7) % 1
      const y = (Math.sin(i * 61.91) * 12941.3) % 1
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180,235,140,0.05)' : 'rgba(15,50,20,0.08)'
      ctx.fillRect(Math.abs(x) * 512, Math.abs(y) * 1024, 2, 3)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function createApronTexture(courtId: CourtId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const base = courtId === 'hard' ? '#245843' : courtId === 'clay' ? '#8c3d24' : '#1e5226'
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2000; i++) {
    const x = Math.abs((Math.sin(i * 15.7) * 43758.5) % 1) * 256
    const y = Math.abs((Math.sin(i * 93.1) * 23421.3) % 1) * 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)'
    ctx.fillRect(x, y, 2, 2)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 6)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 64, 64)
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)'
  ctx.lineWidth = 4
  for (let i = 0; i <= 64; i += 16) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 64)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(64, i)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(28, 3)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createTennisBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e8ff2b'
  ctx.fillRect(0, 0, 128, 64)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(32, 32, 24, -Math.PI * 0.65, Math.PI * 0.65)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(96, 32, 24, Math.PI * 0.35, Math.PI * 1.65)
  ctx.stroke()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0.0, '#2a4d7a')
  grad.addColorStop(0.45, '#5982b0')
  grad.addColorStop(0.75, '#a8c2da')
  grad.addColorStop(1.0, '#cfdce8')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 16, 256)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createStarShape(): THREE.Shape {
  const shape = new THREE.Shape()
  const outer = 0.78
  const inner = 0.35
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

function createAimArrowShape(): THREE.Shape {
  const s = new THREE.Shape()
  // +Y方向が前（回転後 -Z 方向へ伸ばす）
  s.moveTo(-0.08, 0.3)
  s.lineTo(0.08, 0.3)
  s.lineTo(0.08, 1.75)
  s.lineTo(0.28, 1.75)
  s.lineTo(0, 2.35)
  s.lineTo(-0.28, 1.75)
  s.lineTo(-0.08, 1.75)
  s.closePath()
  return s
}

export class TennisRenderer3D {
  private container: HTMLElement | null = null
  private renderer: THREE.WebGLRenderer | null = null
  private scene: THREE.Scene | null = null
  private camera: THREE.PerspectiveCamera | null = null

  // カメラベース設定＆追従補間
  private baseFov = 40
  private baseCamY = 9.2
  private baseCamZ = 20.5
  private baseLookZ = -1.8
  private camFollowX = 0

  private currentCourtId: CourtId | null = null
  private courtInnerMat: THREE.MeshStandardMaterial | null = null
  private courtApronMat: THREE.MeshStandardMaterial | null = null
  private courtInnerTex: THREE.CanvasTexture | null = null
  private courtApronTex: THREE.CanvasTexture | null = null

  private p1Rig: PlayerRig | null = null
  private p2Rig: PlayerRig | null = null

  private ballMesh: THREE.Mesh | null = null
  private ballShadowMesh: THREE.Mesh | null = null
  private targetRingGroup: THREE.Group | null = null
  private targetOuterMat: THREE.MeshBasicMaterial | null = null
  private targetInnerMat: THREE.MeshBasicMaterial | null = null
  private smashStarGroup: THREE.Group | null = null

  private trailMesh: THREE.Mesh | null = null
  private trailGeom: THREE.BufferGeometry | null = null

  private aimArrowGroup: THREE.Group | null = null
  private aimArrowMat: THREE.MeshBasicMaterial | null = null
  private aimAngleSmoothed = 0

  private impactRingMeshes: THREE.Mesh[] = []
  private particleMeshes: THREE.Mesh[] = []
  private disposables: Array<{ dispose: () => void }> = []

  // 作業用ベクトル（GC回避）
  private tmpPosA = new THREE.Vector3()
  private tmpPosB = new THREE.Vector3()
  private tmpTan = new THREE.Vector3()
  private tmpMid = new THREE.Vector3()
  private tmpToCam = new THREE.Vector3()
  private tmpSide = new THREE.Vector3()
  private tmpCol = new THREE.Color()

  mount(container: HTMLElement): void {
    this.container = container

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = 'none'
    container.appendChild(renderer.domElement)
    this.renderer = renderer

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#9fb7ce')
    scene.fog = new THREE.Fog('#a9bfd4', 36, 92)
    this.scene = scene

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 160)
    this.camera = camera

    this.buildLights(scene)
    this.buildStadium(scene)
    this.buildCourt(scene)
    this.buildNet(scene)
    this.p1Rig = this.createPlayerRig(scene)
    this.p2Rig = this.createPlayerRig(scene)
    this.buildBallAndEffects(scene)

    this.resize()
  }

  resize(): void {
    if (!this.container || !this.renderer || !this.camera) return
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    const aspect = width / height

    this.renderer.setSize(width, height, false)
    this.camera.aspect = aspect

    if (aspect < 0.95) {
      // スマホ縦画面：横幅＆奥行きの視認性を確保しつつ少し寄せたダイナミック画角
      const neededHalfWidth = 5.9
      this.baseCamZ = 22.8
      this.baseCamY = 11.4
      this.baseLookZ = -0.8
      const distToCenter = Math.hypot(this.baseCamZ + 0.5, this.baseCamY)
      const halfHFov = Math.atan(neededHalfWidth / (distToCenter * 0.88))
      const vFovRad = 2 * Math.atan(Math.tan(halfHFov) / Math.max(0.42, aspect))
      this.baseFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vFovRad), 44, 72)
    } else {
      // PC・タブレット横画面：迫力ある寄りの視点
      this.baseFov = aspect < 1.35 ? 44 : 40
      this.baseCamY = 9.2
      this.baseCamZ = 20.5
      this.baseLookZ = -1.8
    }

    this.camera.fov = this.baseFov
    this.camera.position.set(this.camFollowX, this.baseCamY, this.baseCamZ)
    this.camera.lookAt(this.camFollowX * 0.45, 0.35, this.baseLookZ)
    this.camera.updateProjectionMatrix()
  }

  private buildLights(scene: THREE.Scene): void {
    const hemi = new THREE.HemisphereLight('#e6f0ff', '#3a4a3f', 0.9)
    scene.add(hemi)

    const sun = new THREE.DirectionalLight('#fff6e5', 1.48)
    sun.position.set(14, 24, 14)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 65
    sun.shadow.camera.left = -16
    sun.shadow.camera.right = 16
    sun.shadow.camera.top = 18
    sun.shadow.camera.bottom = -18
    sun.shadow.bias = -0.0005
    scene.add(sun)

    const fill = new THREE.DirectionalLight('#bfd9ff', 0.38)
    fill.position.set(-14, 12, -14)
    scene.add(fill)
  }

  private buildStadium(scene: THREE.Scene): void {
    const skyGeo = new THREE.SphereGeometry(85, 24, 16)
    const skyTex = createSkyTexture()
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    scene.add(new THREE.Mesh(skyGeo, skyMat))
    this.disposables.push(skyGeo, skyTex, skyMat)

    const groundGeo = new THREE.PlaneGeometry(140, 140)
    const groundMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.95 })
    const ground = new THREE.Mesh(groundGeo, groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.02
    ground.receiveShadow = true
    scene.add(ground)
    this.disposables.push(groundGeo, groundMat)

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1b3148', roughness: 0.78 })
    this.disposables.push(wallMat)
    const wallSpecs: Array<{ w: number; h: number; d: number; x: number; z: number }> = [
      { w: 20.6, h: 1.5, d: 0.35, x: 0, z: -17.5 },
      { w: 0.35, h: 1.4, d: 35.2, x: -10.2, z: 0 },
      { w: 0.35, h: 1.4, d: 35.2, x: 10.2, z: 0 },
    ]
    for (const ws of wallSpecs) {
      const geo = new THREE.BoxGeometry(ws.w, ws.h, ws.d)
      const m = new THREE.Mesh(geo, wallMat)
      m.position.set(ws.x, ws.h / 2, ws.z)
      m.receiveShadow = true
      m.castShadow = true
      scene.add(m)
      this.disposables.push(geo)
    }

    const tierMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 })
    const seatMat = new THREE.MeshStandardMaterial({ color: '#264363', roughness: 0.75 })
    this.disposables.push(tierMat, seatMat)

    for (let t = 0; t < 4; t++) {
      const h = 1.6 + t * 0.95
      const zBack = -19.2 - t * 1.6
      const backGeo = new THREE.BoxGeometry(24 + t * 3.2, 0.95, 1.6)
      const backMesh = new THREE.Mesh(backGeo, t % 2 === 0 ? tierMat : seatMat)
      backMesh.position.set(0, h, zBack)
      backMesh.receiveShadow = true
      scene.add(backMesh)
      this.disposables.push(backGeo)

      const xSide = 11.8 + t * 1.6
      const sideGeo = new THREE.BoxGeometry(1.6, 0.95, 36)
      const leftMesh = new THREE.Mesh(sideGeo, t % 2 === 0 ? tierMat : seatMat)
      leftMesh.position.set(-xSide, h, 0)
      const rightMesh = new THREE.Mesh(sideGeo, t % 2 === 0 ? tierMat : seatMat)
      rightMesh.position.set(xSide, h, 0)
      scene.add(leftMesh, rightMesh)
      this.disposables.push(sideGeo)
    }

    const specGeo = new THREE.CapsuleGeometry(0.18, 0.34, 4, 6)
    const specMat = new THREE.MeshStandardMaterial({ roughness: 0.85 })
    const count = 160
    const inst = new THREE.InstancedMesh(specGeo, specMat, count)
    const dummy = new THREE.Object3D()
    const palette = ['#cbd5e1', '#64748b', '#93c5fd', '#fca5a5', '#fde68a', '#a7f3d0', '#475569']
    const color = new THREE.Color()
    let idx = 0
    for (let i = 0; i < count; i++) {
      const tier = i % 4
      const y = 2.25 + tier * 0.95
      if (i < 80) {
        dummy.position.set(-11 + ((i * 1.37) % 22), y, -19.2 - tier * 1.6)
      } else if (i < 120) {
        dummy.position.set(-11.8 - tier * 1.6, y, -14 + (((i - 80) * 1.45) % 28))
      } else {
        dummy.position.set(11.8 + tier * 1.6, y, -14 + (((i - 120) * 1.45) % 28))
      }
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
      color.set(palette[i % palette.length])
      inst.setColorAt(idx, color)
      idx++
    }
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    scene.add(inst)
    this.disposables.push(specGeo, specMat)

    const poleGeo = new THREE.CylinderGeometry(0.18, 0.26, 15, 8)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.4 })
    const lampHeadGeo = new THREE.BoxGeometry(2.2, 0.7, 0.45)
    const lampHeadMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#fff4d6',
      emissiveIntensity: 0.75,
    })
    this.disposables.push(poleGeo, poleMat, lampHeadGeo, lampHeadMat)

    for (const [tx, tz] of [
      [-15.5, -23],
      [15.5, -23],
      [-15.5, 18],
      [15.5, 18],
    ]) {
      const pole = new THREE.Mesh(poleGeo, poleMat)
      pole.position.set(tx, 7.5, tz)
      scene.add(pole)
      const head = new THREE.Mesh(lampHeadGeo, lampHeadMat)
      head.position.set(tx, 15.1, tz)
      head.lookAt(0, 0, 0)
      scene.add(head)
    }

    const chairMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    const legGeo = new THREE.BoxGeometry(0.08, 2.2, 0.08)
    const seatGeo = new THREE.BoxGeometry(0.75, 0.12, 0.75)
    this.disposables.push(chairMat, legGeo, seatGeo)
    const umpireGroup = new THREE.Group()
    umpireGroup.position.set(-6.1, 0, 0)
    for (const lx of [-0.3, 0.3]) {
      for (const lz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(legGeo, chairMat)
        leg.position.set(lx, 1.1, lz)
        leg.castShadow = true
        umpireGroup.add(leg)
      }
    }
    const uSeat = new THREE.Mesh(seatGeo, chairMat)
    uSeat.position.set(0, 2.2, 0)
    uSeat.castShadow = true
    umpireGroup.add(uSeat)
    scene.add(umpireGroup)
  }

  private buildCourt(scene: THREE.Scene): void {
    const apronGeo = new THREE.PlaneGeometry(20.0, 34.4)
    const apronMat = new THREE.MeshStandardMaterial({ roughness: 0.88 })
    const apronMesh = new THREE.Mesh(apronGeo, apronMat)
    apronMesh.rotation.x = -Math.PI / 2
    apronMesh.position.y = 0
    apronMesh.receiveShadow = true
    scene.add(apronMesh)
    this.courtApronMat = apronMat
    this.disposables.push(apronGeo, apronMat)

    const innerGeo = new THREE.PlaneGeometry(COURT_HALF_WIDTH * 2, COURT_HALF_LENGTH * 2)
    const innerMat = new THREE.MeshStandardMaterial({ roughness: 0.84 })
    const innerMesh = new THREE.Mesh(innerGeo, innerMat)
    innerMesh.rotation.x = -Math.PI / 2
    innerMesh.position.y = 0.003
    innerMesh.receiveShadow = true
    scene.add(innerMesh)
    this.courtInnerMat = innerMat
    this.disposables.push(innerGeo, innerMat)

    const lineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })
    this.disposables.push(lineMat)
    const lw = 0.075
    const addLine = (w: number, d: number, x: number, z: number) => {
      const geo = new THREE.PlaneGeometry(w, d)
      const m = new THREE.Mesh(geo, lineMat)
      m.rotation.x = -Math.PI / 2
      m.position.set(x, 0.007, z)
      m.receiveShadow = true
      scene.add(m)
      this.disposables.push(geo)
    }

    addLine(COURT_HALF_WIDTH * 2 + lw, lw, 0, -COURT_HALF_LENGTH)
    addLine(COURT_HALF_WIDTH * 2 + lw, lw, 0, COURT_HALF_LENGTH)
    addLine(lw, COURT_HALF_LENGTH * 2, -COURT_HALF_WIDTH, 0)
    addLine(lw, COURT_HALF_LENGTH * 2, COURT_HALF_WIDTH, 0)
    addLine(lw, COURT_HALF_LENGTH * 2, -SINGLES_HALF_WIDTH, 0)
    addLine(lw, COURT_HALF_LENGTH * 2, SINGLES_HALF_WIDTH, 0)
    addLine(SINGLES_HALF_WIDTH * 2, lw, 0, -SERVICE_LINE_Y)
    addLine(SINGLES_HALF_WIDTH * 2, lw, 0, SERVICE_LINE_Y)
    addLine(lw, SERVICE_LINE_Y * 2, 0, 0)
    addLine(lw, 0.45, 0, -COURT_HALF_LENGTH + 0.225)
    addLine(lw, 0.45, 0, COURT_HALF_LENGTH - 0.225)
  }

  private updateCourtTextures(courtId: CourtId): void {
    if (this.currentCourtId === courtId || !this.courtInnerMat || !this.courtApronMat) return
    this.currentCourtId = courtId

    this.courtInnerTex?.dispose()
    this.courtApronTex?.dispose()

    this.courtInnerTex = createCourtSurfaceTexture(courtId)
    this.courtApronTex = createApronTexture(courtId)

    this.courtInnerMat.map = this.courtInnerTex
    this.courtInnerMat.needsUpdate = true
    this.courtApronMat.map = this.courtApronTex
    this.courtApronMat.needsUpdate = true
  }

  private buildNet(scene: THREE.Scene): void {
    const netHalfW = 4.95
    const postGeo = new THREE.CylinderGeometry(0.06, 0.06, NET_HEIGHT + 0.14, 12)
    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.35 })
    this.disposables.push(postGeo, postMat)
    for (const px of [-netHalfW, netHalfW]) {
      const post = new THREE.Mesh(postGeo, postMat)
      post.position.set(px, (NET_HEIGHT + 0.14) / 2, 0)
      post.castShadow = true
      scene.add(post)
    }

    const tapeGeo = new THREE.BoxGeometry(netHalfW * 2, 0.09, 0.04)
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })
    const tape = new THREE.Mesh(tapeGeo, tapeMat)
    tape.position.set(0, NET_HEIGHT - 0.02, 0)
    tape.castShadow = true
    scene.add(tape)
    this.disposables.push(tapeGeo, tapeMat)

    const strapGeo = new THREE.BoxGeometry(0.07, NET_HEIGHT, 0.045)
    const strap = new THREE.Mesh(strapGeo, tapeMat)
    strap.position.set(0, NET_HEIGHT / 2, 0)
    scene.add(strap)
    this.disposables.push(strapGeo)

    const netTex = createNetTexture()
    const meshGeo = new THREE.PlaneGeometry(netHalfW * 2, NET_HEIGHT - 0.08)
    const meshMat = new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      roughness: 0.8,
    })
    const netMesh = new THREE.Mesh(meshGeo, meshMat)
    netMesh.position.set(0, (NET_HEIGHT - 0.08) / 2 + 0.04, 0)
    netMesh.castShadow = true
    scene.add(netMesh)
    this.disposables.push(netTex, meshGeo, meshMat)
  }

  private createPlayerRig(scene: THREE.Scene): PlayerRig {
    const root = new THREE.Group()
    const bodyPivot = new THREE.Group()
    root.add(bodyPivot)

    const skinMat = new THREE.MeshStandardMaterial({ color: '#ffd1a9', roughness: 0.7 })
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.65 })
    const accentMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    const shortsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 })
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })
    const hairMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 })
    const capMat = new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.6 })
    const capBrimMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    this.disposables.push(skinMat, shirtMat, accentMat, shortsMat, shoeMat, hairMat, capMat, capBrimMat)

    const torsoGeo = new THREE.CylinderGeometry(0.21, 0.17, 0.58, 12)
    const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat)
    torsoMesh.position.y = 1.06
    torsoMesh.castShadow = true
    bodyPivot.add(torsoMesh)
    this.disposables.push(torsoGeo)

    const bandGeo = new THREE.CylinderGeometry(0.205, 0.195, 0.11, 12)
    const accentBandMesh = new THREE.Mesh(bandGeo, accentMat)
    accentBandMesh.position.y = 1.13
    bodyPivot.add(accentBandMesh)
    this.disposables.push(bandGeo)

    const pelvisGeo = new THREE.CylinderGeometry(0.175, 0.19, 0.22, 12)
    const pelvisMesh = new THREE.Mesh(pelvisGeo, shortsMat)
    pelvisMesh.position.y = 0.72
    pelvisMesh.castShadow = true
    bodyPivot.add(pelvisMesh)
    this.disposables.push(pelvisGeo)

    const headGroup = new THREE.Group()
    headGroup.position.y = 1.54
    bodyPivot.add(headGroup)

    const headGeo = new THREE.SphereGeometry(0.175, 16, 14)
    const headMesh = new THREE.Mesh(headGeo, skinMat)
    headMesh.castShadow = true
    headGroup.add(headMesh)

    const hairGeo = new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
    const hairMesh = new THREE.Mesh(hairGeo, hairMat)
    hairMesh.rotation.x = -0.35
    headGroup.add(hairMesh)

    const capGeo = new THREE.SphereGeometry(0.186, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)
    const capCrownMesh = new THREE.Mesh(capGeo, capMat)
    capCrownMesh.position.y = 0.02
    capCrownMesh.castShadow = true
    headGroup.add(capCrownMesh)

    const brimGeo = new THREE.BoxGeometry(0.24, 0.025, 0.18)
    const capBrimMesh = new THREE.Mesh(brimGeo, capBrimMat)
    capBrimMesh.position.set(0, 0.04, 0.16)
    headGroup.add(capBrimMesh)
    this.disposables.push(headGeo, hairGeo, capGeo, brimGeo)

    const thighGeo = new THREE.CylinderGeometry(0.075, 0.058, 0.58, 8)
    const shoeGeo = new THREE.BoxGeometry(0.13, 0.09, 0.24)
    this.disposables.push(thighGeo, shoeGeo)

    const makeLeg = (xOff: number) => {
      const pivot = new THREE.Group()
      pivot.position.set(xOff, 0.66, 0)
      const leg = new THREE.Mesh(thighGeo, skinMat)
      leg.position.y = -0.31
      leg.castShadow = true
      pivot.add(leg)
      const shoe = new THREE.Mesh(shoeGeo, shoeMat)
      shoe.position.set(0, -0.61, 0.04)
      shoe.castShadow = true
      pivot.add(shoe)
      bodyPivot.add(pivot)
      return pivot
    }
    const leftLegPivot = makeLeg(-0.1)
    const rightLegPivot = makeLeg(0.1)

    const armGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.52, 8)
    this.disposables.push(armGeo)
    const makeArm = (xOff: number) => {
      const pivot = new THREE.Group()
      pivot.position.set(xOff, 1.28, 0)
      const arm = new THREE.Mesh(armGeo, skinMat)
      arm.position.y = -0.24
      arm.castShadow = true
      pivot.add(arm)
      bodyPivot.add(pivot)
      return pivot
    }
    const leftArmPivot = makeArm(-0.27)
    const rightArmPivot = makeArm(0.27)

    const racketGroup = new THREE.Group()
    racketGroup.position.set(0, -0.49, 0.04)
    racketGroup.rotation.x = Math.PI * 0.42
    rightArmPivot.add(racketGroup)

    const gripGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8)
    const gripMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 })
    const grip = new THREE.Mesh(gripGeo, gripMat)
    grip.position.y = 0.1
    racketGroup.add(grip)

    const rimGeo = new THREE.TorusGeometry(0.16, 0.018, 8, 22)
    const rimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.3, roughness: 0.35 })
    const rim = new THREE.Mesh(rimGeo, rimMat)
    rim.scale.set(0.84, 1.18, 1)
    rim.position.y = 0.4
    rim.castShadow = true
    racketGroup.add(rim)

    const stringGeo = new THREE.CircleGeometry(0.15, 18)
    const stringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
    })
    const strings = new THREE.Mesh(stringGeo, stringMat)
    strings.scale.set(0.84, 1.18, 1)
    strings.position.y = 0.4
    racketGroup.add(strings)
    this.disposables.push(gripGeo, gripMat, rimGeo, rimMat, stringGeo, stringMat)

    // スイング軌跡（ラケットを振った瞬間の半透明白いアーク）
    const arcGeo = new THREE.RingGeometry(0.55, 1.05, 24, 1, -Math.PI * 0.45, Math.PI * 0.9)
    const arcMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const swingArcMesh = new THREE.Mesh(arcGeo, arcMat)
    swingArcMesh.rotation.x = -Math.PI / 2
    swingArcMesh.position.set(0, 1.05, 0.25)
    swingArcMesh.visible = false
    bodyPivot.add(swingArcMesh)
    this.disposables.push(arcGeo, arcMat)

    // 足元の影
    const shadowGeo = new THREE.CircleGeometry(0.45, 20)
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32 })
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.y = 0.012
    root.add(shadowMesh)
    this.disposables.push(shadowGeo, shadowMat)

    // チャージオーラ＆足元ゲージ
    const chargeGroup = new THREE.Group()
    chargeGroup.position.y = 0.018
    chargeGroup.visible = false
    root.add(chargeGroup)

    const auraGeo = new THREE.CircleGeometry(0.92, 28)
    const auraMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.32 })
    const chargeAuraMesh = new THREE.Mesh(auraGeo, auraMat)
    chargeAuraMesh.rotation.x = -Math.PI / 2
    chargeGroup.add(chargeAuraMesh)

    const fillGeo = new THREE.RingGeometry(0.76, 0.98, 32)
    const fillMat = new THREE.MeshBasicMaterial({ color: '#ffd700', transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    const chargeFillMesh = new THREE.Mesh(fillGeo, fillMat)
    chargeFillMesh.rotation.x = -Math.PI / 2
    chargeFillMesh.position.y = 0.005
    chargeGroup.add(chargeFillMesh)
    this.disposables.push(auraGeo, auraMat, fillGeo, fillMat)

    // 硬直中のピヨピヨ星
    const stunGroup = new THREE.Group()
    stunGroup.position.y = 1.92
    stunGroup.visible = false
    root.add(stunGroup)
    const starGeo = new THREE.OctahedronGeometry(0.08, 0)
    const starMat = new THREE.MeshBasicMaterial({ color: '#fde047' })
    this.disposables.push(starGeo, starMat)
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(starGeo, starMat)
      const a = (i * Math.PI * 2) / 3
      s.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32)
      stunGroup.add(s)
    }

    // サーブトス中の3Dボール（視認性重視で0.18）＋影
    const tossGeo = new THREE.SphereGeometry(0.18, 16, 14)
    const tossMat = new THREE.MeshStandardMaterial({
      color: '#e8ff2b',
      emissive: '#a8d400',
      emissiveIntensity: 0.4,
      roughness: 0.35,
    })
    const tossBallMesh = new THREE.Mesh(tossGeo, tossMat)
    tossBallMesh.visible = false
    tossBallMesh.castShadow = true
    scene.add(tossBallMesh)

    const tossShadowGeo = new THREE.CircleGeometry(0.2, 16)
    const tossShadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35 })
    const tossShadowMesh = new THREE.Mesh(tossShadowGeo, tossShadowMat)
    tossShadowMesh.rotation.x = -Math.PI / 2
    tossShadowMesh.visible = false
    scene.add(tossShadowMesh)
    this.disposables.push(tossGeo, tossMat, tossShadowGeo, tossShadowMat)

    scene.add(root)

    return {
      root,
      bodyPivot,
      torsoMesh,
      accentBandMesh,
      capCrownMesh,
      capBrimMesh,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      racketGroup,
      swingArcMesh,
      shadowMesh,
      chargeGroup,
      chargeFillMesh,
      chargeAuraMesh,
      stunGroup,
      tossBallMesh,
      tossShadowMesh,
      lastCharId: null,
    }
  }

  private buildBallAndEffects(scene: THREE.Scene): void {
    // 視認性を高めた大きめ蛍光イエローボール（半径 0.20）
    const ballTex = createTennisBallTexture()
    const ballGeo = new THREE.SphereGeometry(0.2, 20, 16)
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      emissive: '#a8d400',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    })
    const ballMesh = new THREE.Mesh(ballGeo, ballMat)
    ballMesh.castShadow = true
    ballMesh.visible = false
    scene.add(ballMesh)
    this.ballMesh = ballMesh
    this.disposables.push(ballTex, ballGeo, ballMat)

    // ボール接地影
    const shGeo = new THREE.CircleGeometry(0.24, 18)
    const shMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.44 })
    const shMesh = new THREE.Mesh(shGeo, shMat)
    shMesh.rotation.x = -Math.PI / 2
    shMesh.visible = false
    scene.add(shMesh)
    this.ballShadowMesh = shMesh
    this.disposables.push(shGeo, shMat)

    // 二重着弾予測リング
    const targetRingGroup = new THREE.Group()
    targetRingGroup.position.y = 0.018
    targetRingGroup.visible = false
    const outerGeo = new THREE.RingGeometry(0.4, 0.56, 32)
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#ff3b30',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
    const outerMesh = new THREE.Mesh(outerGeo, outerMat)
    outerMesh.rotation.x = -Math.PI / 2
    targetRingGroup.add(outerMesh)

    const innerGeo = new THREE.RingGeometry(0.18, 0.28, 28)
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
    const innerMesh = new THREE.Mesh(innerGeo, innerMat)
    innerMesh.rotation.x = -Math.PI / 2
    innerMesh.position.y = 0.002
    targetRingGroup.add(innerMesh)

    scene.add(targetRingGroup)
    this.targetRingGroup = targetRingGroup
    this.targetOuterMat = outerMat
    this.targetInnerMat = innerMat
    this.disposables.push(outerGeo, outerMat, innerGeo, innerMat)

    // スマッシュ★マーカー
    const starGroup = new THREE.Group()
    starGroup.position.y = 0.025
    starGroup.visible = false
    const starShape = createStarShape()
    const starGeo = new THREE.ShapeGeometry(starShape)
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffd700', side: THREE.DoubleSide })
    const starMesh = new THREE.Mesh(starGeo, starMat)
    starMesh.rotation.x = -Math.PI / 2
    starGroup.add(starMesh)
    const haloGeo = new THREE.RingGeometry(0.82, 0.96, 30)
    const haloMat = new THREE.MeshBasicMaterial({ color: '#ff9800', side: THREE.DoubleSide })
    const haloMesh = new THREE.Mesh(haloGeo, haloMat)
    haloMesh.rotation.x = -Math.PI / 2
    starGroup.add(haloMesh)
    scene.add(starGroup)
    this.smashStarGroup = starGroup
    this.disposables.push(starGeo, starMat, haloGeo, haloMat)

    // カメラ向き太ビルボードリボン軌跡（頂点カラー対応）
    const maxSegments = 40
    const trailGeom = new THREE.BufferGeometry()
    const positions = new Float32Array(maxSegments * 6 * 3)
    const colors = new Float32Array(maxSegments * 6 * 3)
    trailGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    trailGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    trailGeom.setDrawRange(0, 0)
    const trailMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const trailMesh = new THREE.Mesh(trailGeom, trailMat)
    trailMesh.frustumCulled = false
    scene.add(trailMesh)
    this.trailGeom = trailGeom
    this.trailMesh = trailMesh
    this.disposables.push(trailGeom, trailMat)

    // 左右狙い方向矢印ガイド（チャージ中／左右入力中に足元からコートへ表示）
    const aimArrowGroup = new THREE.Group()
    aimArrowGroup.position.y = 0.025
    aimArrowGroup.visible = false
    const arrowGeo = new THREE.ShapeGeometry(createAimArrowShape())
    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat)
    arrowMesh.rotation.x = -Math.PI / 2
    aimArrowGroup.add(arrowMesh)
    scene.add(aimArrowGroup)
    this.aimArrowGroup = aimArrowGroup
    this.aimArrowMat = arrowMat
    this.disposables.push(arrowGeo, arrowMat)

    // インパクト衝撃波リングプール
    const shockGeo = new THREE.RingGeometry(0.42, 0.58, 32)
    this.disposables.push(shockGeo)
    for (let i = 0; i < 4; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const sm = new THREE.Mesh(shockGeo, sMat)
      sm.visible = false
      scene.add(sm)
      this.impactRingMeshes.push(sm)
      this.disposables.push(sMat)
    }

    // ヒットパーティクルプール
    const pGeo = new THREE.SphereGeometry(0.075, 6, 6)
    this.disposables.push(pGeo)
    for (let i = 0; i < 40; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: '#ffd700', transparent: true, opacity: 1 })
      const pm = new THREE.Mesh(pGeo, pMat)
      pm.visible = false
      scene.add(pm)
      this.particleMeshes.push(pm)
      this.disposables.push(pMat)
    }
  }

  render(state: RenderState): void {
    if (!this.renderer || !this.scene || !this.camera) return
    this.updateCourtTextures(state.courtId)
    this.updateCamera(state)

    if (this.p1Rig) {
      this.updatePlayerRig(this.p1Rig, state.p1, state.flipCamera, state.time)
    }
    if (this.p2Rig) {
      this.updatePlayerRig(this.p2Rig, state.p2, state.flipCamera, state.time)
    }

    this.updateAimGuide(state)
    this.updateBallAndTrail(state.ball, state.flipCamera, state.time)
    this.updateImpactRings(state.impactRings, state.flipCamera)
    this.updateParticles(state.particles, state.flipCamera)

    this.renderer.render(this.scene, this.camera)
  }

  private updateCamera(state: RenderState): void {
    if (!this.camera) return
    const localP = state.localRole === 'P1' ? state.p1 : state.p2
    const localCamX = state.flipCamera ? -localP.x : localP.x
    const ballCamX = state.ball.active ? (state.flipCamera ? -state.ball.x : state.ball.x) : localCamX

    const targetFollowX = THREE.MathUtils.clamp(localCamX * 0.55 + ballCamX * 0.45, -1.6, 1.6)
    this.camFollowX += (targetFollowX - this.camFollowX) * 0.08

    const shakeAmt = state.cameraShake
    const shakeX = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt * 0.48 : 0
    const shakeY = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt * 0.36 : 0

    const punch = state.zoomPunch
    const fov = this.baseFov - punch * 3.0
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }

    this.camera.position.set(this.camFollowX + shakeX, this.baseCamY + shakeY, this.baseCamZ - punch * 0.85)
    this.camera.lookAt(this.camFollowX * 0.45 + shakeX * 0.3, 0.35 + shakeY * 0.3, this.baseLookZ)
  }

  private updateAimGuide(state: RenderState): void {
    if (!this.aimArrowGroup || !this.aimArrowMat) return
    const localP = state.localRole === 'P1' ? state.p1 : state.p2
    const show =
      state.showAimGuide &&
      (state.phase === 'RALLY' || state.phase === 'SERVE_WAIT' || state.phase === 'SERVE_TOSS') &&
      !localP.isDiving &&
      localP.stunTimer <= 0

    if (!show) {
      this.aimArrowGroup.visible = false
      return
    }

    const vx = state.flipCamera ? -localP.x : localP.x
    const vy = state.flipCamera ? -localP.y : localP.y
    this.aimArrowGroup.visible = true
    this.aimArrowGroup.position.set(vx, 0.025, -vy)

    // 画面左(-1) -> +26度、中央(0) -> 0度、画面右(+1) -> -26度
    const targetAngle = -state.localScreenAim * 0.46
    this.aimAngleSmoothed += (targetAngle - this.aimAngleSmoothed) * 0.28
    this.aimArrowGroup.rotation.y = this.aimAngleSmoothed

    const col = localP.isCharging
      ? localP.chargeLv === 2
        ? '#ffd700'
        : SHOT_PARAMS[localP.pendingShotType].color
      : '#38bdf8'
    this.aimArrowMat.color.set(col)
    this.aimArrowMat.opacity = localP.isCharging ? 0.72 : 0.46
  }

  private updatePlayerRig(rig: PlayerRig, player: PlayerEntity, flip: boolean, time: number): void {
    const char = CHARACTERS[player.characterId]
    if (rig.lastCharId !== player.characterId) {
      rig.lastCharId = player.characterId
      ;(rig.torsoMesh.material as THREE.MeshStandardMaterial).color.set(char.color)
      ;(rig.capCrownMesh.material as THREE.MeshStandardMaterial).color.set(char.color)
      ;(rig.accentBandMesh.material as THREE.MeshStandardMaterial).color.set(char.accentColor)
      ;(rig.capBrimMesh.material as THREE.MeshStandardMaterial).color.set(char.accentColor)
    }

    const vx = flip ? -player.x : player.x
    const vy = flip ? -player.y : player.y
    rig.root.position.set(vx, 0, -vy)

    const isNear = vy < 0
    rig.bodyPivot.rotation.y = isNear ? Math.PI : 0

    const speed = Math.hypot(player.vx, player.vy)
    const runAmp = Math.min(1, speed / 5.5)
    const stride = Math.sin(time * 16) * 0.65 * runAmp
    rig.leftLegPivot.rotation.x = stride
    rig.rightLegPivot.rotation.x = -stride
    rig.leftArmPivot.rotation.x = -stride * 0.65
    rig.bodyPivot.position.y = Math.abs(Math.sin(time * 16)) * 0.05 * runAmp

    rig.bodyPivot.rotation.z = 0
    rig.bodyPivot.rotation.x = 0
    if (player.isDiving) {
      const dx = flip ? -player.diveDirX : player.diveDirX
      rig.bodyPivot.position.y = 0.35
      rig.bodyPivot.rotation.z = (dx >= 0 ? -1 : 1) * (isNear ? -1.05 : 1.05)
      rig.bodyPivot.rotation.x = 0.35
    } else if (player.stunTimer > 0) {
      rig.bodyPivot.rotation.x = 0.22
      rig.bodyPivot.rotation.z = Math.sin(time * 22) * 0.08
    }

    // ラケットスイング＆半透明スイング軌跡
    if (player.swingTimer > 0) {
      const p = 1 - player.swingTimer / Math.max(0.01, player.swingDuration)
      const hand = player.swingHand === 'FORE' ? 1 : -1
      rig.rightArmPivot.rotation.x = -1.25 + p * 1.4
      rig.rightArmPivot.rotation.z = hand * (0.9 - p * 2.1)
      rig.bodyPivot.rotation.y += hand * (0.35 - p * 0.7)

      if (p < 0.78) {
        rig.swingArcMesh.visible = true
        rig.swingArcMesh.rotation.z = hand * (-0.55 + p * 1.35)
        ;(rig.swingArcMesh.material as THREE.MeshBasicMaterial).opacity = 0.52 * (1 - p / 0.78)
      } else {
        rig.swingArcMesh.visible = false
      }
    } else {
      rig.swingArcMesh.visible = false
      if (player.isCharging) {
        rig.rightArmPivot.rotation.x = -0.6
        rig.rightArmPivot.rotation.z = 1.05
        rig.bodyPivot.position.y -= 0.06
      } else {
        rig.rightArmPivot.rotation.x = -0.35 + stride * 0.4
        rig.rightArmPivot.rotation.z = 0.25
      }
    }

    if (player.isCharging && !player.isDiving) {
      rig.chargeGroup.visible = true
      const effective = player.chargeHoldTime * char.chargeSpeed
      const ratio =
        player.chargeHoldTime > 0
          ? Math.min(1, effective / CHARGE_LV2_TIME)
          : player.chargeLv === 2
            ? 1
            : player.chargeLv === 1
              ? 0.55
              : 0.25
      const col =
        player.chargeLv === 2
          ? '#ffd700'
          : player.chargeLv === 1
            ? SHOT_PARAMS[player.pendingShotType].color
            : '#94a3b8'
      ;(rig.chargeAuraMesh.material as THREE.MeshBasicMaterial).color.set(col)
      ;(rig.chargeFillMesh.material as THREE.MeshBasicMaterial).color.set(col)
      const pulse = 0.92 + 0.12 * Math.sin(time * 16)
      rig.chargeAuraMesh.scale.setScalar(pulse)
      rig.chargeFillMesh.scale.setScalar(0.55 + ratio * 0.55)
    } else {
      rig.chargeGroup.visible = false
    }

    if (player.stunTimer > 0) {
      rig.stunGroup.visible = true
      rig.stunGroup.rotation.y = time * 6
    } else {
      rig.stunGroup.visible = false
    }

    if (player.tossHeight > 0.05) {
      const bx = player.x + (player.role === 'P1' ? 0.22 : -0.22)
      const by = player.y + (player.role === 'P1' ? 0.35 : -0.35)
      const bvx = flip ? -bx : bx
      const bvy = flip ? -by : by
      rig.tossBallMesh.visible = true
      rig.tossBallMesh.position.set(bvx, player.tossHeight, -bvy)
      rig.tossShadowMesh.visible = true
      rig.tossShadowMesh.position.set(bvx, 0.012, -bvy)
    } else {
      rig.tossBallMesh.visible = false
      rig.tossShadowMesh.visible = false
    }
  }

  private updateBallAndTrail(ball: BallState, flip: boolean, time: number): void {
    if (
      !this.ballMesh ||
      !this.ballShadowMesh ||
      !this.targetRingGroup ||
      !this.targetOuterMat ||
      !this.targetInnerMat ||
      !this.smashStarGroup ||
      !this.trailMesh
    ) {
      return
    }

    if (!ball.active) {
      this.ballMesh.visible = false
      this.ballShadowMesh.visible = false
      this.targetRingGroup.visible = false
      this.smashStarGroup.visible = false
      this.trailMesh.visible = false
      return
    }

    const bx = flip ? -ball.x : ball.x
    const by = flip ? -ball.y : ball.y

    this.ballMesh.visible = true
    this.ballMesh.position.set(bx, Math.max(0.2, ball.z), -by)
    this.ballMesh.rotation.x += 0.25
    this.ballMesh.rotation.z += 0.15

    this.ballShadowMesh.visible = true
    this.ballShadowMesh.position.set(bx, 0.012, -by)
    const shScale = Math.max(0.45, 1 - ball.z * 0.1)
    this.ballShadowMesh.scale.setScalar(shScale)

    const shotColor = ball.isSmash
      ? SHOT_PARAMS.smash.color
      : ball.isNiceServe
        ? SHOT_PARAMS.flat.color
        : SHOT_PARAMS[ball.shotType].color

    // 二重着弾予測リング
    if (!ball.dead && ball.bounces === 0) {
      const tx = flip ? -ball.targetX : ball.targetX
      const ty = flip ? -ball.targetY : ball.targetY
      this.targetRingGroup.visible = true
      this.targetRingGroup.position.set(tx, 0.018, -ty)
      this.targetOuterMat.color.set(shotColor)
      this.targetInnerMat.color.set(ball.chargeLv === 2 || ball.isSmash ? '#ffd700' : '#ffffff')
      this.targetRingGroup.scale.setScalar(0.92 + 0.18 * Math.sin(time * 12))
    } else {
      this.targetRingGroup.visible = false
    }

    // スマッシュ★マーカー
    if (!ball.dead && ball.isChanceBall && ball.bounces === 0) {
      const sx = flip ? -ball.starX : ball.starX
      const sy = flip ? -ball.starY : ball.starY
      this.smashStarGroup.visible = true
      this.smashStarGroup.position.set(sx, 0.025, -sy)
      this.smashStarGroup.rotation.y = time * 3.8
      this.smashStarGroup.scale.setScalar(0.95 + 0.15 * Math.sin(time * 10))
    } else {
      this.smashStarGroup.visible = false
    }

    // 太いビルボード3Dリボン軌跡更新
    if (ball.trail.length >= 2) {
      const pts = ball.trail.slice(-38)
      this.updateBillboardRibbon(pts, ball, shotColor, flip, time)
    } else {
      this.trailMesh.visible = false
    }
  }

  private updateBillboardRibbon(
    pts: BallState['trail'],
    ball: BallState,
    shotColor: string,
    flip: boolean,
    time: number,
  ): void {
    if (!this.trailMesh || !this.trailGeom || !this.camera || pts.length < 2) return
    const posAttr = this.trailGeom.getAttribute('position') as THREE.BufferAttribute
    const colAttr = this.trailGeom.getAttribute('color') as THREE.BufferAttribute
    const pArr = posAttr.array as Float32Array
    const cArr = colAttr.array as Float32Array

    const maxHalfW = ball.isSmash || ball.isNiceServe || ball.chargeLv === 2 ? 0.34 : 0.24
    const isRainbow = ball.isSmash || ball.isNiceServe
    const baseCol = new THREE.Color(shotColor)

    let vIdx = 0
    let cIdx = 0

    for (let i = 0; i < pts.length - 1 && vIdx + 18 <= pArr.length; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      this.tmpPosA.set(flip ? -a.x : a.x, Math.max(0.08, a.z), -(flip ? -a.y : a.y))
      this.tmpPosB.set(flip ? -b.x : b.x, Math.max(0.08, b.z), -(flip ? -b.y : b.y))

      this.tmpTan.subVectors(this.tmpPosB, this.tmpPosA)
      if (this.tmpTan.lengthSq() < 1e-6) {
        this.tmpTan.set(0, 0, 1)
      } else {
        this.tmpTan.normalize()
      }

      this.tmpMid.addVectors(this.tmpPosA, this.tmpPosB).multiplyScalar(0.5)
      this.tmpToCam.subVectors(this.camera.position, this.tmpMid).normalize()
      this.tmpSide.crossVectors(this.tmpTan, this.tmpToCam)
      if (this.tmpSide.lengthSq() < 1e-5) {
        this.tmpSide.set(1, 0, 0)
      } else {
        this.tmpSide.normalize()
      }

      const tA = (i + 1) / pts.length
      const tB = (i + 2) / pts.length
      const wa = maxHalfW * tA
      const wb = maxHalfW * tB

      const ax1 = this.tmpPosA.x - this.tmpSide.x * wa
      const ay1 = this.tmpPosA.y - this.tmpSide.y * wa
      const az1 = this.tmpPosA.z - this.tmpSide.z * wa
      const ax2 = this.tmpPosA.x + this.tmpSide.x * wa
      const ay2 = this.tmpPosA.y + this.tmpSide.y * wa
      const az2 = this.tmpPosA.z + this.tmpSide.z * wa

      const bx1 = this.tmpPosB.x - this.tmpSide.x * wb
      const by1 = this.tmpPosB.y - this.tmpSide.y * wb
      const bz1 = this.tmpPosB.z - this.tmpSide.z * wb
      const bx2 = this.tmpPosB.x + this.tmpSide.x * wb
      const by2 = this.tmpPosB.y + this.tmpSide.y * wb
      const bz2 = this.tmpPosB.z + this.tmpSide.z * wb

      // 6頂点（2三角形）
      pArr[vIdx++] = ax1; pArr[vIdx++] = ay1; pArr[vIdx++] = az1
      pArr[vIdx++] = ax2; pArr[vIdx++] = ay2; pArr[vIdx++] = az2
      pArr[vIdx++] = bx1; pArr[vIdx++] = by1; pArr[vIdx++] = bz1

      pArr[vIdx++] = ax2; pArr[vIdx++] = ay2; pArr[vIdx++] = az2
      pArr[vIdx++] = bx2; pArr[vIdx++] = by2; pArr[vIdx++] = bz2
      pArr[vIdx++] = bx1; pArr[vIdx++] = by1; pArr[vIdx++] = bz1

      if (isRainbow) {
        this.tmpCol.setHSL((tA * 0.85 + time * 1.8) % 1, 1.0, 0.62)
      } else {
        this.tmpCol.copy(baseCol).multiplyScalar(0.35 + 0.65 * tA)
      }
      const rA = this.tmpCol.r, gA = this.tmpCol.g, bA = this.tmpCol.b

      if (isRainbow) {
        this.tmpCol.setHSL((tB * 0.85 + time * 1.8) % 1, 1.0, 0.62)
      } else {
        this.tmpCol.copy(baseCol).multiplyScalar(0.35 + 0.65 * tB)
      }
      const rB = this.tmpCol.r, gB = this.tmpCol.g, bB = this.tmpCol.b

      cArr[cIdx++] = rA; cArr[cIdx++] = gA; cArr[cIdx++] = bA
      cArr[cIdx++] = rA; cArr[cIdx++] = gA; cArr[cIdx++] = bA
      cArr[cIdx++] = rB; cArr[cIdx++] = gB; cArr[cIdx++] = bB

      cArr[cIdx++] = rA; cArr[cIdx++] = gA; cArr[cIdx++] = bA
      cArr[cIdx++] = rB; cArr[cIdx++] = gB; cArr[cIdx++] = bB
      cArr[cIdx++] = rB; cArr[cIdx++] = gB; cArr[cIdx++] = bB
    }

    posAttr.needsUpdate = true
    colAttr.needsUpdate = true
    this.trailGeom.setDrawRange(0, vIdx / 3)
    this.trailMesh.visible = vIdx > 0
  }

  private updateImpactRings(rings: ImpactRing[], flip: boolean): void {
    if (!this.camera) return
    for (let i = 0; i < this.impactRingMeshes.length; i++) {
      const mesh = this.impactRingMeshes[i]
      const ring = rings[i]
      if (!ring) {
        mesh.visible = false
        continue
      }
      const p = 1 - ring.timer / Math.max(0.01, ring.duration)
      mesh.visible = true
      const rx = flip ? -ring.x : ring.x
      const ry = flip ? -ring.y : ring.y
      mesh.position.set(rx, Math.max(0.25, ring.z), -ry)
      mesh.quaternion.copy(this.camera.quaternion)
      mesh.scale.setScalar(0.35 + p * 2.5)
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.color.set(ring.color)
      mat.opacity = Math.max(0, 0.92 * (1 - p))
    }
  }

  private updateParticles(particles: Particle[], flip: boolean): void {
    for (let i = 0; i < this.particleMeshes.length; i++) {
      const mesh = this.particleMeshes[i]
      const pt = particles[i]
      if (!pt) {
        mesh.visible = false
        continue
      }
      mesh.visible = true
      const px = flip ? -pt.x : pt.x
      const py = flip ? -pt.y : pt.y
      mesh.position.set(px, Math.max(0.03, pt.z), -py)
      mesh.scale.setScalar(pt.size * 15 * (pt.life / pt.maxLife))
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.color.set(pt.color)
      mat.opacity = Math.max(0, pt.life / pt.maxLife)
    }
  }

  dispose(): void {
    this.courtInnerTex?.dispose()
    this.courtApronTex?.dispose()
    for (const d of this.disposables) {
      d.dispose()
    }
    this.disposables = []
    if (this.renderer) {
      this.renderer.dispose()
      if (this.renderer.domElement.parentElement) {
        this.renderer.domElement.parentElement.removeChild(this.renderer.domElement)
      }
      this.renderer = null
    }
    this.scene = null
    this.camera = null
    this.container = null
  }
}
