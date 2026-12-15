import { useRef, useState } from 'react'
import { AimDir } from '../game/types'

interface TouchControlsProps {
  onAimChange: (dir: AimDir) => void
  onButtonPress: (btn: 'A' | 'B' | 'flat' | 'lob' | 'drop') => void
  onButtonRelease: (btn: 'A' | 'B' | 'flat' | 'lob' | 'drop') => void
}

export function TouchControls({ onAimChange, onButtonPress, onButtonRelease }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null)
  const aimPointerId = useRef<number | null>(null)
  const [activeAim, setActiveAim] = useState<AimDir>(0)
  const [pressedBtns, setPressedBtns] = useState<Record<string, boolean>>({})

  const updateAimFromPointer = (clientX: number) => {
    const el = padRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const relX = (clientX - rect.left) / Math.max(1, rect.width)
    const dir: AimDir = relX < 0.45 ? -1 : relX > 0.55 ? 1 : 0
    setActiveAim(dir)
    onAimChange(dir)
  }

  const handleAimDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    aimPointerId.current = e.pointerId
    updateAimFromPointer(e.clientX)
  }

  const handleAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return
    e.preventDefault()
    updateAimFromPointer(e.clientX)
  }

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return
    e.preventDefault()
    aimPointerId.current = null
    setActiveAim(0)
    onAimChange(0)
  }

  const makeBtnHandlers = (btn: 'A' | 'B' | 'flat' | 'lob' | 'drop') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      setPressedBtns((prev) => ({ ...prev, [btn]: true }))
      onButtonPress(btn)
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      setPressedBtns((prev) => ({ ...prev, [btn]: false }))
      onButtonRelease(btn)
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      setPressedBtns((prev) => ({ ...prev, [btn]: false }))
      onButtonRelease(btn)
    },
  })

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pb-3 sm:px-6 sm:pb-5">
      {/* 左下：左右打ち分けパッド（スライド入力対応） */}
      <div
        ref={padRef}
        onPointerDown={handleAimDown}
        onPointerMove={handleAimMove}
        onPointerUp={handleAimUp}
        onPointerCancel={handleAimUp}
        className="pointer-events-auto flex h-16 w-36 select-none items-center justify-between gap-1.5 rounded-2xl border border-white/25 bg-slate-950/45 p-1.5 backdrop-blur-sm touch-none sm:h-18 sm:w-42"
      >
        <div
          className={`flex h-full flex-1 items-center justify-center rounded-xl text-xl font-black transition ${
            activeAim === -1 ? 'bg-amber-400/75 text-slate-950 scale-95' : 'bg-white/15 text-white'
          }`}
        >
          ◀
        </div>
        <div
          className={`flex h-full flex-1 items-center justify-center rounded-xl text-xl font-black transition ${
            activeAim === 1 ? 'bg-amber-400/75 text-slate-950 scale-95' : 'bg-white/15 text-white'
          }`}
        >
          ▶
        </div>
      </div>

      {/* 右下：補助ボタン（上段）＋ A/Bメインボタン（下段） */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
        {/* 誤爆防止の補助ショットボタン */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            {...makeBtnHandlers('flat')}
            className={`cursor-pointer rounded-full border border-purple-300/60 px-3 py-1.5 text-[11px] font-extrabold text-white shadow backdrop-blur-sm transition ${
              pressedBtns.flat ? 'bg-purple-500 scale-95' : 'bg-purple-600/55 hover:bg-purple-500/70'
            }`}
          >
            フラット
          </button>
          <button
            type="button"
            {...makeBtnHandlers('lob')}
            className={`cursor-pointer rounded-full border border-yellow-300/60 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 shadow backdrop-blur-sm transition ${
              pressedBtns.lob ? 'bg-yellow-400 scale-95' : 'bg-yellow-400/65 hover:bg-yellow-400/80'
            }`}
          >
            ロブ
          </button>
          <button
            type="button"
            {...makeBtnHandlers('drop')}
            className={`cursor-pointer rounded-full border border-cyan-300/60 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 shadow backdrop-blur-sm transition ${
              pressedBtns.drop ? 'bg-cyan-400 scale-95' : 'bg-cyan-400/65 hover:bg-cyan-400/80'
            }`}
          >
            ドロップ
          </button>
        </div>

        {/* 大きめの A / B メインボタン */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            {...makeBtnHandlers('B')}
            className={`cursor-pointer flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-sky-300/80 text-white shadow-lg backdrop-blur-sm transition sm:h-18 sm:w-18 ${
              pressedBtns.B ? 'bg-sky-500 scale-92' : 'bg-sky-600/65 hover:bg-sky-500/80'
            }`}
          >
            <span className="text-lg font-black leading-none">B</span>
            <span className="text-[10px] font-bold">スライス</span>
          </button>

          <button
            type="button"
            {...makeBtnHandlers('A')}
            className={`cursor-pointer flex h-18 w-18 flex-col items-center justify-center rounded-full border-2 border-rose-300/80 text-white shadow-lg backdrop-blur-sm transition sm:h-20 sm:w-20 ${
              pressedBtns.A ? 'bg-rose-500 scale-92' : 'bg-rose-600/70 hover:bg-rose-500/85'
            }`}
          >
            <span className="text-xl font-black leading-none">A</span>
            <span className="text-[10px] font-bold">トップ</span>
          </button>
        </div>
      </div>
    </div>
  )
}
