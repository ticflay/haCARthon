import type { Status } from '../pages/propertyAreaReducer'

type LocationCardProps = {
  status: Status
  onUseLocation: () => void
  onOpenSearch: () => void
  onConfirm: () => void
}

const primaryButton =
  'w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm ' +
  'shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]'

const secondaryButton =
  'flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border ' +
  'border-paper-100 px-3 py-2.5 text-sm font-medium text-forest-700 transition ' +
  'hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60'

/**
 * Single card that merges locating, searching and confirming. The pin is always
 * on the map; here the user adjusts it (GPS, search or by hand) and confirms to
 * move on to delimitation.
 */
export function LocationCard({
  status,
  onUseLocation,
  onOpenSearch,
  onConfirm,
}: LocationCardProps) {
  const locating = status === 'locating'

  return (
    <>
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Próxima etapa
      </span>
      <h2 className="mt-1 font-display text-xl font-semibold text-forest-900">
        Delimitação do imóvel
      </h2>
      <p className="mt-2 text-sm text-ink-600">
        Confirme onde fica o imóvel: arraste o pino, toque no mapa, pesquise um
        local ou use sua localização atual.
      </p>

      {status === 'denied' && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Não foi possível acessar sua localização. Mova o pino ou pesquise o
          local.
        </p>
      )}
      {status === 'error' && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Não foi possível identificar sua localização. Mova o pino ou pesquise o
          local.
        </p>
      )}

      <button
        type="button"
        className={`${primaryButton} mt-4`}
        onClick={onConfirm}
      >
        Confirmar localização
      </button>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={secondaryButton}
          onClick={onUseLocation}
          disabled={locating}
        >
          {locating ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-700/30 border-t-forest-700" />
              Localizando...
            </>
          ) : (
            <>
              <PinIcon />
              Usar localização atual
            </>
          )}
        </button>
        <button type="button" className={secondaryButton} onClick={onOpenSearch}>
          <SearchIcon />
          Pesquisar
        </button>
      </div>
    </>
  )
}

/**
 * Light location card shown as a navigation helper while drawing: search or
 * locate to move the map view, then close. No pin, no confirm — it only moves
 * the camera, never the drawn boundary.
 */
export function LocationHelperCard({
  status,
  onUseLocation,
  onOpenSearch,
}: {
  status: Status
  onUseLocation: () => void
  onOpenSearch: () => void
}) {
  const locating = status === 'locating'

  return (
    <>
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Navegar no mapa
      </span>
      <h2 className="mt-1 font-display text-xl font-semibold text-forest-900">
        Ir para outro local
      </h2>
      <p className="mt-2 text-sm text-ink-600">
        Pesquise um endereço ou use sua localização para mover o mapa. Seu
        desenho não muda.
      </p>

      {status === 'denied' && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Não foi possível acessar sua localização. Pesquise o local.
        </p>
      )}
      {status === 'error' && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Não foi possível identificar sua localização. Pesquise o local.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={secondaryButton}
          onClick={onUseLocation}
          disabled={locating}
        >
          {locating ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-700/30 border-t-forest-700" />
              Localizando...
            </>
          ) : (
            <>
              <PinIcon />
              Minha localização
            </>
          )}
        </button>
        <button type="button" className={secondaryButton} onClick={onOpenSearch}>
          <SearchIcon />
          Pesquisar
        </button>
      </div>
    </>
  )
}

function PinIcon() {
  return (
    <svg
      width="16"
      height="16"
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

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}
