import { CHARACTERS } from '../game/constants'
import { GameSnapshot } from '../game/types'

interface ResultOverlayProps {
  snapshot: GameSnapshot
  onRematch: () => void
  onBackToLobby?: () => void
  onBackToTitle: () => void
}

export function ResultOverlay({
  snapshot,
  onRematch,
  onBackToLobby,
  onBackToTitle,
}: ResultOverlayProps) {
  const { score, myRole, p1Char, p2Char, mode } = snapshot
  const winner = score.winner
  if (!winner) return null

  const iWon = winner === myRole
  const myIsP1 = myRole === 'P1'
  const myGames = myIsP1 ? score.p1Games : score.p2Games
  const oppGames = myIsP1 ? score.p2Games : score.p1Games
  const myCharName = CHARACTERS[myIsP1 ? p1Char : p2Char].name
  const oppCharName = CHARACTERS[myIsP1 ? p2Char : p1Char].name

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-white/20 bg-slate-900/95 p-5 text-center shadow-2xl">
        <div
          className={`rounded-full px-3 py-0.5 text-xs font-black tracking-wider ${
            iWon ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-700 text-slate-300'
          }`}
        >
          MATCH RESULT
        </div>

        <h2
          className={`text-3xl font-black italic ${
            iWon ? 'text-yellow-300' : 'text-rose-400'
          }`}
        >
          {iWon ? 'YOU WIN!' : 'YOU LOSE...'}
        </h2>

        <div className="w-full rounded-xl border border-white/10 bg-slate-950/70 p-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span>YOU ({myCharName})</span>
            <span>
              {mode === 'CPU' ? 'CPU' : 'OPP'} ({oppCharName})
            </span>
          </div>
          <div className="mt-1 flex items-center justify-center gap-4 font-mono text-2xl font-black">
            <span className="text-sky-300">{score.isTiebreak && score.format === 'tiebreak' ? (myIsP1 ? score.p1Points : score.p2Points) : myGames}</span>
            <span className="text-sm text-slate-500">-</span>
            <span className="text-rose-300">{score.isTiebreak && score.format === 'tiebreak' ? (myIsP1 ? score.p2Points : score.p1Points) : oppGames}</span>
          </div>
        </div>

        <div className="mt-1 flex w-full flex-col gap-2">
          <button
            type="button"
            onClick={onRematch}
            className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 py-2.5 text-sm font-black text-slate-950 shadow hover:brightness-110"
          >
            同じ設定でもう一戦！
          </button>

          {mode === 'ONLINE' && onBackToLobby && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full cursor-pointer rounded-xl border border-sky-400/40 bg-sky-500/20 py-2.5 text-sm font-bold text-sky-200 hover:bg-sky-500/30"
            >
              ロビーに戻ってキャラ・コート変更
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full cursor-pointer rounded-xl border border-white/15 bg-slate-800 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700"
          >
            タイトルへ戻る
          </button>
        </div>
      </div>
    </div>
  )
}
