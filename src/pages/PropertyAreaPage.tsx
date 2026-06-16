import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { StepProgress } from '../components/StepProgress'
import { PropertyMap } from '../components/PropertyMap'
import { LocationCard } from '../components/LocationCard'
import { PlaceSearch } from '../components/PlaceSearch'
import { useGeolocation } from '../hooks/useGeolocation'
import {
  BRAZIL_CENTER,
  initialState,
  reducer,
  type LatLng,
  type State,
} from './propertyAreaReducer'
import {
  clearDraft,
  createDraft,
  loadDraft,
  updateDraftLocation,
  type DelimitationDraft,
  type DraftLocation,
} from '../lib/delimitationDraft'

const FLY_TO_ZOOM = 16

const primaryButton =
  'w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm ' +
  'shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]'

const secondaryButton =
  'w-full rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium ' +
  'text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]'

// If a draft already exists with a location, restore the map to its region.
function makeInitialState(): State {
  const draft = loadDraft()
  if (draft?.location) {
    return {
      status: 'located',
      center: draft.location.center,
      zoom: draft.location.zoom,
      marker: draft.location.marker,
      // Fly to the saved region on load.
      flyTo: draft.location.marker ?? draft.location.center,
    }
  }
  return initialState
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR')
}

export function PropertyAreaPage() {
  const [state, dispatch] = useReducer(reducer, undefined, makeInitialState)
  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState<DelimitationDraft | null>(loadDraft)
  // The user must explicitly choose to start/continue before we treat it as active.
  const [delimitationStarted, setDelimitationStarted] = useState(false)
  // A saved draft was restored on load: ask to resume before doing anything.
  const [resumePending, setResumePending] = useState(() => Boolean(loadDraft()))
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  // Mobile only: once the user's position is found, the card collapses to a
  // compact bar (select / modify); "modify" reopens the full card.
  const [minimized, setMinimized] = useState(false)

  const { request } = useGeolocation({
    onSuccess: (coords) => {
      dispatch({ type: 'LOCATION_OK', coords })
      setMinimized(true)
    },
    onDenied: () => dispatch({ type: 'PERMISSION_DENIED' }),
    onError: () => dispatch({ type: 'LOCATION_ERROR' }),
  })

  const handleUseLocation = useCallback(() => {
    dispatch({ type: 'USE_LOCATION' })
    request()
  }, [request])

  // Fresh entry (no saved draft): locate the user automatically and let the
  // panel close on success, leaving the map in focus with the pin to adjust.
  const autoLocated = useRef(false)
  useEffect(() => {
    if (autoLocated.current) return
    autoLocated.current = true
    if (!loadDraft()) handleUseLocation()
  }, [handleUseLocation])

  const handleMove = useCallback((center: LatLng, zoom: number) => {
    dispatch({ type: 'MAP_MOVED', center, zoom })
  }, [])

  const handlePickLocation = useCallback((coords: LatLng) => {
    dispatch({ type: 'MARKER_MOVED', coords })
  }, [])

  const toggleExpanded = useCallback(() => setExpanded((v) => !v), [])

  // F11 toggles the expanded map; Esc leaves it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault()
        setExpanded((v) => !v)
      } else if (e.key === 'Escape') {
        setExpanded(false)
      }
    }
    globalThis.addEventListener('keydown', onKeyDown)
    return () => globalThis.removeEventListener('keydown', onKeyDown)
  }, [])

  const currentLocation: DraftLocation = {
    center: state.center ?? BRAZIL_CENTER,
    zoom: state.zoom,
    marker: state.marker,
  }

  // Confirming the region starts delimitation. Reuses the existing draft (when
  // coming back to adjust the location) instead of creating a duplicate.
  function confirmLocation() {
    setDraft((prev) =>
      prev
        ? updateDraftLocation(prev, currentLocation)
        : createDraft(currentLocation),
    )
    setDelimitationStarted(true)
  }

  // From the in-progress step, go back to adjust the region (pin stays put).
  function changeLocation() {
    setMinimized(false)
    setDelimitationStarted(false)
  }

  function continueDraft() {
    setResumePending(false)
    setDelimitationStarted(true)
  }

  // "Começar de novo": discard the draft and go back to the location card,
  // keeping the current map region so the user can adjust or search from there.
  function restartDraft() {
    clearDraft()
    setDraft(null)
    setResumePending(false)
    setConfirmingDiscard(false)
    setMinimized(false)
  }

  const isSearching = state.status === 'searching'
  // While locating, the device position is about to recenter the pin — block all
  // interaction so the user can't move it just to have it jump on success.
  const isLocating = state.status === 'locating'
  // Defining the region: the unified location card is shown and the pin is movable.
  // These work in expanded mode too — expanding only hides the header chrome.
  const definingRegion = !resumePending && !delimitationStarted
  const showResume = resumePending && !delimitationStarted
  const showActiveChip = delimitationStarted

  return (
    <div className="relative flex h-full w-full flex-col">
      {!expanded && <AppHeader title="Área do imóvel" />}
      {!expanded && <StepProgress />}

      <div className="relative flex-1">
        {/* Single map instance — never remounts, so no flash. */}
        <div className="absolute inset-0">
          <PropertyMap
            initialCenter={state.center ?? BRAZIL_CENTER}
            initialZoom={state.zoom}
            marker={state.marker}
            flyTo={state.flyTo}
            flyToZoom={FLY_TO_ZOOM}
            onMove={handleMove}
            onPickLocation={
              definingRegion && !isLocating ? handlePickLocation : undefined
            }
            expanded={expanded}
            onToggleExpand={toggleExpanded}
          />
        </div>

        {/* Locating: cover the map and block interaction until the device
            position recenters the pin (or locating fails). */}
        {isLocating && (
          <div className="pointer-events-auto absolute inset-0 z-1100 flex flex-col items-center justify-center gap-3 bg-paper-50/70 backdrop-blur-sm">
            <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-forest-700/25 border-t-forest-700" />
            <p className="font-medium text-forest-900">
              Localizando sua posição...
            </p>
          </div>
        )}

        {/* Saved draft restored: ask to resume or start over before anything. */}
        {showResume && draft && (
          <div className="pointer-events-auto absolute bottom-5 left-1/2 z-1000 w-[min(92vw,24rem)] -translate-x-1/2 animate-sheet-in rounded-2xl bg-paper-50 p-5 shadow-2xl shadow-forest-900/25">
            <ResumeContent
              draft={draft}
              onContinue={continueDraft}
              onRestart={() => setConfirmingDiscard(true)}
            />
          </div>
        )}

        {/* Unified location card: locate, search, adjust the pin and confirm —
            all in one place, bottom-center on mobile and desktop. */}
        {definingRegion && (
          <>
            {/* Mobile: once located, collapse to a compact select/modify bar. */}
            {minimized && !isSearching && (
              <div className="pointer-events-auto absolute bottom-5 left-1/2 z-1000 flex w-[min(92vw,24rem)] -translate-x-1/2 gap-2 animate-sheet-in md:hidden">
                <button
                  type="button"
                  onClick={() => setMinimized(false)}
                  className="flex-1 rounded-xl bg-paper-50 px-4 py-3 text-sm font-medium text-forest-700 shadow-2xl shadow-forest-900/25 transition hover:bg-white active:scale-[0.99]"
                >
                  Modificar localização
                </button>
                <button
                  type="button"
                  onClick={confirmLocation}
                  className="flex-1 rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-2xl shadow-forest-900/25 transition hover:bg-forest-800 active:scale-[0.99]"
                >
                  Selecionar
                </button>
              </div>
            )}

            {/* Full card. Hidden on mobile while minimized; always on desktop. */}
            <div
              className={`${minimized ? 'hidden md:block ' : ''}pointer-events-auto absolute bottom-5 left-1/2 z-1000 max-h-[78vh] w-[min(92vw,24rem)] -translate-x-1/2 animate-sheet-in overflow-y-auto rounded-2xl bg-paper-50 p-5 shadow-2xl shadow-forest-900/25`}
            >
              {/* Mobile: close minimizes to the compact bar. */}
              {!isSearching && (
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  aria-label="Fechar"
                  className="absolute right-2.5 top-2.5 rounded-full p-1.5 text-ink-600 transition hover:bg-paper-100 active:scale-95 md:hidden"
                >
                  <CloseIcon />
                </button>
              )}
              {isSearching ? (
                <PlaceSearch
                  onSelect={(coords) => {
                    dispatch({ type: 'RESULT_SELECTED', coords })
                    setMinimized(true)
                  }}
                  onCancel={() => dispatch({ type: 'CANCEL_SEARCH' })}
                />
              ) : (
                <LocationCard
                  status={state.status}
                  onUseLocation={handleUseLocation}
                  onOpenSearch={() => dispatch({ type: 'OPEN_SEARCH' })}
                  onConfirm={confirmLocation}
                />
              )}
            </div>
          </>
        )}

        {/* In progress: compact non-blocking status + a clear way back to the
            location step. */}
        {showActiveChip && (
          <div className="pointer-events-auto absolute bottom-5 left-1/2 z-1000 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-paper-50 p-1.5 pl-4 shadow-2xl shadow-forest-900/25 animate-sheet-in">
            <span className="flex items-center gap-2 whitespace-nowrap text-sm font-medium text-forest-800">
              <CheckIcon />
              Em andamento · salvo
            </span>
            <button
              type="button"
              onClick={changeLocation}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-forest-700 px-3 py-2 text-sm font-medium text-paper-50 transition hover:bg-forest-800 active:scale-95"
            >
              <PinIcon />
              Mudar localização
            </button>
          </div>
        )}
      </div>

      {/* Destructive action keeps a focused confirmation. */}
      {confirmingDiscard && (
        <div className="absolute inset-0 z-1000 flex items-center justify-center bg-forest-900/50 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-forest-900">
              Começar de novo?
            </h3>
            <p className="mt-2 text-sm text-ink-600">
              O rascunho atual será descartado e um novo será criado. Esta ação não
              pode ser desfeita.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setConfirmingDiscard(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={`${primaryButton} bg-red-700 shadow-none hover:bg-red-800`}
                onClick={restartDraft}
              >
                Descartar e começar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ResumeContent({
  draft,
  onContinue,
  onRestart,
}: {
  draft: DelimitationDraft
  onContinue: () => void
  onRestart: () => void
}) {
  return (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-600/10 px-2.5 py-1 text-xs font-medium text-forest-700">
        <CheckIcon />
        Salvo automaticamente
      </span>
      <h2 className="mt-2 font-display text-xl font-semibold text-forest-900">
        Rascunho em andamento
      </h2>
      <p className="mt-2 text-sm text-ink-600">
        Você tem um rascunho de delimitação iniciado em{' '}
        <strong className="text-ink-900">{formatDate(draft.createdAt)}</strong>.
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <button type="button" className={primaryButton} onClick={onContinue}>
          Continuar rascunho
        </button>
        <button type="button" className={secondaryButton} onClick={onRestart}>
          Começar de novo
        </button>
      </div>
    </>
  )
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg
      width="15"
      height="15"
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
