import { useReducer } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { Perimeter } from '../lib/delimitationDraft'

// A single point-in-time of the editable geometry. `confirmed` is tracked
// outside history (it's a deliberate lock, not an undoable edit).
type Snapshot = { vertices: LatLng[]; closed: boolean }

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
  | { type: 'CLOSE' }
  | { type: 'REOPEN' }
  | { type: 'CONFIRM' }
  | { type: 'EDIT' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SELECT'; index: number }
  | { type: 'CLEAR_SELECTION' }

const EMPTY_SNAPSHOT: Snapshot = { vertices: [], closed: false }

function fromPerimeter(perimeter: Perimeter | null): HistoryState {
  return {
    present: perimeter
      ? { vertices: perimeter.vertices, closed: perimeter.closed }
      : EMPTY_SNAPSHOT,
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

    case 'ADD': {
      if (state.confirmed || state.present.closed) return state
      return {
        ...state,
        ...commit(state),
        present: {
          vertices: [...state.present.vertices, action.coords],
          closed: false,
        },
        selectedIndex: null,
      }
    }

    // Insert a vertex between two existing ones (splitting an edge). Unlike ADD
    // this works on a closed ring too; the new vertex is selected so it can be
    // dragged into place right after the tap.
    case 'INSERT': {
      if (state.confirmed) return state
      const vertices = [...state.present.vertices]
      vertices.splice(action.index, 0, action.coords)
      return {
        ...state,
        ...commit(state),
        present: { ...state.present, vertices },
        selectedIndex: action.index,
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
      return { ...state, present: { ...state.present, vertices } }
    }

    case 'REMOVE': {
      if (state.confirmed) return state
      const vertices = state.present.vertices.filter(
        (_, i) => i !== action.index,
      )
      return {
        ...state,
        ...commit(state),
        present: { vertices, closed: vertices.length >= 3 && state.present.closed },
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

    case 'CLOSE':
      if (state.confirmed || state.present.closed || state.present.vertices.length < 3)
        return state
      return {
        ...state,
        ...commit(state),
        present: { ...state.present, closed: true },
        selectedIndex: null,
      }

    case 'REOPEN':
      if (state.confirmed || !state.present.closed) return state
      return {
        ...state,
        ...commit(state),
        present: { ...state.present, closed: false },
        selectedIndex: null,
      }

    case 'CONFIRM':
      if (!state.present.closed) return state
      return { ...state, confirmed: true, selectedIndex: null }

    case 'EDIT':
      return { ...state, confirmed: false }

    case 'UNDO': {
      if (state.confirmed || state.past.length === 0) return state
      const previous = state.past[state.past.length - 1]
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
  const { vertices, closed } = present

  // The value to persist: null while there's nothing drawn yet.
  const perimeter: Perimeter | null =
    vertices.length === 0 ? null : { vertices, closed, confirmed }

  return {
    vertices,
    closed,
    confirmed,
    selectedIndex,
    perimeter,
    canClose: !closed && vertices.length >= 3,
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
    closeRing: () => dispatch({ type: 'CLOSE' }),
    reopenRing: () => dispatch({ type: 'REOPEN' }),
    confirm: () => dispatch({ type: 'CONFIRM' }),
    edit: () => dispatch({ type: 'EDIT' }),
    undo: () => dispatch({ type: 'UNDO' }),
    redo: () => dispatch({ type: 'REDO' }),
    select: (index: number) => dispatch({ type: 'SELECT', index }),
    clearSelection: () => dispatch({ type: 'CLEAR_SELECTION' }),
  }
}

export type UsePerimeter = ReturnType<typeof usePerimeter>
