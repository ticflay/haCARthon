type StepInfoPopupProps = {
  title: string
  description: string
  onClose: () => void
}

/**
 * A focused modal explaining what the current step is, in plain language. Kept
 * out of the panel so the mobile bottom sheet can stay collapsed and action-led.
 */
export function StepInfoPopup({ title, description, onClose }: StepInfoPopupProps) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1200 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">{description}</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
        >
          Entendi
        </button>
      </div>
    </div>
  )
}
