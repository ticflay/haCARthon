import type { LatLng } from '../pages/propertyAreaReducer'

export type DraftLocation = {
  center: LatLng
  zoom: number
  marker: LatLng | null
}

export type DelimitationMethod = 'draw' | 'walk'

// The drawn boundary. Vertices are in insertion order; `closed` marks the ring
// as closed (last → first) and `confirmed` locks it from further edits (US 07).
export type Perimeter = {
  vertices: LatLng[]
  closed: boolean
  confirmed: boolean
}

// The in-progress walking track (US 08). Holds the raw recorded points and the
// recording state, so a refresh mid-walk doesn't lose progress. It is cleared
// (set to null) on finish, when the points are converted into `perimeter`.
export type WalkStatus = 'recording' | 'paused' | 'finished'

export type WalkTrack = {
  points: LatLng[]
  status: WalkStatus
}

// The steps inside the boundary screen, switched via the side panel. They all
// share the same persistent map; `activeStep` is the one being edited.
export type Step = 'limite' | 'sede' | 'cobertura' | 'servidao' | 'app' | 'reserva'

// Canonical step order — drives the stepper and the "Etapa X de N" counter.
export const STEP_ORDER: Step[] = [
  'limite',
  'sede',
  'cobertura',
  'servidao',
  'app',
  'reserva',
]

// The collapsed-bar badge, e.g. "1 de 6". Derived from STEP_ORDER so the total
// stays correct as steps are added — never hardcode "N de 4".
export function stepBadge(step: Step): string {
  return `${STEP_ORDER.indexOf(step) + 1} de ${STEP_ORDER.length}`
}

// How a typed area is drawn: a closed polygon, or an open line the user widths
// into a corridor (roads, power lines).
export type LayerGeometry = 'polygon' | 'line'

// A typed polygon drawn inside the limit: a type tag plus a plain vertex ring
// (closed implicitly). Both land-cover and administrative-easement layers are
// just instances of this shape with different type unions.
export type LayerPolygon<T extends string> = {
  id: string
  type: T
  // The renderable area: a hand-drawn polygon, or — for linear easements — the
  // corridor buffered from `line`/`widthMeters`. Always used for display/clip/area.
  vertices: LatLng[]
  // Linear easements only (roads, power lines): the drawn centerline (open) and
  // the corridor width in meters. Absent for polygon items.
  line?: LatLng[]
  widthMeters?: number
}

// Land-cover classification of the soil inside the limit.
export type CoverType = 'consolidada' | 'remanescente' | 'pousio'
export type CoverPolygon = LayerPolygon<CoverType>

// Administrative easements ("servidão administrativa") crossing the property:
// public infrastructure (roads), public utility (power lines) and government
// reservoirs (water supply / power generation). All optional.
export type ServidaoType = 'infraestrutura' | 'utilidade' | 'reservatorio'
export type ServidaoPolygon = LayerPolygon<ServidaoType>

// APP (Área de Preservação Permanente) and restricted-use areas. Line types
// (waterways) generate a fixed-width corridor on save; polygon types are drawn
// directly. Non-functional variants appear in the UI but trigger no action.
// Reserva Legal status types. All polygon-only (no corridor/line geometry).
export type ReservaType =
  | 'proposta'
  | 'aprovada-nao-averbada'
  | 'averbada'
  | 'compensacao-outro-imovel'
export type ReservaPolygon = LayerPolygon<ReservaType>

export type AppType =
  // APPs de curso d'água
  | 'rio-ate-10'
  | 'rio-10-50'
  | 'rio-50-200'
  | 'rio-200-600'
  | 'rio-acima-600'
  | 'lago-natural'
  | 'nascente'
  // APPs especiais
  | 'reservatorio-artificial'
  | 'vereda'
  | 'reservatorio-energia'
  | 'manguezal'
  | 'restinga'
  | 'banhado'
  // APPs de relevo
  | 'topo-morro'
  | 'altitude-1800'
  | 'chapada'
  | 'declividade-45'
  // Uso restrito
  | 'uso-restrito-declividade'
  | 'uso-restrito-pantaneiro'
export type AppPolygon = LayerPolygon<AppType>

export type DelimitationDraft = {
  id: string
  status: 'in-progress'
  createdAt: string // ISO 8601
  updatedAt: string // ISO 8601
  location: DraftLocation | null
  // How the perimeter will be marked; null until the user chooses (US 02).
  method: DelimitationMethod | null
  // The drawn boundary; null until the user starts drawing (US 07).
  perimeter: Perimeter | null
  // The walking track in progress; null unless a walk is underway (US 08).
  walkTrack: WalkTrack | null
  // The homestead point ("sede"); null until placed. Must sit inside the limit.
  homestead: LatLng | null
  // The land-cover polygons drawn inside the limit; empty until any is drawn.
  landCover: CoverPolygon[]
  // The administrative-easement polygons; empty until any is drawn (optional step).
  servidao: ServidaoPolygon[]
  // APP / Uso Restrito polygons; empty until any is drawn (optional step).
  appRestrito: AppPolygon[]
  // Reserva Legal polygons; empty until any is drawn (optional step).
  reservaLegal: ReservaPolygon[]
  // Which step the boundary screen is on; defaults to 'limite'.
  activeStep: Step
}

const STORAGE_KEY = 'hacarthon-geo:delimitation-draft'

export function loadDraft(): DelimitationDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DelimitationDraft
    if (parsed.status !== 'in-progress') return null
    // Normalize drafts saved before later fields existed (back-compat).
    return {
      ...parsed,
      method: parsed.method ?? null,
      perimeter: parsed.perimeter ?? null,
      walkTrack: parsed.walkTrack ?? null,
      homestead: parsed.homestead ?? null,
      landCover: parsed.landCover ?? [],
      servidao: parsed.servidao ?? [],
      appRestrito: parsed.appRestrito ?? [],
      reservaLegal: parsed.reservaLegal ?? [],
      activeStep: parsed.activeStep ?? 'limite',
    }
  } catch {
    return null
  }
}

export function saveDraft(draft: DelimitationDraft): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Storage unavailable (private mode / quota) — the in-session draft still works.
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

// Updates the region of an existing draft (keeps id/createdAt), bumping updatedAt.
export function updateDraftLocation(
  draft: DelimitationDraft,
  location: DraftLocation | null,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    location,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the marking method on an existing draft, bumping updatedAt.
export function updateDraftMethod(
  draft: DelimitationDraft,
  method: DelimitationMethod | null,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    method,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the drawn perimeter on an existing draft, bumping updatedAt.
export function updateDraftPerimeter(
  draft: DelimitationDraft,
  perimeter: Perimeter | null,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    perimeter,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the in-progress walking track on an existing draft, bumping updatedAt.
export function updateDraftWalkTrack(
  draft: DelimitationDraft,
  walkTrack: WalkTrack | null,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    walkTrack,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the homestead point on an existing draft, bumping updatedAt.
export function updateDraftHomestead(
  draft: DelimitationDraft,
  homestead: LatLng | null,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    homestead,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the land-cover polygons on an existing draft, bumping updatedAt.
export function updateDraftLandCover(
  draft: DelimitationDraft,
  landCover: CoverPolygon[],
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    landCover,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the administrative-easement polygons on an existing draft, bumping updatedAt.
export function updateDraftServidao(
  draft: DelimitationDraft,
  servidao: ServidaoPolygon[],
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    servidao,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the APP / Uso Restrito polygons on an existing draft, bumping updatedAt.
export function updateDraftAppRestrito(
  draft: DelimitationDraft,
  appRestrito: AppPolygon[],
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    appRestrito,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the Reserva Legal polygons on an existing draft, bumping updatedAt.
export function updateDraftReservaLegal(
  draft: DelimitationDraft,
  reservaLegal: ReservaPolygon[],
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    reservaLegal,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Sets the active step on an existing draft, bumping updatedAt.
export function updateDraftActiveStep(
  draft: DelimitationDraft,
  activeStep: Step,
): DelimitationDraft {
  const updated: DelimitationDraft = {
    ...draft,
    activeStep,
    updatedAt: new Date().toISOString(),
  }
  saveDraft(updated)
  return updated
}

// Creates a brand-new in-progress draft and persists it immediately.
export function createDraft(location: DraftLocation | null): DelimitationDraft {
  const now = new Date().toISOString()
  const draft: DelimitationDraft = {
    id: globalThis.crypto.randomUUID(),
    status: 'in-progress',
    createdAt: now,
    updatedAt: now,
    location,
    method: null,
    perimeter: null,
    walkTrack: null,
    homestead: null,
    landCover: [],
    servidao: [],
    appRestrito: [],
    reservaLegal: [],
    activeStep: 'limite',
  }
  saveDraft(draft)
  return draft
}
