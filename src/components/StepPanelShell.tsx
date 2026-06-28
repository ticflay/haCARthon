import { useState, type ReactNode } from 'react'

type StepPanelShellProps = {
  // Shown in the collapsed mobile bar.
  badge: string // e.g. "2 de 3"
  title: string // e.g. "Sede do imóvel"
  // Primary action buttons shown while the mobile sheet is collapsed (the focus).
  compactActions: ReactNode
  // Opens the step's explanation popup (the "i" on the compact bar). Omit to
  // hide the button (e.g. the review summary has no explanation).
  onOpenInfo?: () => void
  // Optional controlled state for the mobile sheet (so a compact action can
  // expand it). Falls back to internal state when omitted.
  open?: boolean
  onOpenChange?: (open: boolean) => void
  // The full panel content (the vertical stepper + body), shown in the desktop
  // sidebar and in the expanded mobile sheet.
  children: ReactNode
}

/**
 * The responsive panel shell shared by the step panels (Sede, Cobertura, …).
 * Desktop: a fixed left sidebar (always full). Mobile: a bottom sheet that
 * starts collapsed — an action-led compact bar so the map stays the focus —
 * and expands to the full stepper on demand.
 */
export function StepPanelShell({
  badge,
  title,
  compactActions,
  onOpenInfo,
  open: controlledOpen,
  onOpenChange,
  children,
}: StepPanelShellProps) {
  // Mobile-first: the sheet starts collapsed (the map is the focus). Controllable
  // so a compact action (e.g. "copy") can expand it.
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next)
    else setInternalOpen(next)
  }

  return (
    <>
      {/* Desktop: fixed left sidebar over the persistent map. */}
      <aside className="pointer-events-auto absolute bottom-0 left-0 top-0 z-1000 hidden w-1/5 flex-col bg-paper-50 shadow-2xl shadow-forest-900/20 md:flex">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
          {children}
        </div>
      </aside>

      {/* Mobile: bottom sheet, collapsed-first. */}
      <div className="pointer-events-none absolute inset-0 z-1000 flex items-end md:hidden">
        <div className="pointer-events-auto flex max-h-[80vh] w-full flex-col rounded-t-2xl bg-paper-50 shadow-2xl shadow-forest-900/25 animate-sheet-in">
          <span
            className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-paper-100"
            aria-hidden="true"
          />

          {open ? (
            <>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-expanded
                className="flex w-full shrink-0 items-center justify-center gap-1.5 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/50 active:scale-[0.99]"
              >
                <ChevronDownIcon />
                Recolher
              </button>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {children}
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-3 px-4 pb-4 pt-1.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 shrink-0 items-center rounded-full bg-forest-600/10 px-2 text-[11px] font-semibold text-forest-700">
                  {badge}
                </span>
                <span className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-forest-900">
                  {title}
                </span>
                {onOpenInfo && (
                  <button
                    type="button"
                    onClick={onOpenInfo}
                    aria-label="O que é esta etapa?"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-forest-600/30 font-serif text-[14px] font-semibold italic text-forest-700 transition hover:bg-forest-600/10 active:scale-95"
                  >
                    i
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-label="Abrir detalhes"
                  className="flex h-7 items-center gap-1 rounded-full px-2 text-[12px] font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-95"
                >
                  Detalhes
                  <ChevronUpIcon />
                </button>
              </div>
              {compactActions}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function ChevronDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function ChevronUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  )
}
