# Design — Property Area Screen (Área do Imóvel)

Date: 2026-06-15
Spec: `.claude/specs/layout-inicial.md`

## Decisions

- **Map library:** Leaflet via `react-leaflet`, OpenStreetMap tiles (free; offline is out of scope for this story).
- **Delivery order:** vertical end-to-end first, mobile first.
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite` plugin).
- **State:** single `useReducer` state machine in the page (no extra deps).
- **Language:** code identifiers in English; user-facing text in Portuguese.

## File structure (flat, by type)

```
src/
  components/   # PropertyMap, LocationPanel, PlaceSearch, StepProgress, AppHeader
  hooks/        # useGeolocation
  pages/        # PropertyAreaPage (owns the reducer)
  App.tsx       # renders PropertyAreaPage
```

`PropertyAreaPage` owns the state; children are presentational and receive callbacks
(`onUseLocation`, `onOpenSearch`, `onRetry`, `onResultSelected`).

## State machine

```ts
type Status =
  | 'initial' | 'locating' | 'located'
  | 'denied'  | 'error'    | 'searching' | 'result'

type LatLng = [number, number]

type State = {
  status: Status
  center: LatLng | null
  zoom: number
  marker: LatLng | null
}

type Action =
  | { type: 'USE_LOCATION' }                            // → locating
  | { type: 'LOCATION_OK'; coords: LatLng }             // → located
  | { type: 'PERMISSION_DENIED' }                       // → denied
  | { type: 'LOCATION_ERROR' }                          // → error
  | { type: 'OPEN_SEARCH' }                             // → searching
  | { type: 'RESULT_SELECTED'; coords: LatLng }         // → result
  | { type: 'MAP_MOVED'; center: LatLng; zoom: number } // keeps status
```

The map stays mounted at all times (CA11); only the overlay/panel changes per status.

## Components — render per status

`LocationPanel`:

| status     | renders |
|------------|---------|
| `initial`  | step title, explanation, primary "Usar minha localização" + secondary "Pesquisar outro local" |
| `locating` | spinner + "Identificando sua localização...", primary button disabled (CA04) |
| `located`  | reduced panel: "Localização encontrada. Movimente o mapa..." + search access |
| `denied`   | denied message, search prominent (CA07) |
| `error`    | error message + "Tentar novamente" + search (CA08) |

`PropertyMap`: always mounted; listens to Leaflet `moveend` → `MAP_MOVED` (CA06);
renders `<Marker>` only when `marker !== null`.
`PlaceSearch`: shown only when triggered, not open by default (CA03).
`StepProgress` / `AppHeader`: static CAR context simulation (CA01), no auth.

## useGeolocation

Wraps `navigator.geolocation.getCurrentPosition` with
`{ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }`.
Maps: success → `LOCATION_OK`; `error.code === 1` → `PERMISSION_DENIED`;
other errors / no API → `LOCATION_ERROR`.

## Delivery slices (CA coverage)

1. Tailwind + Leaflet setup; map background; `initial`/`locating`/`located`; real
   geolocation centering the map; map drag works. → CA02, CA04, CA05, CA06, CA11
2. `denied` and `error` states with retry. → CA07, CA08
3. `PlaceSearch` (open as secondary, search, select). → CA03, CA09, CA10
4. `AppHeader` + `StepProgress`; desktop responsive refinement. → CA01, CA12, CA13

## Out of scope

Perimeter drawing, vertex editing, area calculation, offline, persistence, SICAR
submission. "Iniciar delimitação" stays disabled (CA13). No automated tests
(no runner configured) — validation is manual against the CAs.
