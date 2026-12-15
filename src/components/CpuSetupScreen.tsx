import { useState } from 'react'
import { CHARACTER_LIST, COURT_LIST, FORMAT_LABELS } from '../game/constants'
import { sound } from '../game/sound'
import { CharacterId, CourtId, Difficulty, MatchFormat } from '../game/types'

interface CpuSetupScreenProps {
  onBack: () => void
  onStart: (opts: {
    difficulty: Difficulty
    myChar: CharacterId
    cpuChar: CharacterId
    courtId: CourtId
    format: MatchFormat
  }) => void
}

const DIFF_LABELS: Array<{ id: Difficulty; label: string }> = [
  { id: 'easy', label: 'かんたん' },
  { id: 'normal', label: 'ふつう' },
  { id: 'hard', label: 'つよい' },
]

export function CpuSetupScreen({ onBack, onStart }: CpuSetupScreenProps) {
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [myChar, setMyChar] = useState<CharacterId>('allround')
  const [cpuChar, setCpuChar] = useState<CharacterId>('speed')
  const [courtId, setCourtId] = useState<CourtId>('hard')
  const [format, setFormat] = useState<MatchFormat>('games2')

  return (
    <div className="flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f3a] to-[#081526] p-3 text-slate-100">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-2.5 overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/90 p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick()
              onBack()
            }}
            className="cursor-pointer rounded-lg border border-white/15 bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            ← 戻る
          </button>
          <h2 className="text-base font-extrabold text-amber-300">CPU対戦 セッティング</h2>
          <div className="w-14" />
        </div>

        {/* 難易度 */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">CPUの強さ</div>
          <div className="grid grid-cols-3 gap-1.5">
            {DIFF_LABELS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  sound.playUiClick()
                  setDifficulty(d.id)
                }}
                className={`cursor-pointer rounded-lg border py-1.5 text-xs font-bold transition ${
                  difficulty === d.id
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* 自キャラ */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">自分のキャラクター（手前）</div>
          <div className="grid grid-cols-5 gap-1">
            {CHARACTER_LIST.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  sound.playUiClick()
                  setMyChar(c.id)
                }}
                className={`cursor-pointer flex flex-col items-center rounded-lg border p-1.5 text-center transition ${
                  myChar === c.id
                    ? 'border-white bg-white/15 shadow'
                    : 'border-white/10 bg-slate-800/60 opacity-80 hover:opacity-100'
                }`}
              >
                <span className="h-4 w-4 rounded-full border border-white/60" style={{ backgroundColor: c.color }} />
                <span className="mt-1 text-[10px] font-bold leading-tight">{c.shortName}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-sky-300">{CHARACTER_LIST.find((c) => c.id === myChar)?.description}</p>
        </div>

        {/* 相手キャラ */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">CPUのキャラクター（奥）</div>
          <div className="grid grid-cols-5 gap-1">
            {CHARACTER_LIST.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  sound.playUiClick()
                  setCpuChar(c.id)
                }}
                className={`cursor-pointer flex flex-col items-center rounded-lg border p-1.5 text-center transition ${
                  cpuChar === c.id
                    ? 'border-amber-300 bg-amber-300/15 shadow'
                    : 'border-white/10 bg-slate-800/60 opacity-80 hover:opacity-100'
                }`}
              >
                <span className="h-4 w-4 rounded-full border border-white/60" style={{ backgroundColor: c.color }} />
                <span className="mt-1 text-[10px] font-bold leading-tight">{c.shortName}</span>
              </button>
            ))}
          </div>
        </div>

        {/* コート */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">コートタイプ</div>
          <div className="grid grid-cols-3 gap-1.5">
            {COURT_LIST.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => {
                  sound.playUiClick()
                  setCourtId(ct.id)
                }}
                className={`cursor-pointer rounded-lg border p-2 text-left transition ${
                  courtId === ct.id
                    ? 'border-emerald-400 bg-emerald-400/15'
                    : 'border-white/10 bg-slate-800/60 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: ct.surfaceColor }} />
                  <span className="text-xs font-extrabold">{ct.name}</span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-300 leading-tight">{ct.description}</div>
              </button>
            ))}
          </div>
        </div>

        {/* 試合形式 */}
        <div>
          <div className="mb-1 text-xs font-bold text-slate-300">試合形式</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['tiebreak', 'games2', 'set6'] as MatchFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => {
                  sound.playUiClick()
                  setFormat(fmt)
                }}
                className={`cursor-pointer rounded-lg border py-1.5 px-1 text-[11px] font-bold transition ${
                  format === fmt
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-white/10 bg-slate-800/60 text-slate-300'
                }`}
              >
                {FORMAT_LABELS[fmt]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.unlock()
            sound.playUiClick()
            onStart({ difficulty, myChar, cpuChar, courtId, format })
          }}
          className="mt-1 w-full cursor-pointer rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 py-3 text-sm font-black text-slate-950 shadow-lg transition active:scale-[0.98] hover:brightness-110"
        >
          試合スタート！
        </button>
      </div>
    </div>
  )
}
