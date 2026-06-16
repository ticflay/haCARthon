import { useState, type ReactNode } from 'react'

type BottomSheetProps = {
  children: ReactNode
  /** Controlled open state. Falls back to internal state when omitted. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Label for the floating reopen button. */
  reopenLabel?: string
  /** When false, hides the floating reopen button (another control takes over). */
  showReopen?: boolean
}

/**
 * A panel that can be dismissed so the map takes focus, and brought back with a
 * floating button. Mobile: bottom sheet sliding down. Desktop (md+): floating
 * card top-left sliding out to the left. The map always stays dominant.
 */
export function BottomSheet({
  children,
  open: controlledOpen,
  onOpenChange,
  reopenLabel = 'Localizar',
  showReopen = true,
}: BottomSheetProps) {
  const [internalOpen, setInternalOpen] = useState(true)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen

  const setOpen = (next: boolean) => {
    if (isControlled) onOpenChange?.(next)
    else setInternalOpen(next)
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-1000 flex items-end md:items-start md:p-6">
        <div
          className={[
            'pointer-events-auto flex max-h-[78vh] w-full flex-col overflow-hidden bg-paper-50 shadow-2xl shadow-forest-900/20',
            'rounded-t-3xl transition-transform duration-300 ease-out',
            'md:max-h-[calc(100vh-7rem)] md:w-90 md:rounded-2xl',
            open
              ? 'translate-y-0 md:translate-x-0'
              : 'translate-y-full md:translate-y-0 md:-translate-x-[calc(100%+2rem)]',
          ].join(' ')}
        >
          {/* Grabber (mobile) + close (all sizes) */}
          <div className="relative flex shrink-0 items-center justify-end px-3 py-2">
            <span className="absolute left-1/2 top-2.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-paper-100 md:hidden" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar painel"
              className="rounded-full p-1.5 text-ink-600 transition hover:bg-paper-100 active:scale-95"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1">
            {children}
          </div>
        </div>
      </div>

      {/* Floating button to bring the panel back. Bottom-right on mobile,
          top-left (where the card lives) on desktop. */}
      {!open && showReopen && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pointer-events-auto absolute bottom-5 left-5 z-1000 flex items-center gap-2 rounded-full bg-forest-700 py-3 pl-3 pr-4 font-medium text-paper-50 shadow-xl shadow-forest-900/30 transition hover:bg-forest-800 active:scale-95 animate-sheet-in md:bottom-auto md:top-6"
        >
          <PinIcon />
          {reopenLabel}
        </button>
      )}
    </>
  )
}

function CloseIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  )
}
