import type { LatLng } from '../pages/propertyAreaReducer'

export type DraftLocation = {
  center: LatLng
  zoom: number
  marker: LatLng | null
}

export type DelimitationDraft = {
  id: string
  status: 'in-progress'
  createdAt: string // ISO 8601
  updatedAt: string // ISO 8601
  location: DraftLocation | null
}

const STORAGE_KEY = 'hacarthon-geo:delimitation-draft'

export function loadDraft(): DelimitationDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DelimitationDraft
    return parsed.status === 'in-progress' ? parsed : null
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

// Creates a brand-new in-progress draft and persists it immediately.
export function createDraft(location: DraftLocation | null): DelimitationDraft {
  const now = new Date().toISOString()
  const draft: DelimitationDraft = {
    id: globalThis.crypto.randomUUID(),
    status: 'in-progress',
    createdAt: now,
    updatedAt: now,
    location,
  }
  saveDraft(draft)
  return draft
}
