import { CHARACTERS, COURTS, SHOT_PARAMS } from '../game/constants'
import { ConnectionStatus } from '../game/network'
import { formatPointLabel } from '../game/scoring'
import { GameSnapshot } from '../game/types'

interface GameHudProps {
  snapshot: GameSnapshot
  pingMs: number | null
  connStatus: ConnectionStatus
  muted: boolean
  showTouchUi: boolean
  showKeyGuide: boolean
  onToggleMute: () => void
  onToggleTouchUi: () => void
  onToggleKeyGuide: () => void
  onExit: () => void
}

export function GameHud({
  snapshot,
  pingMs,
  connStatus,
  muted,
  showTouchUi,
  showKeyGuide,
  onToggleMute,
  onToggleTouchUi,
  onToggleKeyGuide,
  onExit,
}: GameHudProps) {
  const {
    score,
    myRole,
    p1Char,
    p2Char,
    courtId,
    mode,
    phase,
    serveHint,
    banner,
    serveGauge,
    rallyCount,
    shotFeedback,
    inputState,
  } = snapshot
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

  const isServePhase = phase === 'SERVE_WAIT' || phase === 'SERVE_TOSS'
  const isHotRally = rallyCount >= 10

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-1.5 p-2 sm:p-3">
        <div className="flex w-full max-w-3xl items-start justify-between gap-2">
          {/* スコアボード + ラリーカウンター */}
          <div className="flex flex-col items-start gap-1.5">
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

            {/* 3ラリー以上継続時のラリーカウンター */}
            {rallyCount >= 3 && (
              <div
                className={`rounded-full border px-2.5 py-0.5 text-xs font-black italic tracking-wide shadow backdrop-blur-sm transition-colors ${
                  isHotRally
                    ? 'border-orange-300 bg-gradient-to-r from-orange-600/90 to-rose-600/90 text-yellow-200 animate-pulse'
                    : 'border-sky-300/40 bg-slate-950/75 text-sky-200'
                }`}
              >
                {rallyCount} RALLY!
              </div>
            )}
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
              onClick={onToggleKeyGuide}
              className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold backdrop-blur-md transition ${
                showKeyGuide
                  ? 'border-sky-400/50 bg-sky-950/80 text-sky-200'
                  : 'border-white/15 bg-slate-950/75 text-slate-400 hover:bg-slate-800'
              }`}
              title="キーボードガイド表示切替"
            >
              ⌨️
            </button>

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
            <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-amber-300 via-purple-500 to-purple-600/80" />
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
        <div className="pointer-events-none absolute inset-x-0 top-[28%] z-20 flex flex-col items-center text-center px-4">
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

      {/* ショット種別 & タイミング小ラベル（打球時の手応えフィードバック） */}
      {shotFeedback && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4 ${
            showTouchUi ? 'bottom-28 sm:bottom-32' : showKeyGuide ? 'bottom-16 sm:bottom-18' : 'bottom-6'
          }`}
        >
          <div className="flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/85 px-3 py-1 shadow-lg backdrop-blur-sm">
            <span className="text-xs font-black italic tracking-wide sm:text-sm" style={{ color: shotFeedback.color }}>
              {shotFeedback.text}
            </span>
            {shotFeedback.subText && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                  shotFeedback.subText === 'JUST!'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                {shotFeedback.subText}
              </span>
            )}
          </div>
        </div>
      )}

      {/* PC向けキーボード操作ガイド（リアルタイム点灯付き・画面下部中央） */}
      {showKeyGuide && phase !== 'MATCH_OVER' && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-2 ${
            showTouchUi ? 'bottom-20 sm:bottom-24' : 'bottom-2.5'
          }`}
        >
          <div className="flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur-sm">
            {isServePhase ? (
              <>
                <div
                  className={`flex items-center gap-1 rounded-md border px-2 py-0.5 transition ${
                    inputState.left || inputState.right
                      ? 'scale-105 border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <span className={`font-mono font-bold ${inputState.left ? 'text-yellow-300' : ''}`}>[A/←]</span>
                  <span className={`font-mono font-bold ${inputState.right ? 'text-yellow-300' : ''}`}>[D/→]</span>
                  <span className="text-slate-300">位置・コース</span>
                </div>

                <div
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-bold transition ${
                    inputState.btnA || inputState.btnB
                      ? 'scale-105 border-purple-300 bg-purple-500/35 text-white shadow-[0_0_10px_rgba(168,85,247,0.6)]'
                      : 'border-purple-400/40 bg-purple-500/15 text-purple-200'
                  }`}
                >
                  <span className="font-mono">[Space / J / K]</span>
                  <span>トス＆サーブ（頂点でNICE!）</span>
                </div>
              </>
            ) : (
              <>
                {/* 左右打ち分け */}
                <div className="flex items-center gap-1">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono font-bold transition ${
                      inputState.left
                        ? 'scale-105 border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_8px_#fbbf24]'
                        : 'border-white/20 bg-white/5 text-slate-300'
                    }`}
                  >
                    A/←
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono font-bold transition ${
                      inputState.right
                        ? 'scale-105 border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_8px_#fbbf24]'
                        : 'border-white/20 bg-white/5 text-slate-300'
                    }`}
                  >
                    D/→
                  </span>
                  <span className="text-[10px] text-slate-300">打ち分け</span>
                </div>

                {/* トップスピン（赤） */}
                <KeyBadge
                  keys="J / Z"
                  label="トップ"
                  color={SHOT_PARAMS.topspin.color}
                  active={inputState.btnA || inputState.activeShot === 'topspin'}
                />

                {/* スライス（青） */}
                <KeyBadge
                  keys="K / X"
                  label="スライス"
                  color={SHOT_PARAMS.slice.color}
                  active={inputState.btnB || inputState.activeShot === 'slice'}
                />

                {/* フラット（紫） */}
                <KeyBadge
                  keys="L / C / J+K"
                  label="フラット"
                  color={SHOT_PARAMS.flat.color}
                  active={inputState.btnFlat || inputState.activeShot === 'flat'}
                />

                {/* ロブ（黄） */}
                <KeyBadge
                  keys="J→K"
                  label="ロブ"
                  color={SHOT_PARAMS.lob.color}
                  active={inputState.activeShot === 'lob'}
                />

                {/* ドロップ（水色） */}
                <KeyBadge
                  keys="K→J"
                  label="ドロップ"
                  color={SHOT_PARAMS.drop.color}
                  active={inputState.activeShot === 'drop'}
                />

                {/* チャージ状態 */}
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                    inputState.isCharging
                      ? inputState.chargeLv === 2
                        ? 'scale-105 border-yellow-300 bg-yellow-400/30 text-yellow-200 shadow-[0_0_10px_#facc15]'
                        : 'scale-105 border-sky-300 bg-sky-400/25 text-sky-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                  }`}
                >
                  {inputState.isCharging
                    ? inputState.chargeLv === 2
                      ? '⚡MAXチャージ!'
                      : '⚡チャージ中(減速)'
                    : '長押しで強打(移動減速)'}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function KeyBadge({
  keys,
  label,
  color,
  active,
}: {
  keys: string
  label: string
  color: string
  active: boolean
}) {
  return (
    <div
      className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition ${
        active ? 'scale-105 font-black text-white' : 'bg-white/5 font-bold text-slate-200'
      }`}
      style={{
        borderColor: active ? color : `${color}66`,
        backgroundColor: active ? `${color}55` : undefined,
        boxShadow: active ? `0 0 10px ${color}` : undefined,
      }}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      <span className="font-mono text-[10px]">[{keys}]</span>
      <span className="text-[10px]">{label}</span>
    </div>
  )
}
