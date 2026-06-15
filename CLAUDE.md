# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start Vite dev server with HMR
npm run build    # Type-check (tsc -b) then production build (vite build)
npm run lint     # Run ESLint over the project
npm run preview  # Serve the production build locally
```

There is no test runner configured yet. `npm run build` runs `tsc -b` first, so a build failure is often a type error — run it to catch type issues across the project (there is no separate `typecheck` script).

## Stack & key constraints

- **React 19 + Vite 8 + TypeScript ~6.0**, plain SPA (`src/main.tsx` mounts `App` into `#root` from `index.html`). No router — `App` renders a single page directly.
- **React Compiler is enabled** (`vite.config.ts` applies `reactCompilerPreset` via `@rolldown/plugin-babel`). Do **not** add manual `useMemo`/`useCallback`/`React.memo` for performance — the compiler handles memoization automatically. This also slows dev/build; it is intentional.
- **TypeScript runs in bundler mode** (`tsconfig.app.json`): `verbatimModuleSyntax` is on, so use `import type { ... }` for type-only imports or the build fails. `allowImportingTsExtensions` is on — `.tsx`/`.ts` extensions in imports are allowed. `noEmit` is set; Vite does the emitting.
- **Strict unused checks**: `noUnusedLocals` and `noUnusedParameters` are on — unused variables/params break the build.
- **SonarLint runs in the IDE.** Two rules bite often: no nested ternaries (extract a helper/`if`), and no synchronous `setState` in an effect body (derive during render, or only `setState` inside async callbacks).
- TS configs are split via project references: `tsconfig.app.json` (app code, `src/`) and `tsconfig.node.json` (config files).

## Conventions

- **Code identifiers in English; user-facing text in Portuguese** (file names, types, props, statuses → English; labels/messages shown to users → pt-BR).
- **Styling is Tailwind CSS v4**, configured CSS-first in `src/index.css` via `@theme` (no `tailwind.config.js`). Use the project color tokens (`forest-*`, `moss-*`, `earth-*`, `paper-*`, `ink-*`) and font utilities (`font-display`, `font-sans`) — do not hardcode hex values. Custom animations are declared as `--animate-*` in `@theme`.
- Icons are inline SVGs in components. `public/favicon.svg` is the only served static asset.

## Arquitetura — tela "Área do imóvel"

The one screen implemented so far. Spec lives in `.claude/specs/layout-inicial.md`; design notes in `docs/plans/`.

- **`pages/PropertyAreaPage.tsx`** owns all state and orchestrates everything. Children are presentational and receive callbacks.
- **State is a `useReducer` machine** in `pages/propertyAreaReducer.ts`: a single `status` (`initial | locating | located | denied | error | searching | result`) plus `center`/`zoom`/`marker`. Transitions map 1:1 to the spec's UI states — extend by adding actions, not ad-hoc booleans.
- **`hooks/useGeolocation.ts`** wraps the browser Geolocation API and maps outcomes to reducer actions (success / permission denied / error).
- **`components/PropertyMap.tsx`** — Leaflet via `react-leaflet`. Free tiles, no API key: **Esri World Imagery** (satellite, default) + **OpenStreetMap** (street), toggled in-map. `marker` doubles as the programmatic fly-to target (it only changes on `LOCATION_OK`/`RESULT_SELECTED`, so panning won't loop). Call `map.invalidateSize()` after the container resizes (e.g. expand mode).
- **`components/PlaceSearch.tsx`** — manual search via **Nominatim** (OSM geocoder, free, `countrycodes=br`); debounced + `AbortController`; also parses typed `lat, lng`.
- **`components/BottomSheet.tsx`** — responsive panel shell: dismissible bottom sheet on mobile, floating card top-left on desktop; both can be hidden (map gets focus) and reopened via a floating button.
- **Expand mode**: `PropertyAreaPage` hides `AppHeader`/`StepProgress` (map-only), toggled by a map button or **F11** (`Esc` exits).

## Visão geral do projeto

Solução para o **Desafio 2 do haCARthon**: um app de campo (mobile) para coletar e
organizar dados geoespaciais usados na elaboração ou retificação do **CAR**.
Não substitui o SICAR — prepara os dados que serão usados nele.

**Público-alvo:** técnicos, consultores ambientais e responsáveis pela elaboração/retificação do CAR.

### Fluxo principal (priorizar antes de extras)
Criar levantamento → visualizar localização no mapa → delimitar áreas (caminhando com o
celular ou desenhando no mapa) → identificar e classificar elementos → revisar → exportar.

### Requisito central: offline-first
O app deve funcionar sem internet. Mapas/dados são baixados previamente (quando online),
o trabalho de campo é salvo localmente e sincronizado depois, sem perda de progresso.
Salvar automaticamente e sempre manter o usuário informado do estado da sincronização.

### Glossário
- **CAR** — Cadastro Ambiental Rural.
- **SICAR** — sistema oficial onde o CAR é registrado (fora do escopo deste app).
- **Retificação** — correção/atualização de um CAR já existente.
- **Levantamento** — uma coleta de dados de uma propriedade.
- **APP** — Área de Preservação Permanente.
- **Elementos classificáveis** — vegetação nativa, APP, cursos d'água, áreas consolidadas, estradas, cercas.

### MVP
Demonstrar o ciclo completo: criar levantamento → coletar e classificar dados
georreferenciados → funcionar offline → sincronizar → revisar.

### Identidade visual
Direção **cartográfica/ambiental**: verdes de mata (`forest`), terra/ocre (`earth`),
off-white papel (`paper`), tinta verde-escura (`ink`). Títulos em **Bricolage Grotesque**
(`font-display`), corpo em **IBM Plex Sans** (`font-sans`). Mobile-first, alto contraste
para leitura ao sol, toque ≥44px, o mapa é sempre o elemento dominante.
