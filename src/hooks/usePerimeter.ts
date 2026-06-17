import { useReducer } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { Perimeter } from '../lib/delimitationDraft'

// The smallest ring that reads as an enclosed area; below this it's still an
// open line being drawn. From here on the ring is treated as closed — there is
// no manual "close" step.
const MIN_RING = 3

// A single point-in-time of the editable geometry. The ring is closed purely as
// a function of the vertex count (>= MIN_RING), so it isn't stored. `confirmed`
// is tracked outside history (it's a deliberate lock, not an undoable edit).
type Snapshot = { vertices: LatLng[] }

type HistoryState = {
  present: Snapshot
  past: Snapshot[]
  future: Snapshot[]
  confirmed: boolean
  selectedIndex: number | null
}

type PerimeterAction =
  | { type: 'RESET'; perimeter: Perimeter | null }
  | { type: 'ADD'; coords: LatLng }
  | { type: 'INSERT'; index: number; coords: LatLng }
  | { type: 'DRAG_START' }
  | { type: 'DRAG_MOVE'; index: number; coords: LatLng }
  | { type: 'REMOVE'; index: number }
  | { type: 'CLEAR' }
  | { type: 'CONFIRM' }
  | { type: 'EDIT' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SELECT'; index: number }
  | { type: 'CLEAR_SELECTION' }

const EMPTY_SNAPSHOT: Snapshot = { vertices: [] }

function fromPerimeter(perimeter: Perimeter | null): HistoryState {
  return {
    present: perimeter ? { vertices: perimeter.vertices } : EMPTY_SNAPSHOT,
    past: [],
    future: [],
    confirmed: perimeter?.confirmed ?? false,
    selectedIndex: null,
  }
}

// Records the current snapshot onto the undo stack and clears redo. Used by
// every edit that should be individually undoable (add / remove / close /
// reopen, and the start of a drag).
function commit(state: HistoryState): Pick<HistoryState, 'past' | 'future'> {
  return { past: [...state.past, state.present], future: [] }
}

function reducer(state: HistoryState, action: PerimeterAction): HistoryState {
  switch (action.type) {
    case 'RESET':
      return fromPerimeter(action.perimeter)

    // Append a corner. Works at any point: once the ring reaches MIN_RING it is
    // already (auto-)closed, and a further tap just adds a corner on the closing
    // edge — the ring stays closed.
    case 'ADD': {
      if (state.confirmed) return state
      return {
        ...state,
        ...commit(state),
        present: { vertices: [...state.present.vertices, action.coords] },
        selectedIndex: null,
      }
    }

    // Insert a vertex between two existing ones (splitting an edge) — this is how
    // dragging a midpoint handle promotes it to a real corner. It is not selected
    // automatically; the user selects it later if they want to act on it.
    case 'INSERT': {
      if (state.confirmed) return state
      const vertices = [...state.present.vertices]
      vertices.splice(action.index, 0, action.coords)
      return {
        ...state,
        ...commit(state),
        present: { vertices },
        selectedIndex: null,
      }
    }

    // Snapshot the pre-drag geometry once, so the whole drag is a single undo.
    case 'DRAG_START':
      if (state.confirmed) return state
      return { ...state, ...commit(state) }

    // Live position update during/after a drag — no new history entry.
    case 'DRAG_MOVE': {
      if (state.confirmed) return state
      const vertices = state.present.vertices.map((v, i) =>
        i === action.index ? action.coords : v,
      )
      return { ...state, present: { vertices } }
    }

    case 'REMOVE': {
      if (state.confirmed) return state
      const vertices = state.present.vertices.filter(
        (_, i) => i !== action.index,
      )
      return {
        ...state,
        ...commit(state),
        present: { vertices },
        selectedIndex: null,
      }
    }

    // Discards every vertex. Still undoable (the confirmation modal is the
    // real guard); the previous geometry stays on the undo stack.
    case 'CLEAR':
      if (state.confirmed || state.present.vertices.length === 0) return state
      return {
        ...state,
        ...commit(state),
        present: EMPTY_SNAPSHOT,
        selectedIndex: null,
      }

    case 'CONFIRM':
      if (state.present.vertices.length < MIN_RING) return state
      return { ...state, confirmed: true, selectedIndex: null }

    case 'EDIT':
      return { ...state, confirmed: false }

    case 'UNDO': {
      if (state.confirmed || state.past.length === 0) return state
      const previous = state.past.at(-1)!
      return {
        ...state,
        present: previous,
        past: state.past.slice(0, -1),
        future: [state.present, ...state.future],
        selectedIndex: null,
      }
    }

    case 'REDO': {
      if (state.confirmed || state.future.length === 0) return state
      const next = state.future[0]
      return {
        ...state,
        present: next,
        past: [...state.past, state.present],
        future: state.future.slice(1),
        selectedIndex: null,
      }
    }

    case 'SELECT':
      if (state.confirmed) return state
      return { ...state, selectedIndex: action.index }

    case 'CLEAR_SELECTION':
      return state.selectedIndex === null ? state : { ...state, selectedIndex: null }

    default:
      return state
  }
}

/**
 * Owns the editable perimeter geometry with an in-session undo/redo history.
 * The history is intentionally not persisted — the draft stores only the
 * current result (vertices / closed / confirmed).
 */
export function usePerimeter(initial: Perimeter | null) {
  const [state, dispatch] = useReducer(reducer, initial, fromPerimeter)

  const { present, confirmed, selectedIndex } = state
  const { vertices } = present
  // The ring is closed as soon as it encloses an area — no manual close step.
  const closed = vertices.length >= MIN_RING

  // The value to persist: null while there's nothing drawn yet.
  const perimeter: Perimeter | null =
    vertices.length === 0 ? null : { vertices, closed, confirmed }

  return {
    vertices,
    closed,
    confirmed,
    selectedIndex,
    perimeter,
    canConfirm: !confirmed && closed,
    canUndo: !confirmed && state.past.length > 0,
    canRedo: !confirmed && state.future.length > 0,
    editable: !confirmed,
    reset: (p: Perimeter | null) => dispatch({ type: 'RESET', perimeter: p }),
    addVertex: (coords: LatLng) => dispatch({ type: 'ADD', coords }),
    insertVertex: (index: number, coords: LatLng) =>
      dispatch({ type: 'INSERT', index, coords }),
    startDrag: () => dispatch({ type: 'DRAG_START' }),
    dragVertex: (index: number, coords: LatLng) =>
      dispatch({ type: 'DRAG_MOVE', index, coords }),
    removeVertex: (index: number) => dispatch({ type: 'REMOVE', index }),
    clear: () => dispatch({ type: 'CLEAR' }),
    confirm: () => dispatch({ type: 'CONFIRM' }),
    edit: () => dispatch({ type: 'EDIT' }),
    undo: () => dispatch({ type: 'UNDO' }),
    redo: () => dispatch({ type: 'REDO' }),
    select: (index: number) => dispatch({ type: 'SELECT', index }),
    clearSelection: () => dispatch({ type: 'CLEAR_SELECTION' }),
  }
}

export type UsePerimeter = ReturnType<typeof usePerimeter>
