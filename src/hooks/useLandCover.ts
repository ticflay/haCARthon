import { useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { CoverPolygon, CoverType } from '../lib/delimitationDraft'
import { clipToLimit, pointInPolygon } from '../lib/geometry'
import { usePerimeter } from './usePerimeter'

// The smallest ring that counts as an area (mirrors usePerimeter's MIN_RING).
const MIN_RING = 3

// Outcome of a save attempt, so the caller can warn when the area was trimmed to
// the limit ('clipped') or fell entirely outside it ('outside', not committed).
export type SaveResult = 'saved' | 'clipped' | 'outside' | 'discarded' | 'noop'

/**
 * Owns the land-cover polygons: a list of finished, typed polygons plus a single
 * "active" one currently being drawn/edited. The active geometry reuses
 * usePerimeter (so it gets the same add/drag/insert/undo behavior); finishing it
 * commits it into the list. Only the committed list is meant to be persisted.
 */
export function useLandCover(initial: CoverPolygon[]) {
  const [polygons, setPolygons] = useState<CoverPolygon[]>(initial)
  // The polygon being edited: its id (existing, or a freshly minted one for a
  // new area) and its type. null when nothing is being edited.
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeType, setActiveType] = useState<CoverType | null>(null)

  // The active polygon's editable geometry (one editor at a time is enough).
  const editor = usePerimeter(null)

  function beginWith(type: CoverType, vertices: LatLng[]) {
    setActiveType(type)
    setActiveId(globalThis.crypto.randomUUID())
    editor.reset(
      vertices.length > 0
        ? { vertices, closed: vertices.length >= MIN_RING, confirmed: false }
        : null,
    )
  }

  // Start a brand-new, empty area of the given type (draw from scratch).
  function startNew(type: CoverType) {
    beginWith(type, [])
  }

  // Start a new area of `type` seeded from an existing shape (the limit or any
  // cover polygon) — an independent copy the user can then trim.
  function copyFrom(vertices: LatLng[], type: CoverType) {
    beginWith(type, vertices)
  }

  // Fill the current active polygon's editor with vertices (e.g. from a copy or
  // a finished walk), keeping its id/type. No-op when nothing is active.
  function seedActive(vertices: LatLng[]) {
    if (activeId === null) return
    editor.reset({
      vertices,
      closed: vertices.length >= MIN_RING,
      confirmed: false,
    })
  }

  // Load an existing polygon back into the editor.
  function editExisting(id: string) {
    const target = polygons.find((p) => p.id === id)
    if (!target) return
    setActiveType(target.type)
    setActiveId(id)
    editor.reset({ vertices: target.vertices, closed: true, confirmed: false })
  }

  // Commit the active geometry into the list (upsert by id). When a `limit` is
  // given, the area is trimmed to it first (drawing outside is allowed; the
  // excess is cut here). A ring under 3 points is discarded; one that falls
  // entirely outside the limit is kept in the editor so the user can fix it.
  function save(limit?: LatLng[]): SaveResult {
    if (activeId === null || activeType === null) return 'noop'
    const drawn = editor.vertices
    if (drawn.length < MIN_RING) {
      cancel()
      return 'discarded'
    }
    let vertices = drawn
    let clipped = false
    if (limit && limit.length >= MIN_RING) {
      const wentOutside = drawn.some((v) => !pointInPolygon(v, limit))
      if (wentOutside) {
        const inside = clipToLimit(drawn, limit)
        if (inside.length < MIN_RING) return 'outside'
        vertices = inside
        clipped = true
      }
    }
    const id = activeId
    const type = activeType
    setPolygons((prev) => {
      if (prev.some((p) => p.id === id))
        return prev.map((p) => (p.id === id ? { ...p, vertices } : p))
      return [...prev, { id, type, vertices }]
    })
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
    return clipped ? 'clipped' : 'saved'
  }

  // Discard the active edit (the committed list is untouched).
  function cancel() {
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
  }

  function remove(id: string) {
    setPolygons((prev) => prev.filter((p) => p.id !== id))
    if (activeId === id) cancel()
  }

  // Replace the whole list (restore from draft / start over).
  function reset(next: CoverPolygon[]) {
    setPolygons(next)
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
  }

  return {
    polygons,
    activeId,
    activeType,
    editor,
    isEditing: activeId !== null,
    canSave: editor.vertices.length >= MIN_RING,
    startNew,
    copyFrom,
    seedActive,
    editExisting,
    save,
    cancel,
    remove,
    reset,
  }
}

export type UseLandCover = ReturnType<typeof useLandCover>
