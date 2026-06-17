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
}

const STORAGE_KEY = 'hacarthon-geo:delimitation-draft'

export function loadDraft(): DelimitationDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DelimitationDraft
    if (parsed.status !== 'in-progress') return null
    // Normalize drafts saved before the method/perimeter/walkTrack fields existed.
    return {
      ...parsed,
      method: parsed.method ?? null,
      perimeter: parsed.perimeter ?? null,
      walkTrack: parsed.walkTrack ?? null,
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
  }
  saveDraft(draft)
  return draft
}
