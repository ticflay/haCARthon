# Chrome compacto estilo CAR

Data: 2026-06-28
Status: planejado (não implementado)

## Objetivo

Reduzir o "chrome" externo (header + barra de progresso) da tela de campo para que
o **mapa** seja o elemento dominante, mantendo a coerência visual com o CAR oficial
(gov.br) — porém **sem** copiar o azul gov.br e **sem** empilhar as 5 faixas que a
tela oficial tem.

Decisão de direção (definida no brainstorming):

- **Estrutura do CAR + paleta de vocês.** O "ar de CAR" vem da *estrutura*
  (wordmark "Cadastro Ambiental Rural", contexto da etapa, trilho de etapas
  numerado), não da cor. A paleta `forest`/`moss`/`earth` já é o verde/ocre
  institucional — usamos isso como aceno ao "oficial", sem o azul gov.br.
- **Menos faixas, não mais.** O ganho de UX pedido é justamente um header mais
  compacto para o mapa receber o foco.
- O usuário **mantém visão da etapa atual** (exigência explícita), mas via um
  trilho fino, não a banda grande de hoje.

## Estado atual

Duas faixas empilhadas acima do mapa (≈126px):

- [`src/components/AppHeader.tsx`](../../src/components/AppHeader.tsx) (~56px):
  fundo `forest-900`, `ContourLines` decorativo, botão "voltar" (hoje desabilitado/
  placeholder), eyebrow "Cadastro Ambiental Rural" + título "Área do imóvel"
  empilhados, e `statusSlot` (chip offline) à direita.
- [`src/components/StepProgress.tsx`](../../src/components/StepProgress.tsx) (~70px):
  os 7 macro-passos do SICAR (Identificação → Imóvel → Documentação → Representante
  → **Geo** → Alertas e pendências → Resumo), círculos de 28px + rótulos +
  conectores. `ACTIVE_INDEX = 4` ("Geo"). Visual-only.

Ambos são renderizados em
[`src/pages/PropertyAreaPage.tsx`](../../src/pages/PropertyAreaPage.tsx) atrás de
`!expanded` (linhas ~1353–1370). O `StepProgress` já está envolto em
`inBoundary ? 'hidden md:block' : ''` (some no mobile dentro do fluxo).

As sub-etapas reais de campo (Limite → Sede → Cobertura → Servidão → APP → Reserva)
vivem no [`src/components/StepStepper.tsx`](../../src/components/StepStepper.tsx)
lateral — **fora do escopo deste plano** (não tocar).

## Resultado pretendido

Chrome de ≈126px → ≈74px. Duas faixas finas que **recolhem juntas** no modo mapa
expandido (F11):

```
┌──────────────────────────────────────────────────────────┐
│ ▣ Cadastro Ambiental Rural · Geo        ●online        ⛶  │  header ~52px forest-900
├──────────────────────────────────────────────────────────┤
│ ●──●──●──○──◉──○──○                                        │  trilho ~30px paper-50
│ Ident. Imóvel Doc. Repr. Geo Alertas Resumo                │  (todos os rótulos)
└──────────────────────────────────────────────────────────┘
              [ MAPA — todo o resto ]
```

## Mudanças

### 1. `AppHeader.tsx` — header de uma linha (~52px)

- Manter fundo `forest-900` e texto `paper-50`.
- **Remover** o `ContourLines` decorativo (engorda a altura sem função aqui).
- **Remover** o botão "voltar" como placeholder fixo: renderizar o botão **apenas
  quando `onBack` for fornecido** (hoje ele aparece desabilitado ocupando espaço).
- Colapsar o eyebrow + título empilhados em **uma linha**:
  - `▣` mini-mark (SVG inline simples) + wordmark "Cadastro Ambiental Rural" em
    `font-display`.
  - Separador `·` + contexto da etapa (`title`, ex.: "Geo" / "Área do imóvel") em
    peso menor / `earth-300`.
- Manter o `statusSlot` (chip offline) à direita.
- Adicionar à direita um slot opcional para o **botão expandir** (`⛶`) — hoje esse
  botão fica sobre o mapa; avaliar mover para o header para consolidar controles.
  (Se mover for arriscado, manter sobre o mapa e só deixar o slot preparado.)
- Reduzir padding vertical (`py-3` → `py-2` ou equivalente) para chegar a ~52px.

Props sugeridas (revisar nomes em inglês, conforme convenção):

```ts
type AppHeaderProps = {
  title: string            // contexto da etapa, ex.: "Área do imóvel"
  eyebrow?: string         // default "Cadastro Ambiental Rural"
  onBack?: () => void      // botão só renderiza se presente
  statusSlot?: ReactNode   // chip offline
  actionsSlot?: ReactNode  // opcional: botão expandir, etc.
}
```

### 2. `StepProgress.tsx` — trilho fino navegável (~30px)

Mantém a leitura de hoje (as 7 etapas visíveis no desktop), só **mais compacto e
baixo**. A arquitetura de navegação já fica **pronta** (props `activeStep` /
`onSelectStep`, lista de etapas no mobile), mas **clicar numa etapa que não é "Geo"
não navega de verdade agora** — elas estão fora do escopo do app e não há tela pra
mostrar. Só "Geo" é a etapa ativa/atual. Quando houver conteúdo no futuro, basta
habilitar as demais e ligar o handler.

- Linha própria, fundo `paper-50`, borda inferior sutil (`border-paper-100`).
- Pontinhos pequenos (substituem os círculos de 28px com número):
  - `●` concluída → `forest-600`
  - `◉` atual → `forest-700` com anel (`ring`)
  - `○` futura → `paper-100`
- **Preparado, mas sem navegação real agora.** Deixa de ser `ACTIVE_INDEX` fixo:
  recebe `activeStep` e `onSelectStep` por props (ver §3) — a API já fica pronta.
  Porém **só "Geo" é acionável**; as demais etapas ficam em estado desabilitado/
  inerte (clicar não dispara `onSelectStep`). Isso evita levar a telas vazias.
  Quando ganharem conteúdo, basta habilitá-las.
- **Desktop (`sm:`): todos os 7 rótulos visíveis** (como hoje), porém menores
  (`text-[10px]`/`text-[11px]`) numa única linha abaixo dos pontos, etapa ativa em
  `font-semibold text-forest-900` e as demais em `text-ink-600` (com uma leve
  redução de opacidade nas não-Geo para sinalizar que ainda não abrem). Cabem na
  largura cheia.
- **Mobile (padrão escolhido — "chip abre lista"):** os 7 rótulos não cabem lado a
  lado, então:
  - trilho mostra os pontinhos na largura cheia;
  - + um **chip da etapa ativa** tocável ("Geo ▾", alvo ≥44px);
  - tocar no chip abre uma **lista/folha** com as 7 etapas (cada item ≥44px,
    com ✓/atual/número). A lista demonstra **como seria** a troca, mas só "Geo"
    está habilitado; as demais aparecem esmaecidas/inertes (não chamam
    `onSelectStep`).
  - Implementar como um pequeno dropdown/popover (ou reaproveitar o padrão de
    folha do projeto). Fechar ao escolher, ao tocar fora e no `Esc`.
- Reduzir a altura da banda atual (~70px → ~30px): pontos menores, conectores mais
  finos, rótulos numa linha só (sem o bloco alto de hoje).

### 3. `PropertyAreaPage.tsx` — montagem e estado da macro-etapa

- Header e trilho já estão atrás de `!expanded` (linhas ~1353–1370) → o
  "recolher no mapa expandido" **já funciona**; só garantir que o trilho continue
  dentro do mesmo `!expanded`.
- Passar o contexto da etapa atual ao `AppHeader` via `title` (já passa
  "Área do imóvel").
- Se o botão expandir migrar para o `AppHeader`, ligar `toggleExpanded` via
  `actionsSlot` e remover/ajustar o botão atual sobre o mapa.
- **Macro-etapa fixa em "Geo" (por ora):** passar `activeStep="geo"` ao
  `StepProgress`. O `onSelectStep` pode ser um handler real já ligado (ex.:
  `setMacroStep`) ou um no-op — mas como só "Geo" é acionável no componente, na
  prática nada navega agora. Definir o tipo `MacroStep` ('identificacao' |
  'imovel' | 'documentacao' | 'representante' | 'geo' | 'alertas' | 'resumo'),
  identificadores em inglês/slug, deixando a API pronta para o futuro.
- **Sem tela de placeholder agora:** como não há navegação real, não é preciso
  renderizar conteúdo alternativo nem mexer no `PropertyMap` — o mapa segue sempre
  montado e visível na etapa "Geo".

## Fora de escopo

- Mapa e toda a parte funcional (Leaflet, draw, walk, camadas).
- `StepStepper.tsx` lateral (sub-etapas reais de campo).
- Reducer (`propertyAreaReducer.ts`), offline-first, autosave.
- Não copiar o azul gov.br nem a faixa "CADASTRO PRÉ-PREENCHIDO".

## Verificação

- `npm run build` (roda `tsc -b` — pega erros de tipo, ex.: `import type`,
  `noUnusedLocals`).
- `npm run lint`.
- Conferir no dev (`npm run dev`):
  - altura do chrome visivelmente menor (mapa maior);
  - F11 recolhe header **e** trilho;
  - etapa ativa ("Geo") legível em mobile e desktop;
  - chip offline e botão expandir continuam funcionais;
  - **navegação preparada, mas inerte:** no mobile o chip "Geo ▾" abre a lista
    (itens ≥44px) mostrando como seria a troca; só "Geo" está habilitado, as demais
    aparecem esmaecidas e **não navegam** ao toque/clique (nem no desktop). Nenhuma
    tela vazia é alcançável.

## Restrições do projeto a respeitar

- Identificadores em inglês; texto ao usuário em pt-BR.
- Tailwind v4 com tokens (`forest-*`, `earth-*`, `paper-*`, `ink-*`, `moss-*`) —
  sem hex hardcoded.
- React Compiler ligado: **não** adicionar `useMemo`/`useCallback`/`memo` manuais.
- `import type { ... }` para imports de tipo (verbatimModuleSyntax).
- Sem ternário aninhado; sem `setState` síncrono em corpo de efeito (SonarLint).
