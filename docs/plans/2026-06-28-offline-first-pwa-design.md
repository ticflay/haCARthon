# Offline-first via PWA — Design

**Data:** 2026-06-28
**Objetivo:** Tornar o app utilizável no campo sem internet (offline-first), o requisito
central da CLAUDE.md. Distribuir como PWA instalável.

## Decisões (brainstorming)

- **Escopo:** App + mapa offline (cenário completo de campo).
- **Tiles offline:** dois mecanismos no mesmo cache — download explícito da área
  (garantia) + cache automático do que for navegado (cobertura extra).
- **Provedor de tiles cacheado:** apenas **um** — o primeiro/padrão (Esri World
  Imagery, satélite). OSM/rua permanece online-only.
- **Faixa de zoom do download:** fixa — nível atual **+ 2 acima**. Não se pergunta
  ao usuário; apenas se informa a contagem/tamanho estimados antes de confirmar.
- **Ferramenta:** `vite-plugin-pwa` (Workbox) — precache do shell e manifest
  gerados no build; lógica de tiles escrita à mão.
- **Dados de campo:** já persistem em `localStorage` (`src/lib/delimitationDraft.ts`).
  Mantidos como estão; só adicionamos indicadores de estado offline/salvo na UI.

## Arquitetura — três camadas independentes

### 1. Shell do app (carregar sem rede)
`vite-plugin-pwa` gera manifest + service worker. Workbox faz precache de todo o
bundle (HTML/JS/CSS/fontes/favicon). Após a primeira visita online, o app abre
offline. `registerType: 'autoUpdate'`.

### 2. Tiles do mapa (a parte pesada) — cache nomeado `map-tiles`
- **Cache do navegado:** rota runtime `CacheFirst` no Workbox casando **só** a URL
  do Esri World Imagery → `map-tiles` + `ExpirationPlugin` (maxEntries, maxAgeSeconds).
  Tudo que o usuário vê online fica offline automaticamente.
- **Download explícito:** função que, dado um bounding box + faixa de zoom fixa,
  calcula as URLs dos tiles e faz `fetch` em cada uma (caindo no mesmo cache do
  Workbox). Barra de progresso, contagem e cancelamento.

### 3. Dados de campo (já existe)
Rascunho em `localStorage` (`delimitationDraft.ts`). Sem mudanças estruturais;
adicionamos indicador "Salvo localmente ✓".

A complexidade fica isolada na camada 2; camadas 1 e 3 são de baixo risco.

## UX

### Botão "Baixar mapa desta área"
No painel do mapa. Origem da área:
- **Área do levantamento:** se há perímetro/marcador, usa o bounding box dele (com margem).
- **Viewport atual:** senão, usa o que está visível.

### Faixa de zoom
Fixa: nível atual até +2 acima. Antes de confirmar, mostra a contagem estimada de
tiles e o tamanho. Teto de segurança (ex.: 2.000 tiles): acima disso, bloqueia e
pede para aproximar a área.

### Progresso
Modal/barra: "Baixando mapa… 340/1200 tiles". Cancelável. Concorrência limitada
(~6 fetches simultâneos).

### Indicador de status offline (header, sempre visível)
- 🟢 Online · mapa pronto
- 🟡 Offline · área baixada (X tiles)
- 🔴 Offline · sem mapa nesta área

Baseado em `navigator.onLine` + eventos `online`/`offline` + checagem de tiles cacheados.
Ao lado, "Salvo localmente ✓" reforçando que nada se perde offline.

## Arquivos

### Configuração
- `package.json` — adicionar `vite-plugin-pwa` (devDependency).
- `vite.config.ts` — registrar o plugin: `registerType: 'autoUpdate'`; manifest
  (nome, ícones, `theme_color` token forest, `display: 'standalone'`,
  `orientation: 'portrait'`); `workbox.runtimeCaching` com **uma** rota `CacheFirst`
  para a URL do Esri → cache `map-tiles` + `ExpirationPlugin`.
- `public/` — ícones PWA (192, 512, maskable) derivados do `favicon.svg`.

### Novos módulos
- `src/lib/tileDownload.ts`
  - `lngLatToTile(lat, lng, z) → {x, y}` (fórmula slippy map).
  - `tilesForBounds(bounds, minZoom, maxZoom) → Array<{x,y,z, url}>`.
  - `downloadTiles(urls, { concurrency: 6, signal, onProgress })` — fetch em massa,
    cai no cache do Workbox, cancelável via `AbortController`.
  - `countCachedTiles(bounds)` — helper de cobertura para o indicador.
- `src/hooks/useOfflineStatus.ts` — expõe `online` (navigator.onLine + listeners) e
  estado de download (idle/baixando/pronto + progresso). Sem `setState` síncrono em
  effect (SonarLint): listeners atualizam via callbacks async.

### Novos componentes (presentacionais)
- `src/components/OfflineStatusChip.tsx` — chip de status no header.
- `src/components/MapDownloadControl.tsx` — botão + modal de progresso; recebe
  bounds e callbacks de `PropertyAreaPage`.

### Ligações
- `src/main.tsx` — registrar o service worker (`virtual:pwa-register`).
- `src/pages/PropertyAreaPage.tsx` — orquestra: calcula bounds (área/viewport),
  dispara download, passa estado aos filhos (padrão do projeto).

## Restrições do projeto a respeitar
- `import type { ... }` para imports só-de-tipo (`verbatimModuleSyntax`).
- Sem `useMemo`/`useCallback`/`React.memo` manuais (React Compiler).
- Sem ternários aninhados; sem `setState` síncrono em corpo de effect (SonarLint).
- Identificadores em inglês; texto de UI em pt-BR.
- Cores via tokens Tailwind (`forest-*`, etc.), sem hex.

## Nota de uso
Tiles Esri/OSM são gratuitos; o download em massa é para uso de campo legítimo, em
volume modesto (um imóvel), coerente com o termo de uso e limitado pelo teto de tiles.

## Fora de escopo (por enquanto)
- Múltiplos levantamentos / migração de `localStorage` para IndexedDB.
- Sincronização com servidor remoto (o "sincronizar depois" da CLAUDE.md).
- Cache offline do provedor OSM/rua.
