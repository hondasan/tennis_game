import { joinRoom, selfId } from 'trystero/mqtt'
import type { Room } from 'trystero'
import {
  CharacterId,
  CourtId,
  LobbyState,
  MatchFormat,
  PlayerRole,
  PlayerSyncPacket,
  PointResultPacket,
  ServeStartPacket,
  ShotPacket,
} from './types'

type HelloPayload = {
  wantHost: boolean
  nonce: number
}

type LobbyPickPayload = {
  charId: CharacterId
  ready: boolean
}

type LobbyFullPayload = {
  courtId: CourtId
  format: MatchFormat
  p1Char: CharacterId
  p2Char: CharacterId
  p1Ready: boolean
  p2Ready: boolean
  started: boolean
}

type PingPayload = {
  t: number
}

type RematchPayload = {
  action: 'LOBBY' | 'REMATCH'
}

export type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'

export interface NetworkCallbacks {
  onStatusChange?: (status: ConnectionStatus, role: PlayerRole | null) => void
  onPingChange?: (pingMs: number | null) => void
  onLobbyUpdate?: (lobby: LobbyState) => void
  onLobbyPick?: (charId: CharacterId, ready: boolean) => void
  onShotPacket?: (pkt: ShotPacket) => void
  onPlayerSync?: (pkt: PlayerSyncPacket) => void
  onPointResult?: (pkt: PointResultPacket) => void
  onServeStart?: (pkt: ServeStartPacket) => void
  onRematchAction?: (action: 'LOBBY' | 'REMATCH') => void
  onPeerDisconnected?: () => void
}

const APP_ID = 'star-court-64-tennis-p2p-v1'

export class P2PNetwork {
  private room: Room | null = null
  private roomCode = ''
  private peerId: string | null = null
  private myRole: PlayerRole | null = null
  private wantHost = false
  private nonce = Math.random()
  private status: ConnectionStatus = 'DISCONNECTED'
  private pingTimer: number | null = null
  private callbacks: NetworkCallbacks = {}

  private sendHelloFn: ((data: HelloPayload, target?: string) => Promise<void[]>) | null = null
  private sendLobbyFn: ((data: LobbyFullPayload, target?: string) => Promise<void[]>) | null = null
  private sendLobbyPickFn: ((data: LobbyPickPayload, target?: string) => Promise<void[]>) | null = null
  private sendShotFn: ((data: ShotPacket, target?: string) => Promise<void[]>) | null = null
  private sendPStateFn: ((data: PlayerSyncPacket, target?: string) => Promise<void[]>) | null = null
  private sendPointResFn: ((data: PointResultPacket, target?: string) => Promise<void[]>) | null = null
  private sendServeStFn: ((data: ServeStartPacket, target?: string) => Promise<void[]>) | null = null
  private sendPingFn: ((data: PingPayload, target?: string) => Promise<void[]>) | null = null
  private sendPongFn: ((data: PingPayload, target?: string) => Promise<void[]>) | null = null
  private sendRematchFn: ((data: RematchPayload, target?: string) => Promise<void[]>) | null = null

  setCallbacks(callbacks: NetworkCallbacks): void {
    this.callbacks = callbacks
  }

  getMyRole(): PlayerRole | null {
    return this.myRole
  }

  getStatus(): ConnectionStatus {
    return this.status
  }

  getRoomCode(): string {
    return this.roomCode
  }

  join(roomCode: string, wantHost: boolean): void {
    this.leave()
    this.roomCode = roomCode.trim().toUpperCase()
    this.wantHost = wantHost
    this.nonce = Math.random()
    this.peerId = null
    this.myRole = wantHost ? 'P1' : 'P2'
    this.status = 'CONNECTING'
    this.callbacks.onStatusChange?.('CONNECTING', this.myRole)
    this.callbacks.onPingChange?.(null)

    const room = joinRoom({ appId: APP_ID }, `room-${this.roomCode}`)
    this.room = room

    // Action names MUST stay <= 12 bytes/ASCII chars
    const [sendHello, onHello] = room.makeAction<HelloPayload>('hello')
    const [sendLobby, onLobby] = room.makeAction<LobbyFullPayload>('lobby')
    const [sendLobbyPick, onLobbyPick] = room.makeAction<LobbyPickPayload>('l_pick')
    const [sendShot, onShot] = room.makeAction<ShotPacket>('shot')
    const [sendPState, onPState] = room.makeAction<PlayerSyncPacket>('pstate')
    const [sendPointRes, onPointRes] = room.makeAction<PointResultPacket>('pt_res')
    const [sendServeSt, onServeSt] = room.makeAction<ServeStartPacket>('srv_st')
    const [sendPing, onPing] = room.makeAction<PingPayload>('ping')
    const [sendPong, onPong] = room.makeAction<PingPayload>('pong')
    const [sendRematch, onRematch] = room.makeAction<RematchPayload>('rematch')

    this.sendHelloFn = sendHello as unknown as (data: HelloPayload, target?: string) => Promise<void[]>
    this.sendLobbyFn = sendLobby as unknown as (data: LobbyFullPayload, target?: string) => Promise<void[]>
    this.sendLobbyPickFn = sendLobbyPick as unknown as (data: LobbyPickPayload, target?: string) => Promise<void[]>
    this.sendShotFn = sendShot as unknown as (data: ShotPacket, target?: string) => Promise<void[]>
    this.sendPStateFn = sendPState as unknown as (data: PlayerSyncPacket, target?: string) => Promise<void[]>
    this.sendPointResFn = sendPointRes as unknown as (data: PointResultPacket, target?: string) => Promise<void[]>
    this.sendServeStFn = sendServeSt as unknown as (data: ServeStartPacket, target?: string) => Promise<void[]>
    this.sendPingFn = sendPing as unknown as (data: PingPayload, target?: string) => Promise<void[]>
    this.sendPongFn = sendPong as unknown as (data: PingPayload, target?: string) => Promise<void[]>
    this.sendRematchFn = sendRematch as unknown as (data: RematchPayload, target?: string) => Promise<void[]>

    room.onPeerJoin((pid) => {
      if (this.peerId && this.peerId !== pid) {
        return
      }
      this.peerId = pid
      void this.sendHelloFn?.({ wantHost: this.wantHost, nonce: this.nonce }, pid)
    })

    room.onPeerLeave((pid) => {
      if (this.peerId === pid) {
        this.peerId = null
        this.status = 'CONNECTING'
        this.callbacks.onStatusChange?.('CONNECTING', this.myRole)
        this.callbacks.onPingChange?.(null)
        this.callbacks.onPeerDisconnected?.()
      }
    })

    onHello((data, pid) => {
      if (this.peerId && this.peerId !== pid) return
      this.peerId = pid

      // ロール決定（一方がホスト希望ならそれに従い、同じ場合は selfId の辞書順）
      if (this.wantHost !== data.wantHost) {
        this.myRole = this.wantHost ? 'P1' : 'P2'
      } else if (selfId !== pid) {
        this.myRole = selfId < pid ? 'P1' : 'P2'
      } else {
        this.myRole = this.nonce < data.nonce ? 'P1' : 'P2'
      }

      if (this.status !== 'CONNECTED') {
        this.status = 'CONNECTED'
        this.callbacks.onStatusChange?.('CONNECTED', this.myRole)
        this.startPingLoop()
      } else {
        this.callbacks.onStatusChange?.('CONNECTED', this.myRole)
      }
    })

    onLobby((data) => {
      this.callbacks.onLobbyUpdate?.(data)
    })

    onLobbyPick((data) => {
      this.callbacks.onLobbyPick?.(data.charId, data.ready)
    })

    onShot((data) => {
      this.callbacks.onShotPacket?.(data)
    })

    onPState((data) => {
      this.callbacks.onPlayerSync?.(data)
    })

    onPointRes((data) => {
      this.callbacks.onPointResult?.(data)
    })

    onServeSt((data) => {
      this.callbacks.onServeStart?.(data)
    })

    onPing((data, pid) => {
      void this.sendPongFn?.({ t: data.t }, pid)
    })

    onPong((data) => {
      const rtt = Math.max(1, Math.round(performance.now() - data.t))
      this.callbacks.onPingChange?.(rtt)
    })

    onRematch((data) => {
      this.callbacks.onRematchAction?.(data.action)
    })
  }

  private startPingLoop(): void {
    this.stopPingLoop()
    const sendNow = () => {
      if (this.peerId && this.status === 'CONNECTED') {
        void this.sendPingFn?.({ t: performance.now() }, this.peerId)
      }
    }
    sendNow()
    this.pingTimer = window.setInterval(sendNow, 1200)
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  sendLobbyState(lobby: LobbyState): void {
    if (!this.peerId) return
    void this.sendLobbyFn?.(lobby, this.peerId)
  }

  sendLobbyPick(charId: CharacterId, ready: boolean): void {
    if (!this.peerId) return
    void this.sendLobbyPickFn?.({ charId, ready }, this.peerId)
  }

  sendShot(pkt: ShotPacket): void {
    if (!this.peerId) return
    void this.sendShotFn?.(pkt, this.peerId)
  }

  sendPlayerSync(pkt: PlayerSyncPacket): void {
    if (!this.peerId) return
    void this.sendPStateFn?.(pkt, this.peerId)
  }

  sendPointResult(pkt: PointResultPacket): void {
    if (!this.peerId) return
    void this.sendPointResFn?.(pkt, this.peerId)
  }

  sendServeStart(pkt: ServeStartPacket): void {
    if (!this.peerId) return
    void this.sendServeStFn?.(pkt, this.peerId)
  }

  sendRematchAction(action: 'LOBBY' | 'REMATCH'): void {
    if (!this.peerId) return
    void this.sendRematchFn?.({ action }, this.peerId)
  }

  leave(): void {
    this.stopPingLoop()
    if (this.room) {
      try {
        void this.room.leave()
      } catch {
        // ignore cleanup error
      }
      this.room = null
    }
    this.peerId = null
    this.myRole = null
    this.status = 'DISCONNECTED'
    this.sendHelloFn = null
    this.sendLobbyFn = null
    this.sendLobbyPickFn = null
    this.sendShotFn = null
    this.sendPStateFn = null
    this.sendPointResFn = null
    this.sendServeStFn = null
    this.sendPingFn = null
    this.sendPongFn = null
    this.sendRematchFn = null
    this.callbacks.onStatusChange?.('DISCONNECTED', null)
    this.callbacks.onPingChange?.(null)
  }
}
