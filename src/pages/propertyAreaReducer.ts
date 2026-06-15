export type Status =
  | 'initial' // action panel visible, map in background
  | 'locating' // requesting permission / getting position
  | 'located' // position obtained, map centered
  | 'denied' // user denied permission
  | 'error' // location could not be obtained
  | 'searching' // manual search field open
  | 'result' // map centered on a searched result

export type LatLng = [number, number]

export type State = {
  status: Status
  center: LatLng | null
  zoom: number
  marker: LatLng | null
}

export type Action =
  | { type: 'USE_LOCATION' }
  | { type: 'LOCATION_OK'; coords: LatLng }
  | { type: 'PERMISSION_DENIED' }
  | { type: 'LOCATION_ERROR' }
  | { type: 'OPEN_SEARCH' }
  | { type: 'CANCEL_SEARCH' }
  | { type: 'RESULT_SELECTED'; coords: LatLng }
  | { type: 'MAP_MOVED'; center: LatLng; zoom: number }

// Centered on Brazil until we know where the user is.
export const BRAZIL_CENTER: LatLng = [-14.235, -51.925]
export const INITIAL_ZOOM = 4

export const initialState: State = {
  status: 'initial',
  center: BRAZIL_CENTER,
  zoom: INITIAL_ZOOM,
  marker: null,
}

const LOCATED_ZOOM = 16

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'USE_LOCATION':
      return { ...state, status: 'locating' }

    case 'LOCATION_OK':
      return {
        ...state,
        status: 'located',
        center: action.coords,
        zoom: LOCATED_ZOOM,
        marker: action.coords,
      }

    case 'PERMISSION_DENIED':
      return { ...state, status: 'denied' }

    case 'LOCATION_ERROR':
      return { ...state, status: 'error' }

    case 'OPEN_SEARCH':
      return { ...state, status: 'searching' }

    case 'CANCEL_SEARCH':
      // Go back to the map if we already have a position, otherwise to start.
      return { ...state, status: state.marker ? 'located' : 'initial' }

    case 'RESULT_SELECTED':
      return {
        ...state,
        status: 'result',
        center: action.coords,
        zoom: LOCATED_ZOOM,
        marker: action.coords,
      }

    case 'MAP_MOVED':
      // The user is panning/zooming: keep the current status, just track the view.
      return { ...state, center: action.center, zoom: action.zoom }

    default:
      return state
  }
}
