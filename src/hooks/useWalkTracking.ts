import { useEffect, useReducer } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { WalkStatus, WalkTrack } from '../lib/delimitationDraft'
import { haversineMeters, perimeterMeters } from '../lib/geometry'

// The full route is recorded — every accepted fix becomes a path point. A fix
// is dropped only when it's too coarse (MAX_ACCURACY_M) or essentially on top
// of the previous one (MIN_STEP_M, just trims standing-still GPS jitter). The
// vertex count of the perimeter is decided later, by simplifying this path on
// finish — so it adapts to each boundary's shape instead of a fixed interval.
// Standing-still jitter filter only. Accuracy is NOT used to drop fixes — every
// fix is recorded regardless of precision; poor precision is surfaced as a
// non-blocking warning and the user adjusts the points on the map afterwards.
const MIN_STEP_M = 2

// After this long with no fix at all, surface a "still searching" warning — the
// walk keeps recording and the GPS keeps trying (it never auto-pauses).
const NO_SIGNAL_AFTER_MS = 20000

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  // Match the (working) initial getCurrentPosition config so the watch behaves
  // the same: fresh fixes, and a timeout that surfaces an error we can log
  // instead of hanging silently.
  timeout: 10000,
  maximumAge: 0,
}

type WalkState = {
  status: WalkStatus | 'idle'
  // The full recorded route (every accepted fix). Persisted and simplified into
  // perimeter vertices only when the walk finishes.
  path: LatLng[]
  // The live device position — tracked whenever the walk screen is active, even
  // before recording, so a "you are here" marker shows from the start.
  currentPosition: LatLng | null
  // Accuracy (meters) of the last fix, for the live signal indicator. null until
  // the first reading arrives.
  lastAccuracy: number | null
  // Bumped on every GPS fix received; the watchdog effect watches it to reset
  // its "no fix for a while" timer.
  readingSeq: number
  // True when no fix has arrived for a while — drives a non-blocking "still
  // searching" warning. Recording continues; cleared as soon as a fix arrives.
  noSignal: boolean
}

type WalkAction =
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'NO_SIGNAL' }
  | { type: 'FINISH' }
  | { type: 'READING'; coords: LatLng; accuracy: number }
  | { type: 'RESET'; track: WalkTrack | null }

// A restored track always comes back paused: recording never resumes on its own
// (the user must tap "Continuar").
function fromTrack(track: WalkTrack | null): WalkState {
  return {
    status: track ? 'paused' : 'idle',
    path: track?.points ?? [],
    currentPosition: null,
    lastAccuracy: null,
    readingSeq: 0,
    noSignal: false,
  }
}

// Append one accepted GPS fix to the route, skipping it when it sits within
// MIN_STEP_M of the last point (standing-still jitter).
function recordReading(state: WalkState, coords: LatLng): WalkState {
  const last = state.path.at(-1)
  if (last && haversineMeters(last, coords) < MIN_STEP_M) return state
  return { ...state, path: [...state.path, coords] }
}

function reducer(state: WalkState, action: WalkAction): WalkState {
  switch (action.type) {
    case 'START':
    case 'RESUME':
      return { ...state, status: 'recording', noSignal: false }

    case 'PAUSE':
      if (state.status !== 'recording') return state
      return { ...state, status: 'paused', noSignal: false }

    // No fix for a while — warn but keep recording (the watch keeps searching).
    case 'NO_SIGNAL':
      if (state.status !== 'recording') return state
      return { ...state, noSignal: true }

    case 'FINISH':
      return { ...state, status: 'finished' }

    // A raw GPS fix: always refresh the live position/accuracy (resets the
    // watchdog, clears any no-signal warning). Append to the route only while
    // recording — before "Iniciar" it's just a live "you are here".
    case 'READING': {
      const next = {
        ...state,
        currentPosition: action.coords,
        lastAccuracy: action.accuracy,
        readingSeq: state.readingSeq + 1,
        noSignal: false,
      }
      if (state.status !== 'recording') return next
      return recordReading(next, action.coords)
    }

    case 'RESET':
      return fromTrack(action.track)

    default:
      return state
  }
}

/**
 * Owns the live walking-track recording (US 08). A `watchPosition` runs whenever
 * the walk screen is `active` — so a live "you are here" shows before recording —
 * and throughout recording (including backgrounded). Points are added to the
 * route only while recording; the route is persisted and simplified into
 * perimeter vertices at the call site on finish.
 */
export function useWalkTracking(initial: WalkTrack | null, active: boolean) {
  const [state, dispatch] = useReducer(reducer, initial, fromTrack)
  const { status, path, currentPosition, lastAccuracy, readingSeq, noSignal } =
    state
  const recording = status === 'recording'

  // The browser geolocation watch — runs while the walk screen is active (live
  // position preview) and throughout recording (including backgrounded).
  // Dispatching happens inside the async callbacks, never synchronously here.
  useEffect(() => {
    console.log('[walk] watch effect run · active=', active, '· geo=', 'geolocation' in navigator)
    if (!active || !('geolocation' in navigator)) return
    const id = navigator.geolocation.watchPosition(
      (position) => {
        console.log(
          '[walk] GPS fix · lat/lng=',
          position.coords.latitude,
          position.coords.longitude,
          '· accuracy(m)=',
          position.coords.accuracy,
        )
        dispatch({
          type: 'READING',
          coords: [position.coords.latitude, position.coords.longitude],
          accuracy: position.coords.accuracy,
        })
      },
      // Errors (timeout / unavailable / denied) are not fatal — the watch keeps
      // retrying. The "no signal" warning is driven by the watchdog instead.
      (error) => {
        console.warn('[walk] GPS error · code=', error.code, '· message=', error.message)
      },
      WATCH_OPTIONS,
    )
    console.log('[walk] watchPosition started · id=', id)
    return () => {
      console.log('[walk] clearWatch · id=', id)
      navigator.geolocation.clearWatch(id)
    }
  }, [active])

  // Watchdog: after a sustained gap with no fix, warn (but keep recording and
  // searching). Resets on every fix (readingSeq) and whenever recording starts.
  useEffect(() => {
    if (!recording) return
    const id = setTimeout(() => {
      console.warn('[walk] no GPS fix for', NO_SIGNAL_AFTER_MS, 'ms — still searching')
      dispatch({ type: 'NO_SIGNAL' })
    }, NO_SIGNAL_AFTER_MS)
    return () => clearTimeout(id)
  }, [recording, readingSeq])

  // Trace state transitions so the walk flow can be followed in the console.
  useEffect(() => {
    console.log(
      '[walk] state · status=',
      status,
      '· points=',
      path.length,
      '· lastAccuracy=',
      lastAccuracy,
      '· noSignal=',
      noSignal,
    )
  }, [status, path.length, lastAccuracy, noSignal])

  // The value to persist while a walk is underway; null once there's nothing yet
  // or the walk is finished (the result then lives in the perimeter instead).
  const track: WalkTrack | null =
    status === 'recording' || status === 'paused' ? { points: path, status } : null

  return {
    status,
    path,
    currentPosition,
    track,
    lastAccuracy,
    noSignal,
    distanceMeters: perimeterMeters(path, false),
    // Any real displacement is enough to finish: two distinct points (fixes
    // within MIN_STEP_M are filtered, so 2 points means the user actually
    // moved). The route flows into the editor, where it's refined into a ring.
    canFinish: path.length >= 2,
    start: () => dispatch({ type: 'START' }),
    pause: () => dispatch({ type: 'PAUSE' }),
    resume: () => dispatch({ type: 'RESUME' }),
    finish: () => dispatch({ type: 'FINISH' }),
    reset: (t: WalkTrack | null) => dispatch({ type: 'RESET', track: t }),
  }
}

export type UseWalkTracking = ReturnType<typeof useWalkTracking>
