export type InfoItem = {
  color?: string
  label: string
  text: string
}

type StepInfoPopupProps = {
  title: string
  description: string
  // Optional per-item explanations (e.g. each land-cover type).
  items?: InfoItem[]
  onClose: () => void
  // When provided, shows a "Não exibir novamente" checkbox the user can toggle
  // any time (reflects the persisted preference).
  dontShowAgain?: boolean
  onToggleDontShowAgain?: (checked: boolean) => void
}

/**
 * A focused modal explaining the current step in plain language. Kept out of the
 * panel so the mobile bottom sheet can stay collapsed and action-led.
 */
export function StepInfoPopup({
  title,
  description,
  items,
  onClose,
  dontShowAgain = false,
  onToggleDontShowAgain,
}: StepInfoPopupProps) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1200 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">{description}</p>

        {items && items.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2.5">
            {items.map((item) => (
              <li key={item.label} className="flex gap-2.5">
                {item.color && (
                  <span
                    className="mt-1 h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                )}
                <span className="text-[13px] leading-relaxed text-ink-600">
                  <strong className="font-semibold text-forest-900">
                    {item.label}.
                  </strong>{' '}
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
        )}

        {onToggleDontShowAgain && (
          <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 transition hover:bg-paper-100/50">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => onToggleDontShowAgain(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-forest-700"
            />
            <span className="text-[13px] text-ink-600">Não exibir novamente</span>
          </label>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
        >
          Entendi
        </button>
      </div>
    </div>
  )
}
