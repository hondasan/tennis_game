import { CHARACTERS, COURTS } from '../game/constants'
import { ConnectionStatus } from '../game/network'
import { formatPointLabel } from '../game/scoring'
import { GameSnapshot } from '../game/types'

interface GameHudProps {
  snapshot: GameSnapshot
  pingMs: number | null
  connStatus: ConnectionStatus
  muted: boolean
  showTouchUi: boolean
  onToggleMute: () => void
  onToggleTouchUi: () => void
  onExit: () => void
}

export function GameHud({
  snapshot,
  pingMs,
  connStatus,
  muted,
  showTouchUi,
  onToggleMute,
  onToggleTouchUi,
  onExit,
}: GameHudProps) {
  const { score, myRole, p1Char, p2Char, courtId, mode, serveHint, banner, serveGauge } = snapshot
  const [p1Pt, p2Pt] = formatPointLabel(score.p1Points, score.p2Points, score.isTiebreak)

  const myIsP1 = myRole === 'P1'
  const myName = myIsP1 ? CHARACTERS[p1Char].shortName : CHARACTERS[p2Char].shortName
  const oppName = myIsP1 ? CHARACTERS[p2Char].shortName : CHARACTERS[p1Char].shortName
  const myColor = myIsP1 ? CHARACTERS[p1Char].color : CHARACTERS[p2Char].color
  const oppColor = myIsP1 ? CHARACTERS[p2Char].color : CHARACTERS[p1Char].color
  const myGames = myIsP1 ? score.p1Games : score.p2Games
  const oppGames = myIsP1 ? score.p2Games : score.p1Games
  const myPoint = myIsP1 ? p1Pt : p2Pt
  const oppPoint = myIsP1 ? p2Pt : p1Pt
  const iServe = score.server === myRole

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-1.5 p-2 sm:p-3">
        <div className="flex w-full max-w-3xl items-start justify-between gap-2">
          {/* スコアボード */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/75 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
            {/* 自分 (YOU) */}
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border border-white/80" style={{ backgroundColor: myColor }} />
              <div className="leading-tight">
                <div className="flex items-center gap-1 text-[10px] font-bold text-sky-300">
                  <span>YOU ({myName})</span>
                  {iServe && <span className="inline-block h-2 w-2 rounded-full bg-yellow-300" title="サーブ権" />}
                </div>
                <div className="text-xs font-extrabold text-white">
                  G: <span className="text-amber-300">{myGames}</span>
                </div>
              </div>
              <div className="ml-1 min-w-[2.1rem] rounded-md bg-sky-500/25 px-1.5 py-0.5 text-center font-mono text-base font-black text-white">
                {myPoint}
              </div>
            </div>

            <span className="text-xs font-black text-slate-400">VS</span>

            {/* 相手 (OPP / CPU) */}
            <div className="flex items-center gap-1.5">
              <div className="mr-1 min-w-[2.1rem] rounded-md bg-rose-500/25 px-1.5 py-0.5 text-center font-mono text-base font-black text-white">
                {oppPoint}
              </div>
              <div className="leading-tight text-right">
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-rose-300">
                  {!iServe && <span className="inline-block h-2 w-2 rounded-full bg-yellow-300" title="サーブ権" />}
                  <span>
                    {mode === 'CPU' ? 'CPU' : 'OPP'} ({oppName})
                  </span>
                </div>
                <div className="text-xs font-extrabold text-white">
                  G: <span className="text-amber-300">{oppGames}</span>
                </div>
              </div>
              <span className="h-3 w-3 rounded-full border border-white/80" style={{ backgroundColor: oppColor }} />
            </div>
          </div>

          {/* 右上ステータス＆ボタン */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {mode === 'ONLINE' && (
              <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-[11px] font-bold backdrop-blur-md">
                <span
                  className={`h-2 w-2 rounded-full ${connStatus === 'CONNECTED' ? 'bg-emerald-400' : 'bg-rose-500'}`}
                />
                <span className="font-mono text-slate-200">{pingMs !== null ? `${pingMs}ms` : '--ms'}</span>
              </div>
            )}

            <div className="hidden rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-[10px] font-bold text-slate-300 backdrop-blur-md sm:block">
              {COURTS[courtId].name}
              {score.isTiebreak ? ' • TB' : ''}
            </div>

            <button
              type="button"
              onClick={onToggleTouchUi}
              className="cursor-pointer rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-[11px] font-bold text-slate-200 backdrop-blur-md hover:bg-slate-800"
              title="タッチUI表示切替"
            >
              {showTouchUi ? '🎮ON' : '🎮OFF'}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="cursor-pointer rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-xs font-bold text-slate-200 backdrop-blur-md hover:bg-slate-800"
              title="サウンド切替"
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-950/75 px-2.5 py-1 text-[11px] font-bold text-rose-200 backdrop-blur-md hover:bg-rose-900"
            >
              終了
            </button>
          </div>
        </div>

        {/* サーブヒント／ステータスバー */}
        {serveHint && (
          <div className="rounded-full border border-amber-300/40 bg-slate-950/75 px-3.5 py-1 text-xs font-extrabold text-amber-200 shadow backdrop-blur-sm">
            {serveHint}
          </div>
        )}
      </div>

      {/* トス高さ連動サーブタイミングゲージ */}
      {serveGauge?.active && (
        <div className="pointer-events-none absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 sm:right-10">
          <div className="rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-black text-purple-300 border border-purple-400/40">
            NICE
          </div>
          <div className="relative h-36 w-4 overflow-hidden rounded-full border-2 border-slate-300/80 bg-slate-950/80 shadow-lg">
            {/* 頂点NICEゾーン（上部 86%〜100%） */}
            <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-amber-300 via-purple-500 to-purple-600/80" />
            {/* トス位置インジケータ */}
            <div
              className={`absolute inset-x-0 h-2 -translate-y-1/2 rounded-full transition-colors ${
                serveGauge.inNiceZone ? 'bg-yellow-300 shadow-[0_0_10px_#fde047]' : 'bg-white'
              }`}
              style={{ bottom: `${Math.round(serveGauge.heightRatio * 94)}%` }}
            />
          </div>
        </div>
      )}

      {/* 中央テロップ演出 */}
      {banner && (
        <div className="pointer-events-none absolute inset-x-0 top-[30%] z-20 flex flex-col items-center text-center px-4">
          <div
            className="text-4xl font-black italic tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] sm:text-5xl"
            style={{
              color: banner.color,
              WebkitTextStroke: '2px rgba(9, 15, 30, 0.92)',
            }}
          >
            {banner.text}
          </div>
          {banner.subText && (
            <div className="mt-1 rounded-full bg-slate-950/75 px-3 py-0.5 text-xs font-extrabold text-slate-100 shadow sm:text-sm">
              {banner.subText}
            </div>
          )}
        </div>
      )}
    </>
  )
}
