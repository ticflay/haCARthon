# Design — US 07 Desenhar o perímetro no mapa

Date: 2026-06-16
Spec: `.claude/specs/desenhar-perimetro.md`

## Decisions

- **Builds on US 01/02:** reuses the persistent single Leaflet map, the `localStorage` draft
  (`hacarthon-geo:delimitation-draft`), the in-progress bar and the method choice. Replaces the
  `method: 'draw'` placeholder with the real drawing flow.
- **Interaction (tap-to-add):** tapping the map adds the next vertex in order; vertices are draggable
  to move; a short tap selects a vertex (then "Remover ponto"); tapping empty map adds a vertex.
- **Close + confirm:** "Fechar perímetro" enabled at ≥3 points (closes the ring); "Confirmar
  perímetro" locks editing. Locked polygon reopens only via an explicit action.
- **Measurements derived, not stored:** edge length via Haversine (meters), total area via a
  spherical-excess polygon formula — computed in render from `vertices`. No external geo dependency
  (stays offline-first). Area shown from the 3rd vertex; m² under 1 ha, hectares above.
- **Undo/redo:** in-session history stack of vertex modifications (add/move/remove/close). Not
  persisted — the draft stores only the current vertices/closed/confirmed result.
- **Layout:** desktop = fixed left sidebar (point list + live summary + actions), map fills the
  rest; Leaflet zoom controls live inside the map area (right of the panel), no collision. Mobile =
  expandable bottom sheet (collapsed: summary + Undo/Redo/Close; expanded: full point list).
  Selecting a vertex on the map highlights its list item and vice versa.

## Draft model (extends US 01/02)

```ts
perimeter: {
  vertices: LatLng[]   // insertion order; [] while empty
  closed: boolean      // true once the ring is closed (≥3 points)
  confirmed: boolean   // true after "Confirmar perímetro" — locks editing
} | null
```

Older drafts without `perimeter` normalize to `null` on load. Saved automatically on every vertex
change, close and confirm.

## Drawing sub-states (within `method: 'draw'`)

`drawing` → `vertex-selected` → `closed` → `confirmed`.
Undo/redo available in `drawing` / `vertex-selected` / `closed`; never in `confirmed` (locked).

## Suggested file structure (flat, by type)

```
src/
  components/  PerimeterDraw (map layers: polyline/polygon, vertex markers, edge labels)
               DrawSidebar / DrawSheet (point list + summary + actions; desktop/mobile shells)
  lib/         geometry.ts (haversineMeters, polygonAreaHectares, formatArea, formatLength)
               delimitationDraft.ts (+ perimeter field, updateDraftPerimeter)
  hooks/       usePerimeterHistory (in-session undo/redo stack over vertices)
  pages/       PropertyAreaPage (owns state; passes callbacks down)
```

## Acceptance criteria

See spec CA01–CA08. Key checks: tap adds ordered vertices; drag moves; select→remove; undo/redo;
close gated at ≥3; live polygon + per-edge meters + total area; autosave + survive reload; confirm
locks; resume restores state; responsive (left sidebar / bottom sheet, map dominant).

## Out of scope

Self-intersection validation, multiple rings/holes, internal element classification, GPS "walk"
capture, consolidated final review, export / SICAR submission.
