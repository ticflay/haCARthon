import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { StepProgress } from '../components/StepProgress'
import { PropertyMap } from '../components/PropertyMap'
import { LocationCard } from '../components/LocationCard'
import { PlaceSearch } from '../components/PlaceSearch'
import { StartChoice, type LocationPermission } from '../components/StartChoice'
import { PerimeterLayers } from '../components/PerimeterLayers'
import { DrawControls } from '../components/DrawControls'
import { WalkControls } from '../components/WalkControls'
import { WalkTrackLayer } from '../components/WalkTrackLayer'
import { useGeolocation } from '../hooks/useGeolocation'
import { usePerimeter } from '../hooks/usePerimeter'
import { useWalkTracking } from '../hooks/useWalkTracking'
import {
  BRAZIL_CENTER,
  initialState,
  reducer,
  type LatLng,
  type State,
} from './propertyAreaReducer'
import { haversineMeters, simplifyPath } from '../lib/geometry'
import {
  clearDraft,
  createDraft,
  loadDraft,
  updateDraftLocation,
  updateDraftMethod,
  updateDraftPerimeter,
  updateDraftWalkTrack,
  type DelimitationDraft,
  type DelimitationMethod,
  type DraftLocation,
  type Perimeter,
  type WalkTrack,
} from '../lib/delimitationDraft'

const FLY_TO_ZOOM = 16

// Douglas–Peucker tolerance (meters) used to turn a walked route into perimeter
// vertices: small enough to keep real corners, large enough to smooth GPS wobble
// and avoid hundreds of vertices. The editor lets the user refine afterwards.
const WALK_SIMPLIFY_TOLERANCE_M = 5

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

// Same value-equality guard for the walk-track autosave (points are tuples).
function sameTrack(a: WalkTrack | null, b: WalkTrack | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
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
  // Whether the user has answered the entry door ("Como começar?"). True once a
  // start is picked, or on resume when the draft already has work. Seeded from
  // the draft so a reload restores straight into the boundary screen.
  const [startChosen, setStartChosen] = useState(() => {
    const d = loadDraft()
    return Boolean(d?.method || d?.perimeter || d?.walkTrack)
  })
  // Whether the boundary screen is in the walk sub-mode (vs the editor).
  const [walkRecording, setWalkRecording] = useState(() =>
    Boolean(loadDraft()?.walkTrack),
  )
  // Drives the "walk" gate; kept in sync with the browser permission state.
  const [locationPermission, setLocationPermission] =
    useState<LocationPermission>('unknown')

  // The walk screen is on-stage: its GPS watch should run (live position preview)
  // even before recording starts.
  const walkScreenActive = delimitationStarted && startChosen && walkRecording

  // US 07: the editable perimeter geometry, seeded from a restored draft. The
  // undo/redo history lives here (session only); the draft stores the result.
  const perimeterCtl = usePerimeter(draft?.perimeter ?? null)
  const livePerimeter = perimeterCtl.perimeter

  // US 08: the live walking track, seeded from a restored draft (comes back
  // paused — recording never resumes on its own). The watch runs while the walk
  // screen is active so the live position shows before "Iniciar".
  const walkCtl = useWalkTracking(draft?.walkTrack ?? null, walkScreenActive)
  const liveTrack = walkCtl.track

  // Autosave the perimeter on every change (offline-first). Writes straight to
  // storage (reading the freshest draft) so it never calls setState in an
  // effect; the in-memory draft is kept correct at the few save sites that also
  // touch the draft (confirmLocation / selectStart) by injecting livePerimeter.
  useEffect(() => {
    const stored = loadDraft()
    if (!stored || samePerimeter(stored.perimeter, livePerimeter)) return
    updateDraftPerimeter(stored, livePerimeter)
  }, [livePerimeter])

  // Autosave the walking track on every recorded point (offline-first), same
  // store-direct pattern as the perimeter so it never setStates in an effect.
  useEffect(() => {
    const stored = loadDraft()
    if (!stored || sameTrack(stored.walkTrack, liveTrack)) return
    updateDraftWalkTrack(stored, liveTrack)
  }, [liveTrack])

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

  // Confirming the region enters delimitation. The entry door ("Como começar?")
  // shows only when nothing has been chosen/captured yet (derived from
  // startChosen), so returning here and re-confirming never re-asks.
  function confirmLocation() {
    setDraft((prev) =>
      prev
        ? // Inject the live perimeter so saving the location can't clobber it.
          updateDraftLocation({ ...prev, perimeter: livePerimeter }, currentLocation)
        : createDraft(currentLocation),
    )
    setDelimitationStarted(true)
  }

  // From the boundary screen, go back to adjust the region (pin stays put).
  // Pause any live walk first — recording must not continue off-screen.
  function changeLocation() {
    walkCtl.pause()
    setMinimized(false)
    setDelimitationStarted(false)
  }

  // Finish the walk: the full recorded route is simplified into a closed,
  // unconfirmed perimeter that flows into the editor — "revise e ajuste depois".
  // The raw track is cleared; the result lives in `perimeter`, method = 'walk'.
  function finishWalk() {
    const route = walkCtl.path
    if (route.length < 2) return
    let vertices = simplifyPath(route, WALK_SIMPLIFY_TOLERANCE_M)
    // Drop a closing vertex that lands right back on the start (a walked loop),
    // so the closed ring doesn't carry a zero-length edge.
    const last = vertices.at(-1)
    if (
      vertices.length > 3 &&
      last &&
      haversineMeters(vertices[0], last) < WALK_SIMPLIFY_TOLERANCE_M
    ) {
      vertices = vertices.slice(0, -1)
    }
    // A short route may yield only 2 vertices — that's an open line the editor
    // closes once a 3rd corner is added; closed mirrors the editor's rule.
    const perimeter: Perimeter = {
      vertices,
      closed: vertices.length >= 3,
      confirmed: false,
    }
    perimeterCtl.reset(perimeter)
    walkCtl.reset(null)
    setWalkRecording(false)
    setDraft((prev) =>
      prev
        ? updateDraftWalkTrack({ ...prev, perimeter, method: 'walk' }, null)
        : prev,
    )
  }

  // Discard the recorded path and start the walk over from zero (stays in the
  // walk sub-mode, back to the "Iniciar" screen).
  function discardWalk() {
    walkCtl.reset(null)
    setDraft((prev) => (prev ? updateDraftWalkTrack(prev, null) : prev))
  }

  // Leave the walk sub-mode for the editor (offered from the idle walk screen,
  // so there are no recorded points to lose). Clears the empty track.
  function exitWalkToEditor() {
    walkCtl.reset(null)
    setWalkRecording(false)
    setDraft((prev) => (prev ? updateDraftWalkTrack(prev, null) : prev))
  }

  // Enter the walk sub-mode (the editor's "Caminhar pelo limite"). Lands in the
  // idle preview (live position showing) — recording begins on "Iniciar". Any
  // current perimeter is replaced (the editor confirms first).
  function startWalk() {
    perimeterCtl.reset(null)
    walkCtl.reset(null)
    setWalkRecording(true)
    setDraft((prev) =>
      prev ? updateDraftWalkTrack({ ...prev, perimeter: null }, null) : prev,
    )
  }

  // Resume walking from where a finished walk stopped: seed the track with the
  // current vertices (paused — never auto-records) and re-enter recording.
  function continueWalk() {
    if (!livePerimeter) return
    walkCtl.reset({ points: livePerimeter.vertices, status: 'paused' })
    setWalkRecording(true)
  }

  function continueDraft() {
    setResumePending(false)
    setDelimitationStarted(true)
  }

  // Entry door: pick how to start. Draw → the editor; walk → the walk screen in
  // idle preview (live position), recording starts when the user taps "Iniciar".
  function selectStart(method: DelimitationMethod) {
    setStartChosen(true)
    if (method === 'walk') {
      walkCtl.reset(null)
      setWalkRecording(true)
      return
    }
    // Draw: persist the starting method so a reload lands in the editor.
    setDraft((prev) =>
      prev
        ? updateDraftMethod({ ...prev, perimeter: livePerimeter }, 'draw')
        : prev,
    )
  }

  // "Começar de novo": discard the draft and go back to the location card,
  // keeping the current map region so the user can adjust or search from there.
  function restartDraft() {
    clearDraft()
    setDraft(null)
    setResumePending(false)
    setConfirmingDiscard(false)
    setMinimized(false)
    setStartChosen(false)
    setWalkRecording(false)
    setDelimitationStarted(false)
    perimeterCtl.reset(null)
    walkCtl.reset(null)
  }

  const isSearching = state.status === 'searching'
  // While locating, the device position is about to recenter the pin — block all
  // interaction so the user can't move it just to have it jump on success.
  const isLocating = state.status === 'locating'
  // Defining the region: the unified location card is shown and the pin is movable.
  // These work in expanded mode too — expanding only hides the header chrome.
  const definingRegion = !resumePending && !delimitationStarted
  const showResume = resumePending && !delimitationStarted
  const method = draft?.method ?? null
  // The entry door — once, before anything has been chosen/captured.
  const showStartChoice = delimitationStarted && !startChosen
  // The single boundary screen, in one of two sub-modes.
  const inBoundary = delimitationStarted && startChosen
  const walkRecordingActive = walkScreenActive
  const editorActive = inBoundary && !walkRecording

  // "Voltar à área": frame the active geometry (drawn perimeter or walking
  // track), falling back to the pin before any point exists. Null otherwise so
  // the control stays hidden.
  function recenterTarget(): LatLng[] | null {
    if (walkRecordingActive) {
      if (walkCtl.path.length > 0) return walkCtl.path
      if (walkCtl.currentPosition) return [walkCtl.currentPosition]
      return state.marker ? [state.marker] : null
    }
    if (editorActive) {
      if (livePerimeter && livePerimeter.vertices.length > 0)
        return livePerimeter.vertices
      return state.marker ? [state.marker] : null
    }
    return null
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
            hideMarker={inBoundary}
            expanded={expanded}
            onToggleExpand={toggleExpanded}
            recenterTarget={recenterTarget()}
          >
            {editorActive && (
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
            {walkRecordingActive && (
              <WalkTrackLayer
                path={walkCtl.path}
                recording={walkCtl.status === 'recording'}
                current={walkCtl.currentPosition}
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

        {/* Boundary screen — walk recording sub-mode. */}
        {walkRecordingActive && (
          <WalkControls
            ctl={walkCtl}
            locationCoord={state.marker ?? state.center}
            onGoToLocation={changeLocation}
            onFinish={finishWalk}
            onDiscard={discardWalk}
            onExit={exitWalkToEditor}
          />
        )}

        {/* Boundary screen — manual editor (always the home; walk is an action). */}
        {editorActive && (
          <DrawControls
            ctl={perimeterCtl}
            method={method}
            locationCoord={state.marker ?? state.center}
            onGoToLocation={changeLocation}
            onStartWalk={startWalk}
            onContinueWalk={continueWalk}
          />
        )}

        {/* Entry door over the persistent map: how to start the boundary. */}
        {showStartChoice && (
          <StartChoice
            permission={locationPermission}
            onSelect={selectStart}
            onRequestPermission={requestLocationPermission}
            onBack={changeLocation}
          />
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


