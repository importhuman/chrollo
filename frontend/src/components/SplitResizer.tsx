import { useCallback, useEffect, useRef } from 'react'

type Props = {
  position: number
  onPositionChange: (position: number) => void
}

const MIN_POSITION = 30
const MAX_POSITION = 70

export default function SplitResizer({ position, onPositionChange }: Props) {
  const isDragging = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const startXRef = useRef(0)
  const startPositionRef = useRef(position)

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      isDragging.current = true
      startXRef.current = e.clientX
      startPositionRef.current = position
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    },
    [position],
  )

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current || !containerRef.current) return

      const container = containerRef.current.parentElement
      if (!container) return

      const containerRect = container.getBoundingClientRect()
      const deltaX = e.clientX - startXRef.current
      const deltaPosition = (deltaX / containerRect.width) * 100
      const newPosition = Math.round(startPositionRef.current - deltaPosition)

      if (newPosition >= MIN_POSITION && newPosition <= MAX_POSITION) {
        onPositionChange(newPosition)
      }
    }

    const handleMouseUp = () => {
      isDragging.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [onPositionChange])

  return (
    <div
      ref={containerRef}
      className="relative w-4 -ml-2 cursor-col-resize select-none"
      style={{ backgroundColor: 'transparent' }}
      onMouseDown={handleMouseDown}
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={position}
      aria-valuemin={MIN_POSITION}
      aria-valuemax={MAX_POSITION}
      aria-label="Resize panels"
      tabIndex={0}
    >
      <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[var(--border-strong)] transition-colors hover:bg-[var(--accent)]" />
    </div>
  )
}
