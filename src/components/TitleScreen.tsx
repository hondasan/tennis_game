import { useState } from 'react'
import { sound } from '../game/sound'

interface TitleScreenProps {
  initialRoomCode: string
  onCreateOnlineRoom: (code: string) => void
  onJoinOnlineRoom: (code: string) => void
  onOpenCpuSetup: () => void
}

function generateRoomCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export function TitleScreen({
  initialRoomCode,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onOpenCpuSetup,
}: TitleScreenProps) {
  const [roomInput, setRoomInput] = useState(initialRoomCode)
  const [error, setError] = useState('')

  const handleJoin = () => {
    sound.unlock()
    sound.playUiClick()
    const clean = roomInput.trim().toUpperCase()
    if (clean.length !== 4) {
      setError('4文字のルームコードを入力してください')
      return
    }
    setError('')
    onJoinOnlineRoom(clean)
  }

  const handleCreate = () => {
    sound.unlock()
    sound.playUiClick()
    onCreateOnlineRoom(generateRoomCode())
  }

  return (
    <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f3a] via-[#12335e] to-[#081526] p-3 text-slate-100">
      {/* 背景コート装飾ライン */}
      <div className="pointer-events-none absolute inset-0 opacity-15">
        <div className="absolute inset-x-8 top-1/2 h-0.5 bg-white" />
        <div className="absolute inset-y-8 left-1/2 w-0.5 bg-white" />
        <div className="absolute inset-6 rounded-xl border-2 border-white" />
      </div>

      <div className="relative z-10 flex w-full max-w-md flex-col gap-3 rounded-2xl border border-white/15 bg-slate-900/85 p-4 shadow-2xl backdrop-blur-md sm:p-6">
        {/* タイトルロゴ */}
        <div className="text-center">
          <div className="inline-block rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-bold tracking-wider text-amber-300 border border-amber-400/40">
            ONLINE P2P TENNIS
          </div>
          <h1 className="mt-1 bg-gradient-to-r from-yellow-300 via-amber-400 to-rose-400 bg-clip-text text-3xl font-black italic tracking-tight text-transparent sm:text-4xl">
            STAR COURT 64
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            オート移動 × チャージ駆け引き！ブラウザだけで2人対戦
          </p>
        </div>

        {/* オンライン対戦カード */}
        <div className="rounded-xl border border-sky-400/30 bg-sky-950/40 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold text-sky-300">🌐 オンライン対戦（2P P2P）</span>
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
              常に手前視点
            </span>
          </div>

          <button
            type="button"
            onClick={handleCreate}
            className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 py-2.5 text-sm font-extrabold text-white shadow-lg transition active:scale-[0.98] hover:brightness-110"
          >
            ルームを作って招待する
          </button>

          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              maxLength={4}
              value={roomInput}
              onChange={(e) => {
                setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                setError('')
              }}
              placeholder="コード4桁"
              className="w-28 flex-1 rounded-lg border border-slate-600 bg-slate-950/80 px-3 py-2 text-center font-mono text-base font-bold tracking-widest text-amber-300 placeholder:text-xs placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleJoin}
              className="cursor-pointer rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 transition active:scale-[0.98] hover:bg-emerald-400"
            >
              入室する
            </button>
          </div>
          {error && <p className="mt-1.5 text-xs font-semibold text-rose-400">{error}</p>}
        </div>

        {/* CPU対戦ボタン */}
        <button
          type="button"
          onClick={() => {
            sound.unlock()
            sound.playUiClick()
            onOpenCpuSetup()
          }}
          className="w-full cursor-pointer rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/90 to-orange-500/90 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition active:scale-[0.98] hover:brightness-110"
        >
          🎾 CPU対戦（1Pソロ／練習）
        </button>

        {/* 操作早見表 */}
        <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 text-[11px] leading-relaxed text-slate-300">
          <div className="font-bold text-slate-100 mb-1">操作ガイド（キーボード / タッチ両対応）</div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            <div><span className="font-mono text-amber-300">A/D, ←/→</span> : 左右打ち分け</div>
            <div><span className="font-mono text-rose-400">J / Z</span> : A トップスピン</div>
            <div><span className="font-mono text-sky-400">K / X</span> : B スライス</div>
            <div><span className="font-mono text-purple-400">L / C / A+B</span> : フラット</div>
            <div><span className="font-mono text-yellow-300">A→B</span> : ロブ</div>
            <div><span className="font-mono text-cyan-300">B→A</span> : ドロップ</div>
          </div>
          <div className="mt-1 text-[10px] text-slate-400">
            ※長押しでチャージ強打（チャージ中は移動速度35%に低下！）
          </div>
        </div>
      </div>
    </div>
  )
}
