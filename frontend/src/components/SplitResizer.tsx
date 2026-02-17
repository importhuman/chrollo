import { useCallback, useRef } from 'react'

type Props = {
  position: number
  onPositionChange: (position: number) => void
}

const MIN_POSITION = 30
const MAX_POSITION = 70

export default function SplitResizer({ position, onPositionChange }: Props) {
  const isDragging = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    isDragging.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }, [])

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging.current || !containerRef.current) return

      const container = containerRef.current.parentElement
      if (!container) return

      const containerRect = container.getBoundingClientRect()
      const newPosition = ((e.clientX - containerRect.left) / containerRect.width) * 100

      if (newPosition >= MIN_POSITION && newPosition <= MAX_POSITION) {
        onPositionChange(Math.round(newPosition))
      }
    },
    [onPositionChange],
  )

  const handleMouseUp = useCallback(() => {
    isDragging.current = false
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }, [])

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    e.preventDefault()
    isDragging.current = true
  }, [])

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!isDragging.current || !containerRef.current) return

      const container = containerRef.current.parentElement
      if (!container) return

      const touch = e.touches[0]
      const containerRect = container.getBoundingClientRect()
      const newPosition = ((touch.clientX - containerRect.left) / containerRect.width) * 100

      if (newPosition >= MIN_POSITION && newPosition <= MAX_POSITION) {
        onPositionChange(Math.round(newPosition))
      }
    },
    [onPositionChange],
  )

  const handleTouchEnd = useCallback(() => {
    isDragging.current = false
  }, [])

  return (
    <div
      ref={containerRef}
      className="relative w-1 cursor-col-resize select-none hover:bg-[var(--accent)]/30 active:bg-[var(--accent)]/50"
      style={{ backgroundColor: 'var(--border-strong)' }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={position}
      aria-valuemin={MIN_POSITION}
      aria-valuemax={MAX_POSITION}
      tabIndex={0}
    >
      <div className="absolute inset-y-0 -left-1 -right-1 flex items-center justify-center">
        <span
          className="pointer-events-none rounded px-0.5 py-1 text-xs opacity-0 transition-opacity group-hover:opacity-100"
          style={{ color: 'var(--text-muted)' }}
        >
          ↔
        </span>
      </div>
    </div>
  )
}
