import { useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type {
  CoverPolygon,
  CoverType,
  LayerGeometry,
  LayerPolygon,
} from '../lib/delimitationDraft'
import { bufferLine, pointInPolygon } from '../lib/geometry'
import { usePerimeter, type UsePerimeter } from './usePerimeter'

// The smallest ring that counts as an area (mirrors usePerimeter's MIN_RING).
const MIN_RING = 3
// A line corridor only needs two points to define a segment.
const MIN_LINE = 2
// Fallback corridor width (meters) when a line type declares no default.
const DEFAULT_WIDTH_M = 10
const POLYGON_ONLY: LayerGeometry[] = ['polygon']

// Optional per-type behavior: which drawing modes a type offers (first is the
// default) and the starting corridor width for line mode. Land cover omits this
// (everything is a polygon).
export type TypedLayerOptions<T extends string> = {
  geometriesOf?: (type: T) => LayerGeometry[]
  defaultWidthOf?: (type: T) => number | undefined
}

// Outcome of a save attempt. The full drawn geometry is always kept; the caller
// can note when part of it sits outside the limit ('savedWithOutside'), since
// that excess is saved but not displayed/measured.
export type SaveResult = 'saved' | 'savedWithOutside' | 'discarded' | 'noop'

// The shape returned by useTypedLayer, parameterized by the layer's type union.
export type UseTypedLayer<T extends string> = {
  polygons: LayerPolygon<T>[]
  activeId: string | null
  activeType: T | null
  // Geometry mode of the area being drawn (polygon or line corridor), and the
  // modes the active type allows (so the UI can offer a switch).
  activeGeometry: LayerGeometry
  activeGeometries: LayerGeometry[]
  setActiveGeometry: (mode: LayerGeometry) => void
  // Corridor width (meters) for the active line; meaningless for polygons.
  activeWidth: number
  setActiveWidth: (meters: number) => void
  editor: UsePerimeter
  isEditing: boolean
  canSave: boolean
  startNew: (type: T) => void
  copyFrom: (vertices: LatLng[], type: T) => void
  seedActive: (vertices: LatLng[]) => void
  editExisting: (id: string) => void
  save: (limit?: LatLng[], widthOverride?: number) => SaveResult
  cancel: () => void
  remove: (id: string) => void
  reset: (next: LayerPolygon<T>[]) => void
  // ----- Group edit -----
  // Edit every saved area of a single type at once, directly on the map (their
  // vertices are draggable simultaneously). null when not group-editing.
  groupType: T | null
  // The vertex tapped on the map across the whole group (id + index), or null.
  groupSelected: { id: string; index: number } | null
  canGroupUndo: boolean
  canGroupRedo: boolean
  startGroupEdit: (type: T) => void
  endGroupEdit: () => void
  selectGroupVertex: (id: string, index: number) => void
  clearGroupSelection: () => void
  // Snapshot once at drag start so the whole drag is a single undo step.
  dragGroupStart: () => void
  dragGroupVertex: (id: string, index: number, coords: LatLng) => void
  insertGroupVertex: (id: string, index: number, coords: LatLng) => void
  removeGroupVertex: (id: string, index: number) => void
  removeGroupPolygon: (id: string) => void
  groupUndo: () => void
  groupRedo: () => void
}

/**
 * Owns a list of typed polygons (land cover, administrative easements, …) plus a
 * single "active" one currently being drawn/edited. The active geometry reuses
 * usePerimeter (so it gets the same add/drag/insert/undo behavior); finishing it
 * commits it into the list. Only the committed list is meant to be persisted.
 */
export function useTypedLayer<T extends string>(
  initial: LayerPolygon<T>[],
  options?: TypedLayerOptions<T>,
): UseTypedLayer<T> {
  const [polygons, setPolygons] = useState<LayerPolygon<T>[]>(initial)
  // The polygon being edited: its id (existing, or a freshly minted one for a
  // new area) and its type. null when nothing is being edited.
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeType, setActiveType] = useState<T | null>(null)
  // The chosen drawing mode for the active item (user-toggleable when its type
  // allows more than one).
  const [activeGeometry, setActiveGeometry] = useState<LayerGeometry>('polygon')
  // Corridor width (meters) used when the active item draws as a line.
  const [activeWidth, setActiveWidth] = useState<number>(DEFAULT_WIDTH_M)

  // Group edit: the type whose saved areas are all being adjusted on the map at
  // once (null = not group-editing), the selected vertex across the group, and a
  // simple snapshot history of the whole polygon list for undo/redo.
  const [groupType, setGroupType] = useState<T | null>(null)
  const [groupSelected, setGroupSelected] = useState<{
    id: string
    index: number
  } | null>(null)
  const [groupPast, setGroupPast] = useState<LayerPolygon<T>[][]>([])
  const [groupFuture, setGroupFuture] = useState<LayerPolygon<T>[][]>([])

  // The active polygon's editable geometry (one editor at a time is enough).
  const editor = usePerimeter(null)

  const geometriesOf = (type: T): LayerGeometry[] => {
    const list = options?.geometriesOf?.(type)
    return list && list.length > 0 ? list : POLYGON_ONLY
  }
  const widthFor = (type: T): number =>
    options?.defaultWidthOf?.(type) ?? DEFAULT_WIDTH_M
  const activeGeometries: LayerGeometry[] = activeType
    ? geometriesOf(activeType)
    : POLYGON_ONLY
  const minPoints = activeGeometry === 'line' ? MIN_LINE : MIN_RING

  function beginWith(type: T, vertices: LatLng[]) {
    const mode = geometriesOf(type)[0]
    setActiveType(type)
    setActiveId(globalThis.crypto.randomUUID())
    setActiveGeometry(mode)
    setActiveWidth(widthFor(type))
    const min = mode === 'line' ? MIN_LINE : MIN_RING
    editor.reset(
      vertices.length > 0
        ? { vertices, closed: vertices.length >= min, confirmed: false }
        : null,
    )
  }

  // Start a brand-new, empty area of the given type (draw from scratch).
  function startNew(type: T) {
    beginWith(type, [])
  }

  // Start a new area of `type` seeded from an existing shape (the limit or any
  // polygon) — an independent copy the user can then trim.
  function copyFrom(vertices: LatLng[], type: T) {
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

  // Load an existing item back into the editor. Line items reopen their drawn
  // centerline (not the buffered corridor) plus their saved width.
  function editExisting(id: string) {
    const target = polygons.find((p) => p.id === id)
    if (!target) return
    setActiveType(target.type)
    setActiveId(id)
    if (target.line) {
      setActiveGeometry('line')
      setActiveWidth(target.widthMeters ?? widthFor(target.type))
      editor.reset({ vertices: target.line, closed: false, confirmed: false })
    } else {
      setActiveGeometry('polygon')
      editor.reset({ vertices: target.vertices, closed: true, confirmed: false })
    }
  }

  // Commit the active geometry into the list (upsert by id). The FULL drawn ring
  // is stored — drawing outside the limit is allowed and never discarded; the
  // excess is simply clipped away for display/area (see lib/geometry clipRings).
  // A ring under 3 points is dropped. `limit` is only used to report whether any
  // of the drawing landed outside, so the caller can explain the trim.
  function save(limit?: LatLng[], widthOverride?: number): SaveResult {
    if (activeId === null || activeType === null) return 'noop'
    const drawn = editor.vertices
    const isLine = activeGeometry === 'line'
    if (drawn.length < (isLine ? MIN_LINE : MIN_RING)) {
      cancel()
      return 'discarded'
    }
    // Line items store the centerline + width; `vertices` is the buffered
    // corridor used everywhere else (display, clip, area). The width can be
    // supplied at save time (the "informe a largura" modal) to avoid stale state.
    const width = widthOverride ?? activeWidth
    const vertices = isLine ? bufferLine(drawn, width) : drawn
    if (vertices.length < MIN_RING) {
      cancel()
      return 'discarded'
    }
    if (isLine && width !== activeWidth) setActiveWidth(width)
    const id = activeId
    const type = activeType
    const item: LayerPolygon<T> = isLine
      ? { id, type, vertices, line: drawn, widthMeters: width }
      : { id, type, vertices }
    setPolygons((prev) => {
      if (prev.some((p) => p.id === id))
        return prev.map((p) => (p.id === id ? item : p))
      return [...prev, item]
    })
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
    const hasOutside =
      !!limit && limit.length >= MIN_RING && vertices.some((v) => !pointInPolygon(v, limit))
    return hasOutside ? 'savedWithOutside' : 'saved'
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
  function reset(next: LayerPolygon<T>[]) {
    setPolygons(next)
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
    endGroupEdit()
  }

  // ----- Group edit -----
  // Enter "edit all areas of this type" mode. Any single-item draw is dropped
  // first (the two modes are mutually exclusive).
  function startGroupEdit(type: T) {
    setActiveId(null)
    setActiveType(null)
    editor.reset(null)
    setGroupType(type)
    setGroupSelected(null)
    setGroupPast([])
    setGroupFuture([])
  }
  function endGroupEdit() {
    setGroupType(null)
    setGroupSelected(null)
    setGroupPast([])
    setGroupFuture([])
  }
  // Push the current list onto the undo stack (clearing redo). Edits commit
  // straight into the list, so the snapshot is the only thing to restore.
  function pushGroupHistory() {
    setGroupPast((prev) => [...prev, polygons])
    setGroupFuture([])
  }
  // The editable geometry of a group item: a line's centerline, else its ring.
  function editableVertices(p: LayerPolygon<T>): LatLng[] {
    return p.line ?? p.vertices
  }
  // Apply `fn` to one item's editable vertices, re-buffering the corridor for
  // line items so their displayed area follows the moved centerline.
  function mutateGroup(id: string, fn: (verts: LatLng[]) => LatLng[]) {
    setPolygons((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        if (p.line) {
          const line = fn(p.line)
          const width = p.widthMeters ?? DEFAULT_WIDTH_M
          return { ...p, line, vertices: bufferLine(line, width) }
        }
        return { ...p, vertices: fn(p.vertices) }
      }),
    )
  }
  function selectGroupVertex(id: string, index: number) {
    setGroupSelected({ id, index })
  }
  function clearGroupSelection() {
    setGroupSelected(null)
  }
  function dragGroupStart() {
    pushGroupHistory()
  }
  function dragGroupVertex(id: string, index: number, coords: LatLng) {
    mutateGroup(id, (v) => v.map((x, i) => (i === index ? coords : x)))
  }
  function insertGroupVertex(id: string, index: number, coords: LatLng) {
    pushGroupHistory()
    mutateGroup(id, (v) => {
      const next = [...v]
      next.splice(index, 0, coords)
      return next
    })
    setGroupSelected(null)
  }
  // Remove a vertex; if that would drop the item below its minimum (3 for a
  // ring, 2 for a line) the whole item is removed instead.
  function removeGroupVertex(id: string, index: number) {
    const target = polygons.find((p) => p.id === id)
    if (!target) return
    const min = target.line ? MIN_LINE : MIN_RING
    pushGroupHistory()
    if (editableVertices(target).length <= min) {
      setPolygons((prev) => prev.filter((p) => p.id !== id))
    } else {
      mutateGroup(id, (v) => v.filter((_, i) => i !== index))
    }
    setGroupSelected(null)
  }
  function removeGroupPolygon(id: string) {
    pushGroupHistory()
    setPolygons((prev) => prev.filter((p) => p.id !== id))
    setGroupSelected((s) => (s?.id === id ? null : s))
  }
  function groupUndo() {
    if (groupPast.length === 0) return
    const previous = groupPast.at(-1)!
    setGroupFuture((f) => [polygons, ...f])
    setGroupPast((p) => p.slice(0, -1))
    setPolygons(previous)
    setGroupSelected(null)
  }
  function groupRedo() {
    if (groupFuture.length === 0) return
    const next = groupFuture[0]
    setGroupPast((p) => [...p, polygons])
    setGroupFuture((f) => f.slice(1))
    setPolygons(next)
    setGroupSelected(null)
  }

  return {
    polygons,
    activeId,
    activeType,
    activeGeometry,
    activeGeometries,
    setActiveGeometry,
    activeWidth,
    setActiveWidth,
    editor,
    isEditing: activeId !== null,
    canSave: editor.vertices.length >= minPoints,
    startNew,
    copyFrom,
    seedActive,
    editExisting,
    save,
    cancel,
    remove,
    reset,
    groupType,
    groupSelected,
    canGroupUndo: groupPast.length > 0,
    canGroupRedo: groupFuture.length > 0,
    startGroupEdit,
    endGroupEdit,
    selectGroupVertex,
    clearGroupSelection,
    dragGroupStart,
    dragGroupVertex,
    insertGroupVertex,
    removeGroupVertex,
    removeGroupPolygon,
    groupUndo,
    groupRedo,
  }
}

// Land-cover is the original instance of the generic layer engine.
export function useLandCover(initial: CoverPolygon[]): UseTypedLayer<CoverType> {
  return useTypedLayer<CoverType>(initial)
}

export type UseLandCover = UseTypedLayer<CoverType>
