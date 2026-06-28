import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { OfflineStatusChip } from '../components/OfflineStatusChip'
import { MapDownloadControl } from '../components/MapDownloadControl'
import { useOfflineStatus } from '../hooks/useOfflineStatus'
import type { Bounds } from '../lib/tileDownload'
import { StepProgress } from '../components/StepProgress'
import { PropertyMap } from '../components/PropertyMap'
import { LocationCard, LocationHelperCard } from '../components/LocationCard'
import { PlaceSearch } from '../components/PlaceSearch'
import { StartChoice, type LocationPermission } from '../components/StartChoice'
import { PerimeterLayers } from '../components/PerimeterLayers'
import { CurrentLocationLayer } from '../components/CurrentLocationLayer'
import { DrawControls } from '../components/DrawControls'
import { WalkControls } from '../components/WalkControls'
import { WalkTrackLayer } from '../components/WalkTrackLayer'
import { HomesteadLayer } from '../components/HomesteadLayer'
import { SedeControls } from '../components/SedeControls'
import { TypedLayerControls } from '../components/TypedLayerControls'
import { AppRestritoControls } from '../components/AppRestritoControls'
import { LandCoverLayers } from '../components/LandCoverLayers'
import { LayerDataControl } from '../components/LayerDataControl'
import { ReviewScreen } from '../components/ReviewScreen'
import { StepInfoPopup } from '../components/StepInfoPopup'
import { useGeolocation } from '../hooks/useGeolocation'
import { usePerimeter } from '../hooks/usePerimeter'
import { useWalkTracking } from '../hooks/useWalkTracking'
import { useCurrentPosition } from '../hooks/useCurrentPosition'
import { useLandCover, useTypedLayer } from '../hooks/useLandCover'
import {
  BRAZIL_CENTER,
  initialState,
  reducer,
  type LatLng,
  type State,
} from './propertyAreaReducer'
import {
  clippedArea,
  formatArea,
  haversineMeters,
  pointInPolygon,
  polygonAreaSquareMeters,
  simplifyPath,
} from '../lib/geometry'
import { COVER_TYPES, COVER_KIND, coverTypeConfig } from '../lib/coverTypes'
import { SERVIDAO_TYPES, SERVIDAO_KIND, servidaoTypeConfig } from '../lib/servidaoTypes'
import { APP_TYPES, appTypeConfig } from '../lib/appTypes'
import { RESERVA_TYPES, RESERVA_KIND, reservaTypeConfig } from '../lib/reservaTypes'
import {
  fakeCover,
  fakeHomestead,
  fakeLimit,
  fakeServidao,
  fakeAppRestrito,
  fakeReservaLegal,
} from '../lib/shapefileDemo'
import {
  LayerAreasList,
  LayerActions,
  type StepSummary,
} from '../components/LayerSummaries'
import {
  clearDraft,
  createDraft,
  loadDraft,
  updateDraftActiveStep,
  updateDraftAppRestrito,
  updateDraftReservaLegal,
  updateDraftHomestead,
  updateDraftLandCover,
  updateDraftLocation,
  updateDraftMethod,
  updateDraftPerimeter,
  updateDraftServidao,
  updateDraftWalkTrack,
  type AppType,
  type CoverType,
  type DelimitationDraft,
  type DelimitationMethod,
  type DraftLocation,
  type Perimeter,
  type ReservaType,
  type ServidaoType,
  type Step,
  type WalkTrack,
} from '../lib/delimitationDraft'

const FLY_TO_ZOOM = 16

// No-op for the read-only PerimeterLayers callbacks (sede step shows the limit
// as a static outline — no editing).
const noop = () => {}

// Plain-language explanation of each step, shown in the info popup ("?"), so the
// panels can stay action-led (especially the collapsed mobile sheet).
const STEP_INFO: Record<Step, { title: string; description: string }> = {
  limite: {
    title: 'Limite do imóvel',
    description:
      'O limite é o contorno de toda a propriedade. Desenhe tocando no mapa para marcar os cantos, ou caminhe pela borda com o celular. Você pode arrastar e ajustar os pontos depois.',
  },
  sede: {
    title: 'Sede do imóvel',
    description:
      'A sede é o ponto principal do imóvel: a casa, o galpão ou a entrada da propriedade. Toque no mapa, dentro do limite, para marcar onde fica.',
  },
  cobertura: {
    title: 'Cobertura do solo',
    description:
      'Marque como a terra é usada dentro do imóvel. Escolha o tipo e desenhe a área no mapa (ou copie uma forma). Veja o que é cada tipo:',
  },
  servidao: {
    title: 'Servidão Administrativa',
    description:
      'Marque as faixas de servidão que passam dentro do imóvel — estradas, redes elétricas ou reservatórios do poder público. Esta etapa é opcional. Veja o que é cada tipo:',
  },
  app: {
    title: 'APP / Uso Restrito',
    description:
      'Marque as Áreas de Preservação Permanente e áreas de uso restrito dentro do imóvel. Esta etapa é opcional — marque só o que existir. Selecione uma camada para começar:',
  },
  reserva: {
    title: 'Reserva Legal',
    description:
      'Marque as áreas de Reserva Legal dentro do imóvel e classifique o status de cada uma. Esta etapa é opcional. Selecione uma camada para começar:',
  },
}

// Per-type explanations shown in the cobertura info popup.
const COVER_INFO_ITEMS = COVER_TYPES.map((t) => ({
  color: t.color,
  label: t.label,
  text: t.description,
}))

// Per-type explanations shown in the servidão info popup.
const SERVIDAO_INFO_ITEMS = SERVIDAO_TYPES.map((t) => ({
  color: t.color,
  label: t.label,
  text: t.description,
}))

// Per-type explanations shown in the APP info popup (functional types only).
const APP_INFO_ITEMS = APP_TYPES.filter((t) => t.draftReady !== false).map((t) => ({
  color: t.color,
  label: t.label,
  text: t.description,
}))

// Per-type explanations shown in the Reserva Legal info popup.
const RESERVA_INFO_ITEMS = RESERVA_TYPES.map((t) => ({
  color: t.color,
  label: t.label,
  text: t.description,
}))

// The per-type legend shown in a step's info popup (only the layer steps have one).
function infoItemsFor(step: Step) {
  if (step === 'cobertura') return COVER_INFO_ITEMS
  if (step === 'servidao') return SERVIDAO_INFO_ITEMS
  if (step === 'app') return APP_INFO_ITEMS
  if (step === 'reserva') return RESERVA_INFO_ITEMS
  return undefined
}

// Copy for the walk screen, which serves three targets (the limit, a cover area,
// or a servidão line).
function walkCopy(target: WalkTarget) {
  if (target === 'cobertura') {
    return {
      stepName: 'Cobertura do solo',
      targetName: 'o perímetro da área',
      finishResultName: 'um perímetro da área',
      idleTitle: 'Caminhe pela área',
      drawLinkLabel: 'desenhar a área no mapa',
    }
  }
  if (target === 'servidao') {
    return {
      stepName: 'Servidão Administrativa',
      targetName: 'a linha da servidão',
      finishResultName: 'uma linha',
      idleTitle: 'Caminhe pela servidão',
      drawLinkLabel: 'desenhar no mapa',
    }
  }
  if (target === 'app') {
    return {
      stepName: 'APP / Uso Restrito',
      targetName: 'o perímetro da área',
      finishResultName: 'um perímetro',
      idleTitle: 'Caminhe pela APP',
      drawLinkLabel: 'desenhar no mapa',
    }
  }
  if (target === 'reserva') {
    return {
      stepName: 'Reserva Legal',
      targetName: 'o perímetro da área',
      finishResultName: 'um perímetro',
      idleTitle: 'Caminhe pela Reserva Legal',
      drawLinkLabel: 'desenhar no mapa',
    }
  }
  return {
    stepName: 'Definir limites do imóvel',
    targetName: 'a divisa do imóvel',
    finishResultName: 'um perímetro',
    idleTitle: 'Caminhe pelo limite',
    drawLinkLabel: 'desenhar no mapa',
  }
}

// Persisted preference: once the user opts out, intros never auto-open again.
const HIDE_INTROS_KEY = 'hacarthon-geo:hide-step-intros'

function loadHideIntros(): boolean {
  try {
    return localStorage.getItem(HIDE_INTROS_KEY) === '1'
  } catch {
    return false
  }
}

// Douglas–Peucker tolerance (meters) used to turn a walked route into perimeter
// vertices: small enough to keep real corners, large enough to smooth GPS wobble
// and avoid hundreds of vertices. The editor lets the user refine afterwards.
const WALK_SIMPLIFY_TOLERANCE_M = 5
type WalkTarget = 'limite' | 'cobertura' | 'servidao' | 'app' | 'reserva'

// The walk sub-mode follows whichever step started it; restored from the draft's
// active step (only cobertura/servidão/app/reserva walks target a layer area).
function initialWalkTarget(step: Step | undefined): WalkTarget {
  if (step === 'cobertura') return 'cobertura'
  if (step === 'servidao') return 'servidao'
  if (step === 'app') return 'app'
  if (step === 'reserva') return 'reserva'
  return 'limite'
}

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
  // Opens the location card as a navigation helper while drawing (not a step):
  // search / locate to move the map view, then close. Never touches the perimeter.
  const [locationHelperOpen, setLocationHelperOpen] = useState(false)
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
  const [walkTarget, setWalkTarget] = useState<WalkTarget>(() =>
    initialWalkTarget(loadDraft()?.activeStep),
  )
  // Drives the "walk" gate; kept in sync with the browser permission state.
  const [locationPermission, setLocationPermission] =
    useState<LocationPermission>('unknown')

  // Which step of the boundary screen is active, seeded from a restored draft.
  const [activeStep, setActiveStep] = useState<Step>(
    () => loadDraft()?.activeStep ?? 'limite',
  )
  // The homestead ("sede") point, seeded from a restored draft. Placement is
  // constrained to inside the limit by HomesteadLayer.
  const [homestead, setHomestead] = useState<LatLng | null>(
    () => loadDraft()?.homestead ?? null,
  )
  // The step whose explanation popup is open (via the "i"); null when closed.
  const [infoStep, setInfoStep] = useState<Step | null>(null)
  // Steps whose intro popup already auto-opened (mobile only), so it shows once.
  const seenIntros = useRef<Set<Step>>(new Set())
  // Persisted opt-out: when true, intros never auto-open (the "i" still works).
  // Toggled by the checkbox in the info popup, any time.
  const [hideIntros, setHideIntros] = useState(loadHideIntros)
  function setHideIntrosPref(checked: boolean) {
    setHideIntros(checked)
    try {
      if (checked) localStorage.setItem(HIDE_INTROS_KEY, '1')
      else localStorage.removeItem(HIDE_INTROS_KEY)
    } catch {
      // Storage unavailable — at least applies for this session.
    }
  }
  // After cobertura, a read-only review/summary (placeholder).
  const [reviewing, setReviewing] = useState(false)
  // Map visibility of saved layers (keys: 'limite', 'sede', cover ids). Session
  // only — a view preference, not persisted to the draft.
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(() => new Set())
  // A navigation/edit action held behind the "discard unsaved cover area?" guard.
  const [pendingNav, setPendingNav] = useState<{ run: () => void } | null>(null)
  // A short, gentle hint shown over the map (e.g. tapping outside the limit).
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const showNotice = useCallback((message: string) => {
    setNotice(message)
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = globalThis.setTimeout(() => setNotice(null), 2800)
  }, [])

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

  // The land-cover polygons, seeded from a restored draft.
  const landCoverCtl = useLandCover(draft?.landCover ?? [])
  const coverPolygons = landCoverCtl.polygons

  // The administrative-easement polygons (optional step), seeded from the draft.
  // Infraestrutura/Utilidade draw as a line + width (corridor); Reservatório is a
  // polygon — the hook resolves the mode/width from the type config.
  const servidaoCtl = useTypedLayer<ServidaoType>(draft?.servidao ?? [], {
    geometriesOf: (t) => servidaoTypeConfig(t).geometries ?? ['polygon'],
    defaultWidthOf: (t) => servidaoTypeConfig(t).defaultWidthMeters,
  })
  const servidaoPolygons = servidaoCtl.polygons
  // The optional servidão step is "concluded" (✓) once it has been visited, even
  // when left empty. Seeded true if a restored draft already passed through it.
  const [servidaoVisited, setServidaoVisited] = useState(() => {
    const d = loadDraft()
    return d?.activeStep === 'servidao' || (d?.servidao?.length ?? 0) > 0
  })

  // APP / Uso Restrito polygons (optional step), seeded from the draft. Line types
  // (waterways) use a fixed corridor width from the type config; polygon types are
  // drawn directly — the hook resolves geometry/width from the type config.
  const appCtl = useTypedLayer<AppType>(draft?.appRestrito ?? [], {
    geometriesOf: (t) => appTypeConfig(t).geometries ?? ['polygon'],
    defaultWidthOf: (t) => appTypeConfig(t).defaultWidthMeters,
  })
  const appPolygons = appCtl.polygons
  // Same "visited = concluded" pattern as servidão.
  const [appVisited, setAppVisited] = useState(() => {
    const d = loadDraft()
    return d?.activeStep === 'app' || (d?.appRestrito?.length ?? 0) > 0
  })

  // Reserva Legal polygons (optional step), seeded from the draft.
  const reservaCtl = useTypedLayer<ReservaType>(draft?.reservaLegal ?? [], {
    geometriesOf: () => ['polygon'],
    defaultWidthOf: () => undefined,
  })
  const reservaPolygons = reservaCtl.polygons
  // Same "visited = concluded" pattern as servidão.
  const [reservaVisited, setReservaVisited] = useState(() => {
    const d = loadDraft()
    return d?.activeStep === 'reserva' || (d?.reservaLegal?.length ?? 0) > 0
  })

  // Live "you are here" blue dot, shown in the drawing editor (permission
  // granted). Skipped during the walk — the walk has its own live marker — and
  // during region selection, where the pin already stands in for the position.
  const liveLocation = useCurrentPosition(
    locationPermission === 'granted' &&
      delimitationStarted &&
      startChosen &&
      !walkRecording,
  )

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

  // Autosave the committed land-cover polygons (same store-direct pattern).
  useEffect(() => {
    const stored = loadDraft()
    if (!stored) return
    if (JSON.stringify(stored.landCover) === JSON.stringify(coverPolygons)) return
    updateDraftLandCover(stored, coverPolygons)
  }, [coverPolygons])

  // Autosave the committed administrative-easement polygons (same pattern).
  useEffect(() => {
    const stored = loadDraft()
    if (!stored) return
    if (JSON.stringify(stored.servidao) === JSON.stringify(servidaoPolygons)) return
    updateDraftServidao(stored, servidaoPolygons)
  }, [servidaoPolygons])

  // Autosave the committed APP / Uso Restrito polygons (same pattern).
  useEffect(() => {
    const stored = loadDraft()
    if (!stored) return
    if (JSON.stringify(stored.appRestrito) === JSON.stringify(appPolygons)) return
    updateDraftAppRestrito(stored, appPolygons)
  }, [appPolygons])

  // Autosave the committed Reserva Legal polygons (same pattern).
  useEffect(() => {
    const stored = loadDraft()
    if (!stored) return
    if (JSON.stringify(stored.reservaLegal) === JSON.stringify(reservaPolygons)) return
    updateDraftReservaLegal(stored, reservaPolygons)
  }, [reservaPolygons])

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

  // Going back from the entry door ("Como começar?") to adjust the region.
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
    if (walkTarget === 'cobertura') {
      if (landCoverCtl.isEditing) landCoverCtl.seedActive(vertices)
      else landCoverCtl.copyFrom(vertices, landCoverCtl.activeType ?? 'consolidada')
    } else if (walkTarget === 'servidao') {
      if (servidaoCtl.isEditing) servidaoCtl.seedActive(vertices)
      else servidaoCtl.copyFrom(vertices, servidaoCtl.activeType ?? 'infraestrutura')
    } else if (walkTarget === 'app') {
      if (appCtl.isEditing) appCtl.seedActive(vertices)
      else appCtl.copyFrom(vertices, appCtl.activeType ?? 'rio-ate-10')
    } else if (walkTarget === 'reserva') {
      if (reservaCtl.isEditing) reservaCtl.seedActive(vertices)
      else reservaCtl.copyFrom(vertices, reservaCtl.activeType ?? 'proposta')
    } else {
      const perimeter: Perimeter = {
        vertices,
        closed: vertices.length >= 3,
        confirmed: false,
      }
      perimeterCtl.reset(perimeter)
      setDraft((prev) =>
        prev
          ? updateDraftWalkTrack({ ...prev, perimeter, method: 'walk' }, null)
          : prev,
      )
    }
    const layerWalk = walkTarget === 'cobertura' || walkTarget === 'servidao' || walkTarget === 'app' || walkTarget === 'reserva'
    walkCtl.reset(null)
    setWalkRecording(false)
    setWalkTarget('limite')
    if (layerWalk) {
      const stored = loadDraft()
      if (stored) updateDraftWalkTrack(stored, null)
    }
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
    setWalkTarget('limite')
    setDraft((prev) => (prev ? updateDraftWalkTrack(prev, null) : prev))
  }

  // Enter the walk sub-mode (the editor's "Caminhar pelo limite"). Lands in the
  // idle preview (live position showing) — recording begins on "Iniciar". Any
  // current perimeter is replaced (the editor confirms first).
  function startWalk() {
    perimeterCtl.reset(null)
    walkCtl.reset(null)
    setWalkTarget('limite')
    setWalkRecording(true)
    setDraft((prev) =>
      prev ? updateDraftWalkTrack({ ...prev, perimeter: null }, null) : prev,
    )
  }

  function startCoverWalk() {
    if (!landCoverCtl.isEditing) landCoverCtl.startNew('consolidada')
    else landCoverCtl.seedActive([])
    walkCtl.reset(null)
    setWalkTarget('cobertura')
    setWalkRecording(true)
    const stored = loadDraft()
    if (stored) updateDraftWalkTrack(stored, null)
  }

  function startServidaoWalk() {
    if (!servidaoCtl.isEditing) servidaoCtl.startNew('infraestrutura')
    else servidaoCtl.seedActive([])
    walkCtl.reset(null)
    setWalkTarget('servidao')
    setWalkRecording(true)
    const stored = loadDraft()
    if (stored) updateDraftWalkTrack(stored, null)
  }

  function startAppWalk() {
    if (!appCtl.isEditing) appCtl.startNew('rio-ate-10')
    else appCtl.seedActive([])
    walkCtl.reset(null)
    setWalkTarget('app')
    setWalkRecording(true)
    const stored = loadDraft()
    if (stored) updateDraftWalkTrack(stored, null)
  }

  function startReservaWalk() {
    if (!reservaCtl.isEditing) reservaCtl.startNew('proposta')
    else reservaCtl.seedActive([])
    walkCtl.reset(null)
    setWalkTarget('reserva')
    setWalkRecording(true)
    const stored = loadDraft()
    if (stored) updateDraftWalkTrack(stored, null)
  }

  // Resume walking from where a finished walk stopped: seed the track with the
  // current vertices (paused — never auto-records) and re-enter recording.
  function continueWalk() {
    if (!livePerimeter) return
    walkCtl.reset({ points: livePerimeter.vertices, status: 'paused' })
    setWalkTarget('limite')
    setWalkRecording(true)
  }

  function continueDraft() {
    setResumePending(false)
    setDelimitationStarted(true)
    // Resuming straight into cobertura with no areas yet: start drawing.
    if (
      activeStep === 'cobertura' &&
      !landCoverCtl.isEditing &&
      landCoverCtl.polygons.length === 0
    ) {
      landCoverCtl.startNew('consolidada')
    }
  }

  // On mobile, auto-open a step's explanation the first time it's entered (the
  // panel stays action-led; desktop shows the explanation inline instead).
  function maybeIntroOnMobile(step: Step) {
    if (hideIntros || seenIntros.current.has(step)) return
    const isMobile = globalThis.matchMedia?.('(max-width: 767px)').matches
    if (!isMobile) return
    seenIntros.current.add(step)
    setInfoStep(step)
  }

  // Move between boundary steps, persisting the choice (offline-first).
  function goToStep(step: Step) {
    // Leaving a step ends any in-progress group edit (its changes are already
    // committed live); entering via a group-edit action re-enters it after this.
    landCoverCtl.endGroupEdit()
    servidaoCtl.endGroupEdit()
    appCtl.endGroupEdit()
    reservaCtl.endGroupEdit()
    setActiveStep(step)
    setReviewing(false)
    // First time in cobertura (no areas yet) lands straight in drawing the
    // mandatory consolidada; returning with areas opens the calm list.
    if (
      step === 'cobertura' &&
      !landCoverCtl.isEditing &&
      landCoverCtl.polygons.length === 0
    ) {
      landCoverCtl.startNew('consolidada')
    }
    // Servidão is optional: entering it never forces a drawing — it just opens
    // the (possibly empty) list. Visiting it marks the step concluded (✓).
    if (step === 'servidao') setServidaoVisited(true)
    // APP / Uso Restrito is also optional — same pattern.
    if (step === 'app') setAppVisited(true)
    // Reserva Legal is also optional — same pattern.
    if (step === 'reserva') setReservaVisited(true)
    const stored = loadDraft()
    if (stored) updateDraftActiveStep(stored, step)
    maybeIntroOnMobile(step)
  }

  // Place / move the homestead. The layer already constrained `coords` to inside
  // the limit, so this just records it.
  function placeHomestead(coords: LatLng) {
    setHomestead(coords)
    const stored = loadDraft()
    if (stored) updateDraftHomestead(stored, coords)
  }

  function removeHomestead() {
    setHomestead(null)
    const stored = loadDraft()
    if (stored) updateDraftHomestead(stored, null)
  }

  // Entry door: pick how to start. Draw → the editor; walk → the walk screen in
  // idle preview (live position), recording starts when the user taps "Iniciar".
  function selectStart(method: DelimitationMethod) {
    setStartChosen(true)
    if (method === 'walk') {
      walkCtl.reset(null)
      setWalkTarget('limite')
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
    setWalkTarget('limite')
    setDelimitationStarted(false)
    setActiveStep('limite')
    setHomestead(null)
    setReviewing(false)
    perimeterCtl.reset(null)
    walkCtl.reset(null)
    landCoverCtl.reset([])
    servidaoCtl.reset([])
    setServidaoVisited(false)
    appCtl.reset([])
    setAppVisited(false)
    reservaCtl.reset([])
    setReservaVisited(false)
  }

  const offlineStatus = useOfflineStatus()

  // Approximate viewport bounds from center + zoom for tile download.
  // If a drawn perimeter exists, prefer its tighter bbox (with ~20% margin).
  function downloadBounds(): Bounds {
    if (limitVertices.length >= 3) {
      const lats = limitVertices.map((v) => v[0])
      const lngs = limitVertices.map((v) => v[1])
      const latSpan = Math.max(...lats) - Math.min(...lats)
      const lngSpan = Math.max(...lngs) - Math.min(...lngs)
      const margin = Math.max(latSpan, lngSpan) * 0.2 + 0.002
      return {
        north: Math.max(...lats) + margin,
        south: Math.min(...lats) - margin,
        east: Math.max(...lngs) + margin,
        west: Math.min(...lngs) - margin,
      }
    }
    const center = state.center ?? BRAZIL_CENTER
    // Rough viewport half-span in degrees for a ~400×700 px mobile screen.
    const span = 360 / 2 ** state.zoom * 1.5
    return {
      north: center[0] + span * 0.5,
      south: center[0] - span * 0.5,
      east: center[1] + span * 0.75,
      west: center[1] - span * 0.75,
    }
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
  // The single boundary screen, in one of its steps / sub-modes.
  const inBoundary = delimitationStarted && startChosen
  const walkRecordingActive = walkScreenActive
  // The limit editor is only the active map mode during the 'limite' step.
  const editorActive = inBoundary && !walkRecording && activeStep === 'limite'
  // The homestead step: the confirmed limit shows as a static outline and the
  // map places the house marker.
  const sedeActive = inBoundary && activeStep === 'sede'
  // Cobertura do solo — typed-polygon step (land cover).
  const coberturaActive = inBoundary && activeStep === 'cobertura'
  // Servidão administrativa — typed-polygon step (optional easements).
  const servidaoActive = inBoundary && activeStep === 'servidao'
  // APP / Uso Restrito — typed-polygon step (optional).
  const appActive = inBoundary && activeStep === 'app'
  // Reserva Legal — typed-polygon step (optional, last).
  const reservaActive = inBoundary && activeStep === 'reserva'
  const limitVertices = livePerimeter?.vertices ?? []
  // On any step screen (not while walking), saved layers from the other steps
  // stay on the map as read-only context; the active step adds editing on top.
  const showContext = inBoundary && !walkRecording

  // Map taps add/place a point here → show the pin cursor and a hint. Suppressed
  // while the location helper navigates the map.
  const addingPolygonPoint =
    !locationHelperOpen &&
    !walkRecording &&
    ((editorActive && perimeterCtl.editable) ||
      (coberturaActive && !reviewing && landCoverCtl.isEditing) ||
      (servidaoActive && !reviewing && servidaoCtl.isEditing) ||
      (appActive && !reviewing && appCtl.isEditing) ||
      (reservaActive && !reviewing && reservaCtl.isEditing))
  const addPointMode =
    !locationHelperOpen && (addingPolygonPoint || sedeActive)
  function addPointHint(): string | null {
    if (locationHelperOpen) return null
    if (sedeActive) return 'Clique para posicionar a sede'
    if (editorActive && perimeterCtl.editable) {
      return perimeterCtl.vertices.length === 0
        ? 'Clique para posicionar o primeiro ponto'
        : 'Clique para adicionar um ponto'
    }
    if (coberturaActive && !walkRecording && landCoverCtl.isEditing) {
      return landCoverCtl.editor.vertices.length === 0
        ? 'Clique para posicionar o primeiro ponto'
        : 'Clique para adicionar um ponto'
    }
    if (servidaoActive && !walkRecording && servidaoCtl.isEditing) {
      return servidaoCtl.editor.vertices.length === 0
        ? 'Clique para posicionar o primeiro ponto'
        : 'Clique para adicionar um ponto'
    }
    if (appActive && !walkRecording && appCtl.isEditing) {
      return appCtl.editor.vertices.length === 0
        ? 'Clique para posicionar o primeiro ponto'
        : 'Clique para adicionar um ponto'
    }
    if (reservaActive && !walkRecording && reservaCtl.isEditing) {
      return reservaCtl.editor.vertices.length === 0
        ? 'Clique para posicionar o primeiro ponto'
        : 'Clique para adicionar um ponto'
    }
    return null
  }
  // Sede is mandatory: advancing needs a homestead that sits inside the limit
  // (re-checked here so a later limit shrink also gates the step).
  const canAdvanceSede =
    homestead !== null && pointInPolygon(homestead, limitVertices)

  // Steps shown as concluded (✓) in the shared stepper. A confirmed perimeter
  // marks 'limite'; a valid homestead marks 'sede'.
  const completedSteps: Step[] = []
  if (perimeterCtl.confirmed) completedSteps.push('limite')
  if (canAdvanceSede) completedSteps.push('sede')
  // Cobertura is done when at least one consolidada has area inside the limit.
  // (Drawing past the limit is allowed; only the inside part counts.)
  const coberturaValid = coverPolygons.some(
    (p) => p.type === 'consolidada' && clippedArea(p.vertices, limitVertices) > 0,
  )
  if (coberturaValid) completedSteps.push('cobertura')
  // Servidão is optional: it counts as concluded once the user has visited it
  // (even empty), so it never reads as "missing" when skipped on purpose.
  if (servidaoVisited) completedSteps.push('servidao')
  // APP / Uso Restrito is also optional — same pattern.
  if (appVisited) completedSteps.push('app')
  // Reserva Legal is optional — same pattern.
  if (reservaVisited) completedSteps.push('reserva')

  // Confirming the perimeter advances to the Sede step automatically.
  function confirmPerimeter() {
    perimeterCtl.confirm()
    goToStep('sede')
  }

  // Demo shapefile import: fill the active step with sample data. The chosen file
  // is intentionally ignored for now (see lib/shapefileDemo.ts) — these stand in
  // for parsing a real shapefile so the import flow is demonstrable.
  function importLimitShapefile() {
    const ref = state.marker ?? state.center ?? BRAZIL_CENTER
    perimeterCtl.reset({ vertices: fakeLimit(ref), closed: true, confirmed: false })
  }

  function importSedeShapefile() {
    const point =
      limitVertices.length >= 3
        ? fakeHomestead(limitVertices)
        : (state.marker ?? state.center ?? BRAZIL_CENTER)
    placeHomestead(point)
  }

  function importCoverShapefile() {
    if (limitVertices.length < 3) {
      showNotice('Defina o limite antes de importar a cobertura.')
      return
    }
    landCoverCtl.reset([...coverPolygons, ...fakeCover(limitVertices)])
  }

  function importServidaoShapefile() {
    if (limitVertices.length < 3) {
      showNotice('Defina o limite antes de importar a servidão.')
      return
    }
    servidaoCtl.reset([...servidaoPolygons, ...fakeServidao(limitVertices)])
  }

  function importAppShapefile() {
    if (limitVertices.length < 3) {
      showNotice('Defina o limite antes de importar APPs.')
      return
    }
    appCtl.reset([...appPolygons, ...fakeAppRestrito(limitVertices)])
  }

  function importReservaShapefile() {
    if (limitVertices.length < 3) {
      showNotice('Defina o limite antes de importar a Reserva Legal.')
      return
    }
    reservaCtl.reset([...reservaPolygons, ...fakeReservaLegal(limitVertices)])
  }

  // ----- Layer visibility (esconder/exibir) -----
  function toggleHidden(key: string) {
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  function unhide(key: string) {
    setHiddenLayers((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }
  // Make every given area visible (used when starting to edit a type group, so
  // hidden areas reappear while being adjusted).
  function unhideMany(keys: string[]) {
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      let changed = false
      for (const k of keys) if (next.delete(k)) changed = true
      return changed ? next : prev
    })
  }
  // Hide or show every area of a layer at once (drives the aggregate eye toggle).
  function toggleAllOf(polygons: { id: string }[]) {
    const allHidden =
      polygons.length > 0 && polygons.every((p) => hiddenLayers.has(p.id))
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      for (const p of polygons) {
        if (allHidden) next.delete(p.id)
        else next.add(p.id)
      }
      return next
    })
  }
  const toggleAllCover = () => toggleAllOf(coverPolygons)
  const toggleAllServidao = () => toggleAllOf(servidaoPolygons)
  const toggleAllApp = () => toggleAllOf(appPolygons)
  const toggleAllReserva = () => toggleAllOf(reservaPolygons)
  // Per-type visibility (one row in the grouped summaries toggles its whole type).
  const toggleCoverType = (type: CoverType) =>
    toggleAllOf(coverPolygons.filter((p) => p.type === type))
  const toggleServidaoType = (type: ServidaoType) =>
    toggleAllOf(servidaoPolygons.filter((p) => p.type === type))
  const toggleAppType = (type: AppType) =>
    toggleAllOf(appPolygons.filter((p) => p.type === type))
  const toggleReservaType = (type: ReservaType) =>
    toggleAllOf(reservaPolygons.filter((p) => p.type === type))

  // ----- Unsaved-layer guard -----
  // The only unsaved state is an in-progress polygon drawing (cover or servidão);
  // navigating/editing away while it has points asks to discard first.
  const hasUnsavedLayer =
    (landCoverCtl.isEditing && landCoverCtl.editor.vertices.length > 0) ||
    (servidaoCtl.isEditing && servidaoCtl.editor.vertices.length > 0) ||
    (appCtl.isEditing && appCtl.editor.vertices.length > 0) ||
    (reservaCtl.isEditing && reservaCtl.editor.vertices.length > 0)
  function confirmIfUnsaved(action: () => void) {
    if (hasUnsavedLayer) setPendingNav({ run: action })
    else action()
  }
  function requestGoToStep(step: Step) {
    confirmIfUnsaved(() => goToStep(step))
  }

  // ----- Edit / remove from the layer summaries and review -----
  function editLimit() {
    confirmIfUnsaved(() => {
      unhide('limite')
      goToStep('limite')
      if (perimeterCtl.confirmed) perimeterCtl.edit()
    })
  }
  function editSede() {
    confirmIfUnsaved(() => {
      unhide('sede')
      goToStep('sede')
    })
  }
  // Edit every area of a type at once on the map: unhide them, go to the step,
  // and enter the layer's group-edit mode.
  function editCoverGroup(type: CoverType) {
    confirmIfUnsaved(() => {
      unhideMany(coverPolygons.filter((p) => p.type === type).map((p) => p.id))
      goToStep('cobertura')
      landCoverCtl.startGroupEdit(type)
    })
  }
  function editServidaoGroup(type: ServidaoType) {
    confirmIfUnsaved(() => {
      unhideMany(
        servidaoPolygons.filter((p) => p.type === type).map((p) => p.id),
      )
      goToStep('servidao')
      servidaoCtl.startGroupEdit(type)
    })
  }
  function editAppGroup(type: AppType) {
    confirmIfUnsaved(() => {
      unhideMany(appPolygons.filter((p) => p.type === type).map((p) => p.id))
      goToStep('app')
      appCtl.startGroupEdit(type)
    })
  }
  function editReservaGroup(type: ReservaType) {
    confirmIfUnsaved(() => {
      unhideMany(reservaPolygons.filter((p) => p.type === type).map((p) => p.id))
      goToStep('reserva')
      reservaCtl.startGroupEdit(type)
    })
  }

  function removeCoverType(type: CoverType) {
    landCoverCtl.reset(coverPolygons.filter((p) => p.type !== type))
  }

  function removeServidaoType(type: ServidaoType) {
    servidaoCtl.reset(servidaoPolygons.filter((p) => p.type !== type))
  }

  function removeAppType(type: AppType) {
    appCtl.reset(appPolygons.filter((p) => p.type !== type))
  }

  function removeReservaType(type: ReservaType) {
    reservaCtl.reset(reservaPolygons.filter((p) => p.type !== type))
  }

  // The shared blue "you are here" dot, sourced from the ambient watch while
  // drawing and from the walk's own live position while walking — same pin.
  function currentLocationDot(): { position: LatLng; accuracy: number | null } | null {
    if (walkRecordingActive && walkCtl.currentPosition)
      return { position: walkCtl.currentPosition, accuracy: walkCtl.lastAccuracy }
    if (editorActive || sedeActive || coberturaActive || servidaoActive || appActive || reservaActive)
      return liveLocation
    return null
  }
  const locationDot = currentLocationDot()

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
    if (sedeActive) {
      const points = [...limitVertices]
      if (homestead) points.push(homestead)
      if (points.length > 0) return points
      return state.marker ? [state.marker] : null
    }
    if (coberturaActive || servidaoActive || appActive || reservaActive) {
      if (limitVertices.length > 0) return limitVertices
      return state.marker ? [state.marker] : null
    }
    return null
  }

  // The location card body: search field, the light navigation helper, or the
  // full entry card. Kept as a function to avoid a nested ternary in the JSX.
  function renderLocationCardBody() {
    if (isSearching) {
      return (
        <PlaceSearch
          onSelect={(coords) => {
            dispatch({ type: 'RESULT_SELECTED', coords })
            if (!locationHelperOpen) setMinimized(true)
          }}
          onCancel={() => dispatch({ type: 'CANCEL_SEARCH' })}
        />
      )
    }
    if (locationHelperOpen) {
      return (
        <LocationHelperCard
          status={state.status}
          onUseLocation={handleUseLocation}
          onOpenSearch={() => dispatch({ type: 'OPEN_SEARCH' })}
        />
      )
    }
    return (
      <LocationCard
        status={state.status}
        onUseLocation={handleUseLocation}
        onOpenSearch={() => dispatch({ type: 'OPEN_SEARCH' })}
        onConfirm={confirmLocation}
      />
    )
  }

  // Per-step concise summaries shown on the collapsed desktop stepper rows
  // (area in ha + edit/remove/hide). Built here so all the data/actions are local.
  // Header actions stay light (show/hide + edit); removing happens in the
  // expanded cobertura list and in the review, never on the collapsed row.
  const coverTotalArea = coverPolygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limitVertices),
    0,
  )
  const allCoverHidden =
    coverPolygons.length > 0 && coverPolygons.every((p) => hiddenLayers.has(p.id))
  const servidaoTotalArea = servidaoPolygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limitVertices),
    0,
  )
  const allServidaoHidden =
    servidaoPolygons.length > 0 &&
    servidaoPolygons.every((p) => hiddenLayers.has(p.id))
  const appTotalArea = appPolygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limitVertices),
    0,
  )
  const allAppHidden =
    appPolygons.length > 0 && appPolygons.every((p) => hiddenLayers.has(p.id))
  const reservaTotalArea = reservaPolygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limitVertices),
    0,
  )
  const allReservaHidden =
    reservaPolygons.length > 0 && reservaPolygons.every((p) => hiddenLayers.has(p.id))
  const stepSummaries: Partial<Record<Step, StepSummary>> = {
    limite:
      limitVertices.length >= 3
        ? {
            areaLabel: formatArea(polygonAreaSquareMeters(limitVertices)),
            actions: (
              <LayerActions
                hidden={hiddenLayers.has('limite')}
                onEdit={editLimit}
                onToggleHidden={() => toggleHidden('limite')}
              />
            ),
          }
        : undefined,
    sede: homestead
      ? {
          actions: (
            <LayerActions
              hidden={hiddenLayers.has('sede')}
              onEdit={editSede}
              onToggleHidden={() => toggleHidden('sede')}
            />
          ),
        }
      : undefined,
    cobertura:
      coverPolygons.length > 0
        ? {
            actions: (
              <LayerActions
                hidden={allCoverHidden}
                onEdit={() => requestGoToStep('cobertura')}
                onToggleHidden={toggleAllCover}
              />
            ),
            extra: (
              <LayerAreasList
                polygons={coverPolygons}
                limit={limitVertices}
                typeConfig={coverTypeConfig}
                hiddenIds={hiddenLayers}
                info={`${coverPolygons.length} área(s) · ${formatArea(coverTotalArea)}`}
                onEditType={editCoverGroup}
                onToggleType={toggleCoverType}
              />
            ),
          }
        : undefined,
    servidao: servidaoVisited
      ? {
          areaLabel:
            servidaoPolygons.length > 0 ? undefined : 'Opcional · nenhuma',
          actions:
            servidaoPolygons.length > 0 ? (
              <LayerActions
                hidden={allServidaoHidden}
                onEdit={() => requestGoToStep('servidao')}
                onToggleHidden={toggleAllServidao}
              />
            ) : undefined,
          extra:
            servidaoPolygons.length > 0 ? (
              <LayerAreasList
                polygons={servidaoPolygons}
                limit={limitVertices}
                typeConfig={servidaoTypeConfig}
                hiddenIds={hiddenLayers}
                info={`${servidaoPolygons.length} área(s) · ${formatArea(servidaoTotalArea)}`}
                onEditType={editServidaoGroup}
                onToggleType={toggleServidaoType}
              />
            ) : undefined,
        }
      : undefined,
    app: appVisited
      ? {
          areaLabel:
            appPolygons.length > 0 ? undefined : 'Opcional · nenhuma',
          actions:
            appPolygons.length > 0 ? (
              <LayerActions
                hidden={allAppHidden}
                onEdit={() => requestGoToStep('app')}
                onToggleHidden={toggleAllApp}
              />
            ) : undefined,
          extra:
            appPolygons.length > 0 ? (
              <LayerAreasList
                polygons={appPolygons}
                limit={limitVertices}
                typeConfig={appTypeConfig}
                hiddenIds={hiddenLayers}
                info={`${appPolygons.length} área(s) · ${formatArea(appTotalArea)}`}
                onEditType={editAppGroup}
                onToggleType={toggleAppType}
              />
            ) : undefined,
        }
      : undefined,
    reserva: reservaVisited
      ? {
          areaLabel:
            reservaPolygons.length > 0 ? undefined : 'Opcional · nenhuma',
          actions:
            reservaPolygons.length > 0 ? (
              <LayerActions
                hidden={allReservaHidden}
                onEdit={() => requestGoToStep('reserva')}
                onToggleHidden={toggleAllReserva}
              />
            ) : undefined,
          extra:
            reservaPolygons.length > 0 ? (
              <LayerAreasList
                polygons={reservaPolygons}
                limit={limitVertices}
                typeConfig={reservaTypeConfig}
                hiddenIds={hiddenLayers}
                info={`${reservaPolygons.length} área(s) · ${formatArea(reservaTotalArea)}`}
                onEditType={editReservaGroup}
                onToggleType={toggleReservaType}
              />
            ) : undefined,
        }
      : undefined,
  }

  return (
    <div className="relative flex h-full w-full flex-col">
      {!expanded && (
        <AppHeader
          title="Solumn GEOCAR"
          statusSlot={
            <OfflineStatusChip
              online={offlineStatus.online}
              download={offlineStatus.download}
            />
          }
        />
      )}
      {/* The macro CAR progress bar. Hidden on mobile once inside the boundary
          screen — the in-panel stepper already shows the sub-steps there. */}
      {!expanded && (
        <div className={inBoundary ? 'hidden md:block' : ''}>
          <StepProgress activeStep="geo" />
        </div>
      )}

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
            addPointMode={addPointMode}
            addPointHint={addPointHint()}
          >
            {/* LIMIT — editable on its own step, static read-only context on the
                others. The outline is drawn here (never by LandCoverLayers). */}
            {editorActive && !hiddenLayers.has('limite') && (
              <PerimeterLayers
                vertices={perimeterCtl.vertices}
                closed={perimeterCtl.closed}
                selectedIndex={perimeterCtl.selectedIndex}
                // Freeze the drawing while the location helper navigates the map,
                // so a tap moves nowhere near the geometry (no accidental points).
                editable={perimeterCtl.editable && !locationHelperOpen}
                onAddVertex={perimeterCtl.addVertex}
                onInsertVertex={perimeterCtl.insertVertex}
                onSelectVertex={perimeterCtl.select}
                onDragStart={perimeterCtl.startDrag}
                onDragVertex={perimeterCtl.dragVertex}
              />
            )}
            {showContext && !editorActive && limitVertices.length >= 3 && !hiddenLayers.has('limite') && (
              <PerimeterLayers
                vertices={limitVertices}
                closed
                selectedIndex={null}
                editable={false}
                onAddVertex={noop}
                onInsertVertex={noop}
                onSelectVertex={noop}
                onDragStart={noop}
                onDragVertex={noop}
              />
            )}

            {/* COVER — saved areas (clipped) as context on every step; the active
                editable polygon shows only while the cobertura step is active. */}
            {showContext && (coverPolygons.length > 0 || landCoverCtl.isEditing) && (
              <LandCoverLayers
                limit={limitVertices}
                ctl={landCoverCtl}
                typeConfig={coverTypeConfig}
                hiddenIds={hiddenLayers}
                // The limit outline is drawn separately above.
                limitHidden
                frozen={!coberturaActive || reviewing || locationHelperOpen}
              />
            )}

            {/* SERVIDÃO — same as cover, editable only on the servidão step. */}
            {showContext && (servidaoPolygons.length > 0 || servidaoCtl.isEditing) && (
              <LandCoverLayers
                limit={limitVertices}
                ctl={servidaoCtl}
                typeConfig={servidaoTypeConfig}
                hiddenIds={hiddenLayers}
                limitHidden
                frozen={!servidaoActive || reviewing || locationHelperOpen}
              />
            )}

            {/* APP / USO RESTRITO — same as cover, editable only on the app step. */}
            {showContext && (appPolygons.length > 0 || appCtl.isEditing) && (
              <LandCoverLayers
                limit={limitVertices}
                ctl={appCtl}
                typeConfig={appTypeConfig}
                hiddenIds={hiddenLayers}
                limitHidden
                frozen={!appActive || reviewing || locationHelperOpen}
              />
            )}

            {/* RESERVA LEGAL — same as cover, editable only on the reserva step. */}
            {showContext && (reservaPolygons.length > 0 || reservaCtl.isEditing) && (
              <LandCoverLayers
                limit={limitVertices}
                ctl={reservaCtl}
                typeConfig={reservaTypeConfig}
                hiddenIds={hiddenLayers}
                limitHidden
                frozen={!reservaActive || reviewing || locationHelperOpen}
              />
            )}

            {/* SEDE — editable on its own step, read-only context elsewhere. */}
            {sedeActive && !hiddenLayers.has('sede') && (
              <HomesteadLayer
                position={homestead}
                limit={limitVertices}
                onPlace={placeHomestead}
                onReject={() =>
                  showNotice('A sede precisa ficar dentro do limite do imóvel.')
                }
                // Freeze placement while the location helper navigates the map.
                readOnly={locationHelperOpen}
              />
            )}
            {showContext && !sedeActive && homestead && !hiddenLayers.has('sede') && (
              <HomesteadLayer position={homestead} readOnly />
            )}
            {walkRecordingActive && <WalkTrackLayer path={walkCtl.path} />}
            {locationDot && (
              <CurrentLocationLayer
                position={locationDot.position}
                accuracy={locationDot.accuracy}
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

        {/* Unified location card. Shown as the entry step (definingRegion) and,
            while drawing, as a navigation helper (locationHelperOpen) — same UI,
            but confirm/close just dismisses it and never touches the perimeter. */}
        {(definingRegion || locationHelperOpen) && (
          <>
            {/* Mobile entry only: once located, collapse to a compact bar. */}
            {definingRegion && minimized && !isSearching && (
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

            {/* Full card. In entry mode it hides on mobile while minimized; as a
                helper it's always shown. */}
            <div
              className={`${definingRegion && minimized ? 'hidden md:block ' : ''}pointer-events-auto absolute bottom-5 left-1/2 z-1000 max-h-[78vh] w-[min(92vw,24rem)] -translate-x-1/2 animate-sheet-in overflow-y-auto rounded-2xl bg-paper-50 p-5 shadow-2xl shadow-forest-900/25`}
            >
              {/* Close: helper → dismiss; entry → minimize to the compact bar. */}
              {!isSearching && (
                <button
                  type="button"
                  onClick={() =>
                    locationHelperOpen ? setLocationHelperOpen(false) : setMinimized(true)
                  }
                  aria-label="Fechar"
                  className={`absolute right-2.5 top-2.5 rounded-full p-1.5 text-ink-600 transition hover:bg-paper-100 active:scale-95 ${locationHelperOpen ? '' : 'md:hidden'}`}
                >
                  <CloseIcon />
                </button>
              )}
              {renderLocationCardBody()}
            </div>
          </>
        )}

        {/* Boundary screen — walk recording sub-mode. */}
        {walkRecordingActive && (
          <WalkControls
            ctl={walkCtl}
            stepName={walkCopy(walkTarget).stepName}
            targetName={walkCopy(walkTarget).targetName}
            finishResultName={walkCopy(walkTarget).finishResultName}
            idleTitle={walkCopy(walkTarget).idleTitle}
            drawLinkLabel={walkCopy(walkTarget).drawLinkLabel}
            onFinish={finishWalk}
            onDiscard={discardWalk}
            onExit={exitWalkToEditor}
          />
        )}

        {/* Boundary screen — manual editor (always the home; walk is an action).
            Hidden while the location helper is open so they don't overlap. */}
        {editorActive && !locationHelperOpen && (
          <DrawControls
            ctl={perimeterCtl}
            method={method}
            onStartWalk={startWalk}
            onContinueWalk={continueWalk}
            onConfirm={confirmPerimeter}
            onAdvance={() => goToStep('sede')}
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('limite')}
            summaries={stepSummaries}
          />
        )}

        {/* Boundary screen — homestead ("sede") step. */}
        {sedeActive && !locationHelperOpen && (
          <SedeControls
            homestead={homestead}
            onRemove={removeHomestead}
            onBack={() => goToStep('limite')}
            onAdvance={() => goToStep('cobertura')}
            canAdvance={canAdvanceSede}
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('sede')}
            summaries={stepSummaries}
          />
        )}

        {/* Boundary screen — land-cover step. */}
        {coberturaActive && !reviewing && !locationHelperOpen && (
          <TypedLayerControls
            kind={COVER_KIND}
            ctl={landCoverCtl}
            limit={limitVertices}
            onBack={() => confirmIfUnsaved(() => goToStep('sede'))}
            onAdvance={() => confirmIfUnsaved(() => goToStep('servidao'))}
            onStartWalk={startCoverWalk}
            canAdvance={coberturaValid}
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('cobertura')}
            onNotice={showNotice}
            hiddenIds={hiddenLayers}
            onEditType={editCoverGroup}
            onToggleType={toggleCoverType}
            summaries={stepSummaries}
          />
        )}

        {/* Boundary screen — administrative-easement step (optional). */}
        {servidaoActive && !reviewing && !locationHelperOpen && (
          <TypedLayerControls
            kind={SERVIDAO_KIND}
            ctl={servidaoCtl}
            limit={limitVertices}
            onBack={() => confirmIfUnsaved(() => goToStep('cobertura'))}
            onAdvance={() => confirmIfUnsaved(() => goToStep('app'))}
            onStartWalk={startServidaoWalk}
            canAdvance
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('servidao')}
            onNotice={showNotice}
            hiddenIds={hiddenLayers}
            onEditType={editServidaoGroup}
            onToggleType={toggleServidaoType}
            summaries={stepSummaries}
          />
        )}

        {/* Boundary screen — APP / Uso Restrito step (optional). */}
        {appActive && !reviewing && !locationHelperOpen && (
          <AppRestritoControls
            ctl={appCtl}
            limit={limitVertices}
            onBack={() => confirmIfUnsaved(() => goToStep('servidao'))}
            onAdvance={() => confirmIfUnsaved(() => goToStep('reserva'))}
            onStartWalk={startAppWalk}
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('app')}
            onNotice={showNotice}
            hiddenIds={hiddenLayers}
            onEditType={editAppGroup}
            onToggleType={toggleAppType}
            summaries={stepSummaries}
          />
        )}

        {/* Boundary screen — Reserva Legal step (optional, last). */}
        {reservaActive && !reviewing && !locationHelperOpen && (
          <TypedLayerControls
            kind={RESERVA_KIND}
            ctl={reservaCtl}
            limit={limitVertices}
            onBack={() => confirmIfUnsaved(() => goToStep('app'))}
            onAdvance={() => confirmIfUnsaved(() => setReviewing(true))}
            onStartWalk={startReservaWalk}
            canAdvance
            completedSteps={completedSteps}
            onGoToStep={requestGoToStep}
            onOpenInfo={() => setInfoStep('reserva')}
            onNotice={showNotice}
            hiddenIds={hiddenLayers}
            onEditType={editReservaGroup}
            onToggleType={toggleReservaType}
            summaries={stepSummaries}
          />
        )}

        {/* Review / summary — full-screen overlay, no map visible. */}
        {reviewing && (
          <div className="absolute inset-0 z-[2000] bg-paper-50">
            <ReviewScreen
              limit={limitVertices}
              homestead={homestead}
              coverPolygons={coverPolygons}
              servidaoPolygons={servidaoPolygons}
              appPolygons={appPolygons}
              reservaPolygons={reservaPolygons}
              onBack={() => setReviewing(false)}
              onContinue={() =>
                showNotice('Próxima etapa: Alertas e pendências (em breve).')
              }
              onEditLimit={editLimit}
              onEditSede={editSede}
              onRemoveSede={removeHomestead}
              onEditCoverType={editCoverGroup}
              onRemoveCoverType={removeCoverType}
              onEditServidaoType={editServidaoGroup}
              onRemoveServidaoType={removeServidaoType}
              onEditAppType={editAppGroup}
              onRemoveAppType={removeAppType}
              onEditReservaType={editReservaGroup}
              onRemoveReservaType={removeReservaType}
            />
          </div>
        )}

        {/* Offline map download — shown whenever a location is set. */}
        {!locationHelperOpen && !walkRecording && state.center && (
          <div className="pointer-events-auto absolute w-9 h-9 md:w-auto md:h-auto top-[100px] right-3 md:top-3 md:bottom-5 md:right-72 z-1000">
            <MapDownloadControl
              bounds={downloadBounds()}
              currentZoom={state.zoom}
              onDownloadStateChange={offlineStatus.setDownload}
            />
          </div>
        )}

        {/* Navigation helper: reopen the location card to search / relocate the
            map view. Available on every boundary step (not while walking — the
            walk follows the live GPS position). Top-left, offset past the
            desktop sidebar. */}
        {(editorActive || sedeActive || coberturaActive || servidaoActive || appActive || reservaActive || reviewing) &&
          !locationHelperOpen && (
          <button
            type="button"
            onClick={() => setLocationHelperOpen(true)}
            className="pointer-events-auto absolute left-3 top-3 z-1000 flex items-center gap-1.5 rounded-xl border border-white/30 bg-forest-900/80 px-3 py-2 text-sm font-medium text-paper-50 shadow-lg backdrop-blur transition hover:bg-forest-900 active:scale-[0.99] md:left-[calc(20%+0.75rem)]"
          >
            <LocationPinIcon />
            <span className='hidden md:flex'>Localização</span>
          </button>
        )}

        {/* Floating import/export for the active step's layer (top-right, under
            the view controls). One per step so the function references are
            passed directly (the step name doubles as the shapefile layer name).
            Hidden while the location helper navigates. */}
        {editorActive && !locationHelperOpen && (
          <LayerDataControl
            layer="limite"
            onImport={importLimitShapefile}
            canExport={limitVertices.length >= 3}
          />
        )}
        {sedeActive && !locationHelperOpen && (
          <LayerDataControl
            layer="sede"
            onImport={importSedeShapefile}
            canExport={homestead !== null}
          />
        )}
        {coberturaActive && !reviewing && !locationHelperOpen && (
          <LayerDataControl
            layer="cobertura"
            onImport={importCoverShapefile}
            canExport={coverPolygons.length > 0}
          />
        )}
        {servidaoActive && !reviewing && !locationHelperOpen && (
          <LayerDataControl
            layer="servidao"
            onImport={importServidaoShapefile}
            canExport={servidaoPolygons.length > 0}
          />
        )}
        {appActive && !reviewing && !locationHelperOpen && (
          <LayerDataControl
            layer="app"
            onImport={importAppShapefile}
            canExport={appPolygons.length > 0}
          />
        )}
        {reservaActive && !reviewing && !locationHelperOpen && (
          <LayerDataControl
            layer="reserva"
            onImport={importReservaShapefile}
            canExport={reservaPolygons.length > 0}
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

        {/* Step explanation popup, opened from the "i" on the panel. */}
        {infoStep && (
          <StepInfoPopup
            title={STEP_INFO[infoStep].title}
            description={STEP_INFO[infoStep].description}
            items={infoItemsFor(infoStep)}
            onClose={() => setInfoStep(null)}
            dontShowAgain={hideIntros}
            onToggleDontShowAgain={setHideIntrosPref}
          />
        )}

        {/* Mobile: a fixed hint below the top controls (no hover cursor on
            touch). Desktop uses the follow-cursor hint inside the map instead. */}
        {addPointHint() && !notice && (
          <div className="pointer-events-none absolute left-1/2 top-16 z-1000 flex max-w-[88%] -translate-x-1/2 items-center gap-1.5 rounded-full bg-forest-900/85 px-3.5 py-1.5 text-center text-[13px] font-medium text-paper-50 shadow-lg backdrop-blur animate-sheet-in md:hidden">
            <PinHintIcon />
            {addPointHint()}
          </div>
        )}

        {/* Gentle, transient hint over the map (e.g. tap outside the limit). */}
        {notice && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-[2100] w-[min(92vw,26rem)] -translate-x-1/2 animate-sheet-in rounded-xl bg-forest-900/90 px-4 py-2.5 text-center text-sm font-medium text-paper-50 shadow-lg backdrop-blur">
            {notice}
          </div>
        )}
      </div>

      {/* Guard: navigating/editing away from an unsaved cover drawing. */}
      {pendingNav && (
        <div className="absolute inset-0 z-1200 flex items-center justify-center bg-forest-900/50 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-forest-900">
              Descartar área não salva?
            </h3>
            <p className="mt-2 text-sm text-ink-600">
              Você tem uma área de cobertura em andamento que ainda não foi
              salva. Se continuar, ela será descartada.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setPendingNav(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={`${primaryButton} bg-red-700 shadow-none hover:bg-red-800`}
                onClick={() => {
                  const run = pendingNav.run
                  setPendingNav(null)
                  landCoverCtl.cancel()
                  servidaoCtl.cancel()
                  appCtl.cancel()
                  reservaCtl.cancel()
                  run()
                }}
              >
                Descartar e continuar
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

function PinHintIcon() {
  return (
    <svg
      width="14"
      height="14"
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

function LocationPinIcon() {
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


