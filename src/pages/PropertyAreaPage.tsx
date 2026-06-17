import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { StepProgress } from '../components/StepProgress'
import { PropertyMap } from '../components/PropertyMap'
import { LocationCard } from '../components/LocationCard'
import { PlaceSearch } from '../components/PlaceSearch'
import { MethodChoice, type LocationPermission } from '../components/MethodChoice'
import { PerimeterLayers } from '../components/PerimeterLayers'
import { DrawControls } from '../components/DrawControls'
import { useGeolocation } from '../hooks/useGeolocation'
import { usePerimeter } from '../hooks/usePerimeter'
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
  updateDraftMethod,
  updateDraftPerimeter,
  type DelimitationDraft,
  type DelimitationMethod,
  type DraftLocation,
  type Perimeter,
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

// Shallow-enough equality for the autosave guard (vertices are value tuples).
function samePerimeter(a: Perimeter | null, b: Perimeter | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function statusLabel(method: DelimitationMethod | null): string {
  if (method === 'draw') return 'Desenho no mapa · em breve'
  if (method === 'walk') return 'Caminhada pelo limite · em breve'
  return 'Delimitação em andamento · salvo'
}

// With two methods, the bar offers the other one directly (no modal).
function switchActionLabel(method: DelimitationMethod | null): string {
  if (method === 'draw') return 'Caminhar pelo limite'
  if (method === 'walk') return 'Desenhar no mapa'
  return 'Marcar limite'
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
  // Switching the marking method is one tap on the bar — confirm it first.
  const [confirmingSwitch, setConfirmingSwitch] = useState(false)
  // Mobile only: once the user's position is found, the card collapses to a
  // compact bar (select / modify); "modify" reopens the full card.
  const [minimized, setMinimized] = useState(false)
  // Step 1 of delimitation: the method-choice overlay is open.
  const [choiceOpen, setChoiceOpen] = useState(false)
  // Drives the "walk" gate; kept in sync with the browser permission state.
  const [locationPermission, setLocationPermission] =
    useState<LocationPermission>('unknown')

  // US 07: the editable perimeter geometry, seeded from a restored draft. The
  // undo/redo history lives here (session only); the draft stores the result.
  const perimeterCtl = usePerimeter(draft?.perimeter ?? null)
  const livePerimeter = perimeterCtl.perimeter

  // Autosave the perimeter on every change (offline-first). Writes straight to
  // storage (reading the freshest draft) so it never calls setState in an
  // effect; the in-memory draft is kept correct at the few save sites that also
  // touch the draft (confirmLocation / selectMethod) by injecting livePerimeter.
  useEffect(() => {
    const stored = loadDraft()
    if (!stored || samePerimeter(stored.perimeter, livePerimeter)) return
    updateDraftPerimeter(stored, livePerimeter)
  }, [livePerimeter])

  const { request } = useGeolocation({
    onSuccess: (coords) => {
      dispatch({ type: 'LOCATION_OK', coords })
      setMinimized(true)
      setLocationPermission('granted')
    },
    onDenied: () => {
      dispatch({ type: 'PERMISSION_DENIED' })
      setLocationPermission('denied')
    },
    onError: () => dispatch({ type: 'LOCATION_ERROR' }),
  })

  // Reflect the real browser geolocation permission (also updates on change).
  useEffect(() => {
    const perms = navigator.permissions
    if (!perms?.query) return
    let status: PermissionStatus | null = null
    perms
      .query({ name: 'geolocation' as PermissionName })
      .then((s) => {
        status = s
        setLocationPermission(s.state)
        s.onchange = () => setLocationPermission(s.state)
      })
      .catch(() => {})
    return () => {
      if (status) status.onchange = null
    }
  }, [])

  // Trigger the native permission prompt without moving the pin (used by the
  // "walk" gate). Success/denial updates the permission state.
  const requestLocationPermission = useCallback(() => {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      () => setLocationPermission('granted'),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setLocationPermission('denied')
      },
    )
  }, [])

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

  // Confirming the region starts delimitation and opens the method choice
  // (Step 1). Reuses the existing draft instead of creating a duplicate.
  function confirmLocation() {
    setDraft((prev) =>
      prev
        ? // Inject the live perimeter so saving the location can't clobber it.
          updateDraftLocation({ ...prev, perimeter: livePerimeter }, currentLocation)
        : createDraft(currentLocation),
    )
    setDelimitationStarted(true)
    setChoiceOpen(true)
  }

  // From the in-progress step, go back to adjust the region (pin stays put).
  function changeLocation() {
    setMinimized(false)
    setChoiceOpen(false)
    setDelimitationStarted(false)
  }

  function continueDraft() {
    setResumePending(false)
    setDelimitationStarted(true)
    // No method yet → choose it; method already set → resume its (placeholder) flow.
    setChoiceOpen(!draft?.method)
  }

  // Step 1: pick a method, persist it and route to its flow (placeholder for now).
  function selectMethod(method: DelimitationMethod) {
    setDraft((prev) =>
      prev
        ? // Keep the live perimeter when persisting the method choice.
          updateDraftMethod({ ...prev, perimeter: livePerimeter }, method)
        : prev,
    )
    setChoiceOpen(false)
  }

  // With only two methods, the status bar switches straight to the other one.
  // No method yet, or switching to walk without permission → open Step 1.
  // A direct switch asks for confirmation first (it's a single tap).
  function switchMethod() {
    const current = draft?.method ?? null
    if (!current) {
      setChoiceOpen(true)
      return
    }
    const other: DelimitationMethod = current === 'draw' ? 'walk' : 'draw'
    if (other === 'walk' && locationPermission !== 'granted') {
      setChoiceOpen(true)
      return
    }
    setConfirmingSwitch(true)
  }

  function confirmSwitch() {
    const current = draft?.method ?? null
    if (current) selectMethod(current === 'draw' ? 'walk' : 'draw')
    setConfirmingSwitch(false)
  }

  // "Começar de novo": discard the draft and go back to the location card,
  // keeping the current map region so the user can adjust or search from there.
  function restartDraft() {
    clearDraft()
    setDraft(null)
    setResumePending(false)
    setConfirmingDiscard(false)
    setMinimized(false)
    setChoiceOpen(false)
    setDelimitationStarted(false)
    perimeterCtl.reset(null)
  }

  const isSearching = state.status === 'searching'
  // While locating, the device position is about to recenter the pin — block all
  // interaction so the user can't move it just to have it jump on success.
  const isLocating = state.status === 'locating'
  // Defining the region: the unified location card is shown and the pin is movable.
  // These work in expanded mode too — expanding only hides the header chrome.
  const definingRegion = !resumePending && !delimitationStarted
  const showResume = resumePending && !delimitationStarted
  // In progress: either the method-choice overlay (Step 1) or the status bar.
  const showMethodChoice = delimitationStarted && choiceOpen
  const method = draft?.method ?? null
  // The "draw" method has its own workspace (US 07); other methods (walk) keep
  // the placeholder status bar for now.
  const drawingActive = delimitationStarted && !choiceOpen && method === 'draw'
  const showActiveChip = delimitationStarted && !choiceOpen && method !== 'draw'

  // "Voltar à área": frame the drawn perimeter while drawing, falling back to
  // the pin before any vertex exists. Null elsewhere so the control stays hidden.
  function recenterTarget(): LatLng[] | null {
    if (!drawingActive) return null
    if (livePerimeter && livePerimeter.vertices.length > 0)
      return livePerimeter.vertices
    return state.marker ? [state.marker] : null
  }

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
            hideMarker={drawingActive}
            expanded={expanded}
            onToggleExpand={toggleExpanded}
            recenterTarget={recenterTarget()}
          >
            {drawingActive && (
              <PerimeterLayers
                vertices={perimeterCtl.vertices}
                closed={perimeterCtl.closed}
                selectedIndex={perimeterCtl.selectedIndex}
                editable={perimeterCtl.editable}
                onAddVertex={perimeterCtl.addVertex}
                onInsertVertex={perimeterCtl.insertVertex}
                onSelectVertex={perimeterCtl.select}
                onDragStart={perimeterCtl.startDrag}
                onDragVertex={perimeterCtl.dragVertex}
              />
            )}
          </PropertyMap>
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

        {/* In progress: non-blocking status of the delimitation + actions to
            mark/switch the boundary method and to change the location. */}
        {showActiveChip && (
          <div className="pointer-events-auto absolute bottom-5 left-1/2 z-1000 w-[min(92vw,22rem)] -translate-x-1/2 animate-sheet-in rounded-2xl bg-paper-50 p-3 shadow-2xl shadow-forest-900/25">
            <span className="flex items-center gap-2 px-1 text-sm font-medium text-forest-800">
              <CheckIcon />
              {statusLabel(method)}
            </span>
            <div className="mt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={switchMethod}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-3 py-2.5 text-sm font-medium text-paper-50 transition hover:bg-forest-800 active:scale-[0.99]"
              >
                {method && <SwapIcon />}
                {switchActionLabel(method)}
              </button>
              <button
                type="button"
                onClick={changeLocation}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
              >
                <PinIcon />
                Mudar localização
              </button>
            </div>
          </div>
        )}

        {/* US 07: drawing workspace (left sidebar / bottom sheet) for "draw". */}
        {drawingActive && (
          <DrawControls
            ctl={perimeterCtl}
            method={method}
            locationCoord={state.marker ?? state.center}
            onGoToLocation={changeLocation}
            onGoToMethod={() => setChoiceOpen(true)}
          />
        )}

        {/* Step 1: full-screen method choice over the persistent map. */}
        {showMethodChoice && (
          <MethodChoice
            permission={locationPermission}
            onSelect={selectMethod}
            onRequestPermission={requestLocationPermission}
            onBack={() => setChoiceOpen(false)}
          />
        )}
      </div>

      {/* Switching method is a single tap — confirm before changing. */}
      {confirmingSwitch && (
        <div className="absolute inset-0 z-1000 flex items-center justify-center bg-forest-900/50 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-forest-900">
              Trocar a forma de marcar?
            </h3>
            <p className="mt-2 text-sm text-ink-600">
              Você vai mudar para <strong className="text-ink-900">{switchActionLabel(method)}</strong>.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setConfirmingSwitch(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={primaryButton}
                onClick={confirmSwitch}
              >
                Trocar
              </button>
            </div>
          </div>
        </div>
      )}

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

function SwapIcon() {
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
      <path d="M7 4 3 8l4 4" />
      <path d="M3 8h14" />
      <path d="m17 20 4-4-4-4" />
      <path d="M21 16H7" />
    </svg>
  )
}
