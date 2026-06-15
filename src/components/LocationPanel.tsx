import type { Status } from '../pages/propertyAreaReducer'

type LocationPanelProps = {
  status: Status
  onUseLocation: () => void
  onRetry: () => void
  onOpenSearch: () => void
}

const primaryButton =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-forest-700 px-4 py-3 ' +
  'font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition ' +
  'hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButton =
  'w-full rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium ' +
  'text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]'

function isFound(status: Status): boolean {
  return status === 'located' || status === 'result'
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

function Eyebrow({ children }: { children: string }) {
  return (
    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
      {children}
    </span>
  )
}

function Header({ status }: { status: Status }) {
  if (status === 'located' || status === 'result') {
    return (
      <div className="flex flex-col gap-1">
        <Eyebrow>{status === 'result' ? 'Local encontrado' : 'Localização'}</Eyebrow>
        <h2 className="font-display text-xl font-semibold text-forest-900">
          {status === 'result' ? 'Local encontrado' : 'Localização encontrada'}
        </h2>
        <p className="text-sm text-ink-600">
          Movimente o mapa para encontrar a propriedade ou pesquise outro local.
        </p>
      </div>
    )
  }

  if (status === 'denied') {
    return (
      <div className="flex flex-col gap-1">
        <Eyebrow>Permissão negada</Eyebrow>
        <h2 className="font-display text-xl font-semibold text-forest-900">
          Não foi possível acessar sua localização
        </h2>
        <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Tente novamente ou pesquise o endereço, município ou as coordenadas do
          imóvel.
        </p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="flex flex-col gap-1">
        <Eyebrow>Erro</Eyebrow>
        <h2 className="font-display text-xl font-semibold text-forest-900">
          Não foi possível identificar sua localização
        </h2>
        <p className="mt-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Tente novamente ou pesquise outro local.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <Eyebrow>Etapa 3 · Área do imóvel</Eyebrow>
      <h2 className="font-display text-2xl font-semibold text-forest-900">
        Onde fica o imóvel?
      </h2>
      <p className="text-sm text-ink-600">
        Permita o acesso à localização do seu dispositivo. Depois você poderá
        ajustar a região no mapa e delimitar o perímetro da propriedade.
      </p>
    </div>
  )
}

function PrimaryAction({ status, onUseLocation, onRetry }: LocationPanelProps) {
  // The map itself is the focus once a location is found; no primary action.
  if (isFound(status)) return null

  if (status === 'denied' || status === 'error') {
    return (
      <button type="button" className={primaryButton} onClick={onRetry}>
        <PinIcon />
        Tentar novamente
      </button>
    )
  }

  return (
    <button
      type="button"
      className={primaryButton}
      onClick={onUseLocation}
      disabled={status === 'locating'}
    >
      {status === 'locating' ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper-50/40 border-t-paper-50" />
          Identificando sua localização...
        </>
      ) : (
        <>
          <PinIcon />
          Usar minha localização
        </>
      )}
    </button>
  )
}

export function LocationPanel(props: LocationPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <Header status={props.status} />
      <PrimaryAction {...props} />

      {/* Manual search is the main alternative when device location is
          denied or fails (CA07), and a secondary option otherwise (CA03). */}
      <button
        type="button"
        className={secondaryButton}
        onClick={props.onOpenSearch}
      >
        Pesquisar outro local
      </button>

      {/* Orientation about the next step; drawing is out of scope here (CA13). */}
      {isFound(props.status) && (
        <div className="rounded-xl border border-dashed border-earth-300 bg-paper-100/50 p-3">
          <p className="mb-2 text-sm text-ink-600">
            Agora que você encontrou a região da propriedade, poderá delimitar o
            perímetro do imóvel diretamente no mapa.
          </p>
          <button
            type="button"
            className={`${primaryButton} bg-earth-500 shadow-none hover:bg-earth-500`}
            disabled
            title="Disponível na próxima etapa"
          >
            Iniciar delimitação
          </button>
        </div>
      )}
    </div>
  )
}
