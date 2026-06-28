# Plano de implementação — Etapa "Reserva Legal"

Data: 2026-06-28
Status: planejado (não implementado)

## Objetivo

Adicionar uma 6ª etapa, **"Reserva Legal"**, ao fluxo da tela "Área do imóvel"
(`limite → sede → cobertura → servidão → app → **reserva**`), seguindo a imagem de
referência: o técnico seleciona uma das 4 camadas de status da RL e desenha/caminha
a área correspondente dentro do limite.

## Decisões (definidas no brainstorming)

| Tema | Decisão |
|---|---|
| Posição no fluxo | **Última etapa**, "6 de 6" (APP passa a ser "5 de 6") |
| Seleção | **Múltiplas áreas, vários tipos** — igual à APP, sem seleção exclusiva |
| Obrigatoriedade | **Opcional** (pode pular), como a APP |
| Processamento | **Desenho direto** (polígono), sem buffer/linha nem cálculo de % |
| Componente de UI | **Reutiliza `TypedLayerControls` genérico** — sem componente novo |

### Os 4 tipos (da imagem)

| `id` | `label` | cor (`color`/`fill`) |
|---|---|---|
| `proposta` | Reserva Legal Proposta | `#2d6a4f` (verde-mata, forest-700) |
| `aprovada-nao-averbada` | Reserva Legal Aprovada e não Averbada | `#40a85f` (verde vivo) |
| `averbada` | Reserva Legal Averbada | `#7a2e1e` (vinho/terra escuro) |
| `compensacao-outro-imovel` | Reserva Legal vinculada à compensação em outro imóvel | `#9ca3af` (cinza claro) |

Todos: `mandatory: false`, geometria polígono apenas (sem `geometries: ['line']`).

> Nota de UI: a `compensacao-outro-imovel` representa RL fora deste imóvel; ainda
> assim mantemos o desenho direto como as demais (o técnico marca onde se aplica,
> ou apenas registra o tipo). Manter simples — sem tratamento especial nesta versão.

## Por que reutilizar `TypedLayerControls` e não `AppRestritoControls`

`AppRestritoControls` existe só por dois motivos que **não** se aplicam à RL:
1. `<optgroup>` no select de adicionar (a APP tem 4 grupos; a RL tem lista plana de 4).
2. Auto-save de tipos de linha com largura fixa (`faixaMeters`); a RL não tem linhas.

O `TypedLayerControls<T>` genérico já cobre exatamente o caso da RL (lista plana via
`AddSelect`, polígono apenas, etapa opcional com "Pular etapa", edição em grupo,
cópia de forma, caminhar pelo perímetro). **Logo, nenhum componente novo.**

## Arquivos e mudanças

### 1. `src/lib/delimitationDraft.ts`
- Adicionar `'reserva'` à union `Step` (ao final): `... | 'app' | 'reserva'`.
- Adicionar union `ReservaType` com os 4 ids acima e `export type ReservaPolygon = LayerPolygon<ReservaType>`.
- No `DelimitationDraft`: novo campo `reservaLegal: ReservaPolygon[]`.
- `loadDraft`: back-compat → `reservaLegal: parsed.reservaLegal ?? []`.
- `createDraft`: inicializar `reservaLegal: []`.
- Nova função `updateDraftReservaLegal(draft, reservaLegal)` espelhando `updateDraftAppRestrito`.

### 2. `src/lib/reservaTypes.ts` (novo)
Espelha a estrutura de `coverTypes.ts`/`servidaoTypes.ts` (lista plana, sem grupos):
- `RESERVA_TYPES: LayerTypeConfig<ReservaType>[]` com os 4 tipos (label, hint, description, color, fill, mandatory:false).
- `reservaTypeConfig(type): LayerTypeConfig<ReservaType>`.
- `RESERVA_KIND: LayerKind<ReservaType>` com:
  - `step: 'reserva'`, `title: 'Reserva Legal'`, `badge: '6 de 6'`
  - `defaultType: 'proposta'`, `mandatoryType: null`, `mandatoryWarning: null`
  - `addLabel: '+ Adicionar Reserva Legal…'`
  - `introText: 'Marque as áreas de Reserva Legal dentro do imóvel e classifique o status de cada uma. Esta etapa é opcional. Selecione uma camada para começar:'`
  - `emptyListText: 'Nenhuma área de Reserva Legal marcada. Use "Adicionar Reserva Legal" para começar.'`
  - `shapefileLayer: 'reserva'`

### 3. `src/components/StepStepper.tsx`
- Acrescentar `{ id: 'reserva', name: 'Reserva Legal' }` ao final de `STEPS`.
  (O badge "X de N" e os gates de navegação derivam de `STEPS.length` automaticamente.)

### 4. `src/pages/PropertyAreaPage.tsx`
Espelhar cada ponto onde a etapa `app` aparece (≈40 locais). Principais:
- Imports: `RESERVA_KIND`, `RESERVA_TYPES`, `reservaTypeConfig`; `ReservaType`/`ReservaPolygon`; `updateDraftReservaLegal`; `fakeReservaLegal` (ver item 7).
- Hook: `reservaCtl = useTypedLayer<ReservaType>(draft?.reservaLegal ?? [], { geometriesOf, defaultWidthOf })`.
- Persistência: `useEffect` comparando `JSON.stringify` e chamando `updateDraftReservaLegal`.
- `WalkTarget` += `'reserva'`; `walkTargetForStep`; handlers de walk (`startReservaWalk`), seed/copy no fim do walk.
- Texto de info da etapa (`RESERVA_INFO_ITEMS` ou reaproveitar `introText`) e mapeamento em `infoItemsForStep`.
- `reservaActive = inBoundary && activeStep === 'reserva'`; incluir em `editorActive`, gates de "primeiro ponto", `endGroupEdit`, `reset`.
- Navegação: avançar de `app` passa a ir para `reserva` (não direto à revisão); `reserva` avança/pula para a revisão; `reserva` "Voltar" → `app`.
- `completedSteps`: adicionar `reservaVisited` (estado iniciado por `activeStep === 'reserva' || reservaLegal.length > 0`).
- Camadas no mapa: render do `TypedLayerControls`/overlay de polígonos com `reservaTypeConfig`, `frozen={!reservaActive || ...}`.
- `toggleAllReserva`, `toggleReservaType`, `editReservaGroup`, `importReservaShapefile`.
- Render do painel: `{reservaActive && !reviewing && !locationHelperOpen && (<TypedLayerControls kind={RESERVA_KIND} ctl={reservaCtl} ... />)}`.
- `LayerDataControl` (shapefile) com `layer="reserva"` na etapa reserva.
- Passar `reservaPolygons` + callbacks ao `ReviewPanel` e à `summaries`.

### 5. `src/components/ReviewPanel.tsx`
- Props: `reservaPolygons: ReservaPolygon[]`.
- `LayerControls`: `onEditReservaType`, `onToggleReservaType`.
- Renderizar o bloco de RL no `ReviewBody` (mesmo padrão de `appPolygons`, usando `reservaTypeConfig`).

### 6. `src/components/TypedLayerControls.tsx`
- Nenhuma mudança esperada (já genérico). Validar apenas que a lista plana de 4 tipos
  e a etapa opcional ("Pular etapa") renderizam corretamente.

### 7. `src/lib/shapefileDemo.ts` + `src/components/LayerDataControl.tsx`
- Adicionar `fakeReservaLegal(limit)` espelhando `fakeAppRestrito` (gera áreas demo dentro do limite com tipos de RL).
- Incluir `'reserva'` no tratamento de layers de import/export do shapefile.

## Ordem de implementação sugerida

1. Modelo de dados: `delimitationDraft.ts` (tipos, campo, update, back-compat).
2. Config: `reservaTypes.ts` (`RESERVA_TYPES` + `RESERVA_KIND`).
3. Stepper: entrada em `STEPS`.
4. Página: fiação completa em `PropertyAreaPage.tsx` (hook, navegação, mapa, callbacks).
5. Revisão: `ReviewPanel.tsx`.
6. Shapefile demo: `shapefileDemo.ts` + `LayerDataControl.tsx`.
7. `npm run build` (faz `tsc -b`) para validar tipos em todo o projeto.

## Verificação

- `npm run build` sem erros de tipo (ex.: `Step` exaustivo, `verbatimModuleSyntax`).
- Fluxo manual: avançar até "Reserva Legal", adicionar áreas dos 4 tipos, editar em
  grupo, ocultar/exibir, pular a etapa vazia, e conferir o bloco de RL na Revisão.
- Persistência: recarregar a página mid-etapa e confirmar que as áreas de RL voltam
  (back-compat de `loadDraft`).

## Fora de escopo (YAGNI)

- Seleção exclusiva / "um único status por imóvel".
- Cálculo de percentual mínimo da RL sobre a área do imóvel.
- Buffer/linha ou qualquer geometria além de polígono.
- Validação cruzada com APP, cobertura ou compensação real em outro imóvel.
