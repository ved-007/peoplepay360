import { useId, useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { format, monthName, monthStart } from '../shared/model'
import './month-picker.css'

const years = Array.from({ length: 300 }, (_, i) => 1900 + i)
export function MonthPicker({
  value,
  today,
  onChange,
}: {
  value: string
  today: string
  onChange: (day: string) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const [year, setYear] = useState<number | null>(null)
  const open = year !== null
  const current = monthStart(today)
  function dismiss() {
    setYear(null)
    trigger.current?.focus({ preventScroll: true })
  }
  function choose(day: string) {
    onChange(day)
    dismiss()
  }
  useLayoutEffect(() => {
    if (!open) return
    const popup = panel.current!
    function place() {
      const rect = trigger.current!.getBoundingClientRect()
      const gap = 8
      const below = innerHeight - rect.bottom - gap
      const above = rect.top - gap
      const flip = below < popup.scrollHeight + 12 && above > below
      popup.style.maxHeight = Math.max(110, (flip ? above : below) - 12) + 'px'
      popup.style.top = (flip ? rect.top - gap - popup.offsetHeight : rect.bottom + gap) + 'px'
      popup.style.left =
        Math.max(
          12,
          Math.min(rect.left, document.documentElement.clientWidth - popup.offsetWidth - 12),
        ) + 'px'
    }
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setYear(null)
    }
    place()
    popup.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return (
    <div
      className="period-picker"
      ref={root}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          dismiss()
        }
      }}
    >
      <button
        ref={trigger}
        className="month"
        aria-label={'Reporting period, ' + monthName(value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? id : undefined}
        onClick={() => setYear(open ? null : Number(value.slice(0, 4)))}
      >
        <CalendarDays />
        <span>{monthName(value)}</span>
        <ChevronDown />
      </button>
      {open && (
        <div
          className="period-menu"
          id={id}
          role="dialog"
          aria-label="Choose reporting month"
          ref={panel}
        >
          <div className="period-year">
            <button
              className="icon"
              aria-label="Previous year"
              disabled={year === 1900}
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft />
            </button>
            <select value={year} aria-label="Year" onChange={(e) => setYear(+e.target.value)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <button
              className="icon"
              aria-label="Next year"
              disabled={year === 2199}
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div
            className="period-months"
            onKeyDown={(e) => {
              const steps: Record<string, number> = {
                ArrowUp: -3,
                ArrowDown: 3,
                ArrowLeft: -1,
                ArrowRight: 1,
              }
              if (!Object.hasOwn(steps, e.key)) return
              e.preventDefault()
              const items = Array.from(e.currentTarget.querySelectorAll('button'))
              const next = items.indexOf(e.target as HTMLButtonElement) + steps[e.key]
              items[next]?.focus()
            }}
          >
            {Array.from({ length: 12 }, (_, i) => {
              const day = year + '-' + String(i + 1).padStart(2, '0') + '-01'
              return (
                <button
                  key={i}
                  aria-label={monthName(day)}
                  aria-pressed={value === day}
                  aria-current={current === day ? 'date' : undefined}
                  onClick={() => choose(day)}
                >
                  {format(day, { month: 'short' })}
                </button>
              )
            })}
          </div>
          <button className="period-today" onClick={() => choose(current)}>
            <CalendarDays />
            This month
          </button>
        </div>
      )}
    </div>
  )
}
