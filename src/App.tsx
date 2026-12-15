import { useCallback, useEffect, useRef, useState } from 'react'
import { CpuSetupScreen } from './components/CpuSetupScreen'
import { GameHud } from './components/GameHud'
import { LobbyScreen } from './components/LobbyScreen'
import { ResultOverlay } from './components/ResultOverlay'
import { TouchControls } from './components/TouchControls'
import { TitleScreen } from './components/TitleScreen'
import { MatchConfig, TennisEngine } from './game/engine'
import { ConnectionStatus, P2PNetwork } from './game/network'
import { createInitialScore } from './game/scoring'
import { sound } from './game/sound'
import {
  CharacterId,
  CourtId,
  Difficulty,
  GameSnapshot,
  LobbyState,
  MatchFormat,
  PlayerRole,
} from './game/types'

type ScreenView = 'TITLE' | 'CPU_SETUP' | 'LOBBY' | 'GAME'

const DEFAULT_LOBBY: LobbyState = {
  courtId: 'hard',
  format: 'games2',
  p1Char: 'allround',
  p2Char: 'speed',
  p1Ready: false,
  p2Ready: false,
  started: false,
}

export function App() {
  const [initialRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search)
    return (params.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
  })

  const [screen, setScreen] = useState<ScreenView>('TITLE')
  const [roomCode, setRoomCode] = useState(initialRoomCode)
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('DISCONNECTED')
  const [myRole, setMyRole] = useState<PlayerRole | null>(null)
  const [pingMs, setPingMs] = useState<number | null>(null)
  const [lobby, setLobby] = useState<LobbyState>(DEFAULT_LOBBY)
  const [peerDroppedModal, setPeerDroppedModal] = useState(false)

  const [matchConfig, setMatchConfig] = useState<MatchConfig | null>(null)
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showTouchUi, setShowTouchUi] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 1024
  })
  const [showKeyGuide, setShowKeyGuide] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0
    return !isTouchDevice || window.innerWidth >= 1024
  })

  const networkRef = useRef<P2PNetwork | null>(null)
  const engineRef = useRef<TennisEngine | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const lobbyRef = useRef<LobbyState>(DEFAULT_LOBBY)
  const myRoleRef = useRef<PlayerRole | null>(null)
  const screenRef = useRef<ScreenView>('TITLE')

  useEffect(() => {
    lobbyRef.current = lobby
  }, [lobby])
  useEffect(() => {
    myRoleRef.current = myRole
  }, [myRole])
  useEffect(() => {
    screenRef.current = screen
  }, [screen])

  const getNetwork = useCallback(() => {
    if (!networkRef.current) {
      networkRef.current = new P2PNetwork()
    }
    return networkRef.current
  }, [])

  const startOnlineMatchFromLobby = useCallback(
    (finalLobby: LobbyState, role: PlayerRole) => {
      const cfg: MatchConfig = {
        mode: 'ONLINE',
        myRole: role,
        p1Char: finalLobby.p1Char,
        p2Char: finalLobby.p2Char,
        courtId: finalLobby.courtId,
        format: finalLobby.format,
        difficulty: 'normal',
      }
      setMatchConfig(cfg)
      setSnapshot({
        phase: 'SERVE_WAIT',
        score: createInitialScore(cfg.format),
        p1Char: cfg.p1Char,
        p2Char: cfg.p2Char,
        courtId: cfg.courtId,
        myRole: cfg.myRole,
        mode: 'ONLINE',
        bannerText: null,
        banner: null,
        serveHint: null,
        serveGauge: null,
        p1ChargeLv: 0,
        p2ChargeLv: 0,
        rallyCount: 0,
        shotFeedback: null,
        inputState: {
          left: false,
          right: false,
          btnA: false,
          btnB: false,
          btnFlat: false,
          activeShot: null,
          isCharging: false,
          chargeLv: 0,
        },
      })
      setPeerDroppedModal(false)
      setScreen('GAME')
    },
    [],
  )

  // P2P ネットワークコールバック設定
  useEffect(() => {
    const net = getNetwork()
    net.setCallbacks({
      onStatusChange: (status, role) => {
        setConnStatus(status)
        setMyRole(role)
        myRoleRef.current = role
        if (status === 'CONNECTED') {
          setPeerDroppedModal(false)
          if (role === 'P1') {
            net.sendLobbyState(lobbyRef.current)
          } else if (role === 'P2') {
            net.sendLobbyPick(lobbyRef.current.p2Char, lobbyRef.current.p2Ready)
          }
        }
      },
      onPingChange: (ms) => setPingMs(ms),
      onLobbyUpdate: (incoming) => {
        setLobby(incoming)
        lobbyRef.current = incoming
        if (incoming.started && screenRef.current === 'LOBBY') {
          startOnlineMatchFromLobby(incoming, myRoleRef.current ?? 'P2')
        }
      },
      onLobbyPick: (charId, ready) => {
        // ホスト(P1)がゲスト(P2)の選択を受け取り、全体へ再配布
        if (myRoleRef.current === 'P1') {
          const next: LobbyState = {
            ...lobbyRef.current,
            p2Char: charId,
            p2Ready: ready,
          }
          if (next.p1Ready && next.p2Ready && !next.started) {
            next.started = true
          }
          setLobby(next)
          lobbyRef.current = next
          net.sendLobbyState(next)
          if (next.started && screenRef.current === 'LOBBY') {
            startOnlineMatchFromLobby(next, 'P1')
          }
        }
      },
      onShotPacket: (pkt) => {
        engineRef.current?.applyNetworkShot(pkt)
      },
      onPlayerSync: (pkt) => {
        engineRef.current?.applyNetworkPlayerSync(pkt)
      },
      onPointResult: (pkt) => {
        engineRef.current?.applyNetworkPointResult(pkt)
      },
      onServeStart: (pkt) => {
        engineRef.current?.applyNetworkServeStart(pkt)
      },
      onRematchAction: (action) => {
        if (action === 'REMATCH') {
          engineRef.current?.restartMatch()
        } else if (action === 'LOBBY') {
          const resetLobby: LobbyState = {
            ...lobbyRef.current,
            p1Ready: false,
            p2Ready: false,
            started: false,
          }
          setLobby(resetLobby)
          lobbyRef.current = resetLobby
          setScreen('LOBBY')
        }
      },
      onPeerDisconnected: () => {
        if (screenRef.current === 'GAME') {
          setPeerDroppedModal(true)
        } else if (screenRef.current === 'LOBBY') {
          const reset: LobbyState = {
            ...lobbyRef.current,
            p2Ready: false,
            started: false,
          }
          setLobby(reset)
          lobbyRef.current = reset
        }
      },
    })
  }, [getNetwork, startOnlineMatchFromLobby])

  // URL ?room=XXXX で直接開かれたら即入室画面へ
  useEffect(() => {
    if (initialRoomCode.length === 4) {
      const net = getNetwork()
      setRoomCode(initialRoomCode)
      setLobby(DEFAULT_LOBBY)
      lobbyRef.current = DEFAULT_LOBBY
      setScreen('LOBBY')
      net.join(initialRoomCode, false)
    }
  }, [initialRoomCode, getNetwork])

  // 3Dレンダラー & エンジン起動
  useEffect(() => {
    if (screen !== 'GAME' || !matchConfig || !viewportRef.current) return
    const net = matchConfig.mode === 'ONLINE' ? getNetwork() : null
    const engine = new TennisEngine(matchConfig, net, (snap) => {
      setSnapshot(snap)
    })
    engineRef.current = engine
    const detach = engine.attachContainer(viewportRef.current)

    return () => {
      detach()
      engineRef.current = null
    }
  }, [screen, matchConfig, getNetwork])

  // ロビー操作
  const joinRoom = (code: string, asHost: boolean) => {
    const net = getNetwork()
    setRoomCode(code)
    const fresh: LobbyState = { ...DEFAULT_LOBBY }
    setLobby(fresh)
    lobbyRef.current = fresh
    setScreen('LOBBY')
    net.join(code, asHost)
  }

  const updateHostLobby = (patch: Partial<LobbyState>) => {
    const net = getNetwork()
    const next: LobbyState = { ...lobbyRef.current, ...patch }
    if (next.p1Ready && next.p2Ready && connStatus === 'CONNECTED') {
      next.started = true
    }
    setLobby(next)
    lobbyRef.current = next
    net.sendLobbyState(next)
    if (next.started) {
      startOnlineMatchFromLobby(next, 'P1')
    }
  }

  const handleChangeMyChar = (charId: CharacterId) => {
    if (myRole === 'P1') {
      updateHostLobby({ p1Char: charId })
    } else {
      const next = { ...lobbyRef.current, p2Char: charId }
      setLobby(next)
      lobbyRef.current = next
      getNetwork().sendLobbyPick(charId, next.p2Ready)
    }
  }

  const handleToggleReady = () => {
    if (myRole === 'P1') {
      updateHostLobby({ p1Ready: !lobbyRef.current.p1Ready })
    } else {
      const nextReady = !lobbyRef.current.p2Ready
      const next = { ...lobbyRef.current, p2Ready: nextReady }
      setLobby(next)
      lobbyRef.current = next
      getNetwork().sendLobbyPick(next.p2Char, nextReady)
    }
  }

  const handleLeaveOnline = () => {
    getNetwork().leave()
    setPeerDroppedModal(false)
    setScreen('TITLE')
  }

  const handleStartCpu = (opts: {
    difficulty: Difficulty
    myChar: CharacterId
    cpuChar: CharacterId
    courtId: CourtId
    format: MatchFormat
  }) => {
    const cfg: MatchConfig = {
      mode: 'CPU',
      myRole: 'P1',
      p1Char: opts.myChar,
      p2Char: opts.cpuChar,
      courtId: opts.courtId,
      format: opts.format,
      difficulty: opts.difficulty,
    }
    setMatchConfig(cfg)
    setSnapshot({
      phase: 'SERVE_WAIT',
      score: createInitialScore(cfg.format),
      p1Char: cfg.p1Char,
      p2Char: cfg.p2Char,
      courtId: cfg.courtId,
      myRole: 'P1',
      mode: 'CPU',
      bannerText: null,
      banner: null,
      serveHint: null,
      serveGauge: null,
      p1ChargeLv: 0,
      p2ChargeLv: 0,
      rallyCount: 0,
      shotFeedback: null,
      inputState: {
        left: false,
        right: false,
        btnA: false,
        btnB: false,
        btnFlat: false,
        activeShot: null,
        isCharging: false,
        chargeLv: 0,
      },
    })
    setScreen('GAME')
  }

  const handleRematch = () => {
    sound.playUiClick()
    if (matchConfig?.mode === 'ONLINE') {
      getNetwork().sendRematchAction('REMATCH')
    }
    engineRef.current?.restartMatch()
  }

  const handleReturnLobby = () => {
    sound.playUiClick()
    const resetLobby: LobbyState = {
      ...lobbyRef.current,
      p1Ready: false,
      p2Ready: false,
      started: false,
    }
    setLobby(resetLobby)
    lobbyRef.current = resetLobby
    getNetwork().sendRematchAction('LOBBY')
    setScreen('LOBBY')
  }

  const handleExitGame = () => {
    sound.playUiClick()
    if (matchConfig?.mode === 'ONLINE') {
      getNetwork().leave()
    }
    setPeerDroppedModal(false)
    setScreen('TITLE')
  }

  const handleToggleMute = () => {
    const next = !muted
    setMuted(next)
    sound.setMuted(next)
  }

  if (screen === 'TITLE') {
    return (
      <TitleScreen
        initialRoomCode={initialRoomCode}
        onCreateOnlineRoom={(code) => joinRoom(code, true)}
        onJoinOnlineRoom={(code) => joinRoom(code, false)}
        onOpenCpuSetup={() => setScreen('CPU_SETUP')}
      />
    )
  }

  if (screen === 'CPU_SETUP') {
    return <CpuSetupScreen onBack={() => setScreen('TITLE')} onStart={handleStartCpu} />
  }

  if (screen === 'LOBBY') {
    return (
      <LobbyScreen
        roomCode={roomCode}
        status={connStatus}
        myRole={myRole}
        pingMs={pingMs}
        lobby={lobby}
        onChangeCourt={(courtId) => updateHostLobby({ courtId })}
        onChangeFormat={(format) => updateHostLobby({ format })}
        onChangeMyChar={handleChangeMyChar}
        onToggleReady={handleToggleReady}
        onLeave={handleLeaveOnline}
      />
    )
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#091526] select-none touch-none">
      <div ref={viewportRef} className="h-full w-full touch-none" />

      {snapshot && (
        <GameHud
          snapshot={snapshot}
          pingMs={pingMs}
          connStatus={connStatus}
          muted={muted}
          showTouchUi={showTouchUi}
          showKeyGuide={showKeyGuide}
          onToggleMute={handleToggleMute}
          onToggleTouchUi={() => setShowTouchUi((v) => !v)}
          onToggleKeyGuide={() => setShowKeyGuide((v) => !v)}
          onExit={handleExitGame}
        />
      )}

      {showTouchUi && snapshot && snapshot.phase !== 'MATCH_OVER' && (
        <TouchControls
          onAimChange={(dir) => engineRef.current?.setTouchAim(dir)}
          onButtonPress={(btn) => engineRef.current?.pressTouchButton(btn)}
          onButtonRelease={(btn) => engineRef.current?.releaseTouchButton(btn)}
        />
      )}

      {snapshot && snapshot.phase === 'MATCH_OVER' && (
        <ResultOverlay
          snapshot={snapshot}
          onRematch={handleRematch}
          onBackToLobby={matchConfig?.mode === 'ONLINE' ? handleReturnLobby : undefined}
          onBackToTitle={handleExitGame}
        />
      )}

      {peerDroppedModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-rose-400/40 bg-slate-900 p-5 text-center shadow-2xl">
            <h3 className="text-lg font-black text-rose-400">接続が切断されました</h3>
            <p className="mt-1.5 text-xs text-slate-300">
              相手プレイヤーが退出したか、通信が切れました。
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setPeerDroppedModal(false)
                  setScreen('LOBBY')
                  getNetwork().join(roomCode, myRole === 'P1')
                }}
                className="w-full cursor-pointer rounded-xl bg-sky-500 py-2 text-xs font-extrabold text-white hover:bg-sky-400"
              >
                同じルームで再接続を試す
              </button>
              <button
                type="button"
                onClick={handleExitGame}
                className="w-full cursor-pointer rounded-xl border border-white/15 bg-slate-800 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700"
              >
                タイトルへ戻る
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
