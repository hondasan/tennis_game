import { useState } from 'react'
import { CHARACTER_LIST, CHARACTERS, COURT_LIST, COURTS, FORMAT_LABELS } from '../game/constants'
import { ConnectionStatus } from '../game/network'
import { sound } from '../game/sound'
import { CharacterId, CourtId, LobbyState, MatchFormat, PlayerRole } from '../game/types'

interface LobbyScreenProps {
  roomCode: string
  status: ConnectionStatus
  myRole: PlayerRole | null
  pingMs: number | null
  lobby: LobbyState
  onChangeCourt: (courtId: CourtId) => void
  onChangeFormat: (format: MatchFormat) => void
  onChangeMyChar: (charId: CharacterId) => void
  onToggleReady: () => void
  onLeave: () => void
}

export function LobbyScreen({
  roomCode,
  status,
  myRole,
  pingMs,
  lobby,
  onChangeCourt,
  onChangeFormat,
  onChangeMyChar,
  onToggleReady,
  onLeave,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false)

  const isHost = myRole === 'P1'
  const myChar = isHost ? lobby.p1Char : lobby.p2Char
  const oppChar = isHost ? lobby.p2Char : lobby.p1Char
  const myReady = isHost ? lobby.p1Ready : lobby.p2Ready
  const oppReady = isHost ? lobby.p2Ready : lobby.p1Ready

  const handleCopyInvite = async () => {
    sound.playUiClick()
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // fallback prompt
      window.prompt('招待URLをコピーしてください:', url)
    }
  }

  return (
    <div className="flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f3a] to-[#081526] p-3 text-slate-100">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/90 p-4 shadow-2xl">
        {/* ヘッダ */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick()
              onLeave()
            }}
            className="cursor-pointer rounded-lg border border-white/15 bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            ← 退出
          </button>
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                status === 'CONNECTED' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-ping'
              }`}
            />
            <span className="text-xs font-bold">
              {status === 'CONNECTED'
                ? `接続完了 (${myRole === 'P1' ? 'ホスト P1' : 'ゲスト P2'})${pingMs !== null ? ` • ${pingMs}ms` : ''}`
                : '相手の入室を待機中...'}
            </span>
          </div>
        </div>

        {/* ルームコード & 招待コピー */}
        <div className="flex items-center justify-between rounded-xl border border-sky-400/30 bg-sky-950/40 px-3.5 py-2.5">
          <div>
            <div className="text-[10px] font-bold text-sky-300">ROOM CODE</div>
            <div className="font-mono text-2xl font-black tracking-widest text-amber-300">{roomCode}</div>
          </div>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="cursor-pointer rounded-lg bg-sky-500 px-3 py-2 text-xs font-extrabold text-white shadow transition active:scale-95 hover:bg-sky-400"
          >
            {copied ? '✓ コピーしました' : '🔗 招待URLをコピー'}
          </button>
        </div>

        {/* プレイヤー準備状態 */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-sky-400/40 bg-slate-800/70 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-sky-300">あなた ({myRole ?? '...'})</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] ${
                  myReady ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {myReady ? 'READY!' : '選択中'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className="h-4 w-4 rounded-full border border-white"
                style={{ backgroundColor: CHARACTERS[myChar].color }}
              />
              <span className="text-sm font-extrabold">{CHARACTERS[myChar].name}</span>
            </div>
          </div>

          <div className="rounded-xl border border-rose-400/40 bg-slate-800/70 p-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-rose-300">あいて ({myRole === 'P1' ? 'P2' : 'P1'})</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] ${
                  status !== 'CONNECTED'
                    ? 'bg-slate-700 text-slate-400'
                    : oppReady
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-700 text-slate-300'
                }`}
              >
                {status !== 'CONNECTED' ? '待機中' : oppReady ? 'READY!' : '選択中'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className="h-4 w-4 rounded-full border border-white"
                style={{ backgroundColor: CHARACTERS[oppChar].color }}
              />
              <span className="text-sm font-extrabold">
                {status === 'CONNECTED' ? CHARACTERS[oppChar].name : '---'}
              </span>
            </div>
          </div>
        </div>

        {/* 自キャラ選択 */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">キャラクター選択</div>
          <div className="grid grid-cols-5 gap-1">
            {CHARACTER_LIST.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={myReady}
                onClick={() => {
                  sound.playUiClick()
                  onChangeMyChar(c.id)
                }}
                className={`cursor-pointer flex flex-col items-center rounded-lg border p-1.5 text-center transition disabled:opacity-50 ${
                  myChar === c.id
                    ? 'border-white bg-white/15 shadow'
                    : 'border-white/10 bg-slate-800/60 hover:bg-slate-800'
                }`}
              >
                <span className="h-4 w-4 rounded-full border border-white/60" style={{ backgroundColor: c.color }} />
                <span className="mt-1 text-[10px] font-bold leading-tight">{c.shortName}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-sky-300">{CHARACTERS[myChar].description}</p>
        </div>

        {/* コート＆試合形式（ホストが編集、ゲストは閲覧） */}
        <div className="rounded-xl border border-white/10 bg-slate-950/50 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">ルール設定</span>
            <span className="text-[10px] text-amber-300">
              {isHost ? '※あなたがホスト（変更可能）' : '※ホストが設定中'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 mb-2">
            {COURT_LIST.map((ct) => (
              <button
                key={ct.id}
                type="button"
                disabled={!isHost}
                onClick={() => {
                  sound.playUiClick()
                  onChangeCourt(ct.id)
                }}
                className={`cursor-pointer rounded-lg border py-1.5 px-2 text-xs font-bold transition disabled:cursor-default ${
                  lobby.courtId === ct.id
                    ? 'border-emerald-400 bg-emerald-400/20 text-emerald-200'
                    : 'border-white/10 bg-slate-800/50 text-slate-400'
                }`}
              >
                {ct.name}
              </button>
            ))}
          </div>
          <div className="mb-2 text-[10px] text-slate-400">{COURTS[lobby.courtId].description}</div>

          <div className="grid grid-cols-3 gap-1.5">
            {(['tiebreak', 'games2', 'set6'] as MatchFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={!isHost}
                onClick={() => {
                  sound.playUiClick()
                  onChangeFormat(fmt)
                }}
                className={`cursor-pointer rounded-lg border py-1.5 px-1 text-[10px] font-bold transition disabled:cursor-default ${
                  lobby.format === fmt
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-white/10 bg-slate-800/50 text-slate-400'
                }`}
              >
                {FORMAT_LABELS[fmt]}
              </button>
            ))}
          </div>
        </div>

        {/* READY ボタン */}
        <button
          type="button"
          disabled={status !== 'CONNECTED'}
          onClick={() => {
            sound.unlock()
            sound.playUiClick()
            onToggleReady()
          }}
          className={`w-full cursor-pointer rounded-xl py-3 text-sm font-black shadow-lg transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
            myReady
              ? 'bg-slate-700 text-amber-300 border border-amber-400/50 hover:bg-slate-600'
              : 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 hover:brightness-110'
          }`}
        >
          {status !== 'CONNECTED'
            ? '相手の接続を待っています...'
            : myReady
              ? 'READY 解除（相手の準備待ち）'
              : 'READY!（準備完了）'}
        </button>
      </div>
    </div>
  )
}
