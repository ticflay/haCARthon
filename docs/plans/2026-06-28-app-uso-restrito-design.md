# APP/Uso Restrito — design da etapa

**Data:** 2026-06-28
**Status:** desenho aprovado (não implementado)
**Escopo:** protótipo — demonstrar que dá para selecionar uma camada, desenhá-la e
vê-la "processada" no mapa. Não precisa estar 100% funcional.

## Objetivo

Adicionar a etapa **APP/Uso Restrito** ao fluxo da tela "Área do imóvel". O usuário
seleciona uma camada (APP de curso d'água, APP especial, APP de relevo ou Uso
restrito), desenha o elemento no mapa e o app gera/exibe a área de APP
correspondente ("desenhar e processar").

## Decisões de produto

- **Posição no fluxo:** 5ª etapa, depois da Servidão.
  `Limite → Sede → Cobertura → Servidão → APP/Uso Restrito → Revisão`.
- **"Processar" = buffer visual automático.** Ao desenhar o elemento, o app gera a
  faixa de APP com a largura da regra (corredor para curso d'água).
- **Abrangência (protótipo):** as **2 primeiras camadas de cada grupo** são
  funcionais; as demais aparecem **normalmente** (sem aparência desabilitada, sem
  selo "em breve"), mas ao serem escolhidas **não disparam ação** (no-op).
- **Etapa opcional**, como a Servidão: visitar já marca como concluída (✓).
- **Botão "Pular etapa"** (vale também para a Servidão): quando a etapa opcional
  está **vazia**, o botão primário é "Pular etapa"; com ≥1 área, vira "Avançar".

## Camadas

### Funcionais (2 por grupo)

| Grupo | Camada | Geometria | Faixa de APP |
|---|---|---|---|
| APPs de curso d'água | Curso d'água natural de até 10 m | linha → corredor | 30 m de cada lado |
| APPs de curso d'água | Curso d'água natural de 10 a 50 m | linha → corredor | 50 m de cada lado |
| APPs especiais | Reservatório artificial (barramento/represamento) | polígono | área desenhada = APP* |
| APPs especiais | Vereda | polígono | área desenhada = APP |
| APPs de relevo | Área de topo de morro | polígono | área desenhada = APP |
| APPs de relevo | Área com altitude superior a 1800 m | polígono | área desenhada = APP |
| Uso restrito | Uso Restrito — declividade de 25 a 45° | polígono | área desenhada = APP |
| Uso restrito | Uso Restrito — regiões pantaneiras | polígono | área desenhada = APP |

\* **Reservatório:** no protótipo, a própria área desenhada vira a APP — sem offset
externo de polígono (geometricamente frágil). O corredor automático fica
demonstrado de forma convincente nos cursos d'água.

### Não-funcionais (aparecem, mas sem ação ao escolher)

- APPs de curso d'água: 50 a 200 m; 200 a 600 m; acima de 600 m; lago ou lagoa
  natural; nascente ou olho d'água perene.
- APPs especiais: reservatório de geração de energia (até 24/08/2021); manguezal;
  restinga; banhado.
- APPs de relevo: borda de chapada; declividade maior que 45°.
- Uso restrito: (sem extras — os 2 itens são funcionais).

## UI / UX

### Seletor de camada — select único agrupado

No lugar de um accordion (ocupa espaço demais no bottom sheet), usar **um único
`<select>` com `<optgroup>`** — mais compacto (1 linha) e alinhado ao padrão
"+ Adicionar…" que cobertura/servidão já usam.

```
APP / USO RESTRITO
Selecione uma camada para desenhar.

+--------------------------------+
| + Adicionar camada…         v |
+--------------------------------+
   (ao abrir)
   --- APPs de curso d'água ---
     Curso d'água até 10 m
     Curso d'água 10 a 50 m
     Curso d'água 50 a 200 m
     ...
   --- APPs especiais ---
     Reservatório artificial
     Vereda
     ...
   --- APPs de relevo ---
     Topo de morro
     ...
   --- Uso restrito ---
     Declividade 25 a 45°
     Regiões pantaneiras

[ áreas já adicionadas, agrupadas por tipo, abaixo ]
```

- Camadas não-funcionais entram como opções **normais** (sem `disabled`/cinza). Se
  escolhidas, o `onChange` apenas reseta o campo ao placeholder (no-op).
- Camada funcional → inicia o desenho direto (`ctl.startNew(type)`), como o
  "+ Adicionar…" atual.
- Durante o desenho, o painel troca para o **modo de edição existente** (pontos /
  linha + "Salvar área" / "Salvar linha").
- Abaixo, a **lista de áreas adicionadas** agrupada por tipo (reusa
  `LayerAreasList`): área em ha, editar, mostrar/ocultar.

## Arquitetura técnica

Reusa **inteiramente** o motor de camadas tipadas já existente
(`useTypedLayer` + `LayerPolygon` + `LandCoverLayers`), igual a Cobertura/Servidão.

### Modelo de dados (`lib/delimitationDraft.ts`)

- `Step` ganha `'app'`: `'limite' | 'sede' | 'cobertura' | 'servidao' | 'app'`.
- Novo tipo união `AppType` (slugs das 8 camadas funcionais + as não-funcionais).
- `DelimitationDraft` ganha `appRestrito: LayerPolygon<AppType>[]`.
- `loadDraft` normaliza com back-compat: `appRestrito: parsed.appRestrito ?? []`.

### Config (`lib/appTypes.ts`, espelha `servidaoTypes.ts`)

- Estende `LayerTypeConfig` com dois campos opcionais:
  - `draftReady?: boolean` — só decide se o clique inicia o desenho (default = as
    funcionais; **não** altera o visual).
  - `faixaMeters?: number` — largura da regra (rótulo + cálculo do corredor).
- Estrutura **agrupada** (4 grupos) para alimentar os `<optgroup>`.
- `APP_KIND: LayerKind<AppType>` com `mandatoryType: null` (opcional),
  `mandatoryWarning: null`, `addLabel: '+ Adicionar camada…'`, etc.
- Cores (hex direto, fora dos tokens — liberdade que a servidão já usa): **azuis**
  para água (curso d'água, reservatório), **verdes/terra** para vereda e relevo.

### Mapa, "processar" e buffer

- **Curso d'água (linha):** ao salvar, `useTypedLayer` já chama
  `bufferLine(centerline, width)` e guarda o **corredor** em `vertices` (+ `line` /
  `widthMeters`). Esse é o "processar": desenha-se o eixo do rio e o corredor de APP
  é gerado automaticamente. `width = faixaMeters × 2` (60 m / 100 m).
  - **Não** expor o controle de largura do servidão aqui — a faixa é fixa pela
    regra; mostrar apenas o rótulo "Faixa de APP: 30 m".
- **Polígonos:** área desenhada = APP, sem transformação.
- Render via `LandCoverLayers` com `ctl={appCtl}` e `typeConfig={appTypeConfig}`.
- Áreas das outras etapas seguem visíveis como contexto read-only.

### Integração (`pages/PropertyAreaPage.tsx`)

- `const appCtl = useTypedLayer<AppType>(draft?.appRestrito ?? [], { geometriesOf, defaultWidthOf })`.
- Autosave da lista no mesmo `useEffect` store-direct dos outros layers.
- `appActive = inBoundary && activeStep === 'app'` → renderiza
  `<AppRestritoControls>` (componente novo) quando ativo.
- Stepper: badges passam a "x de 5"; a Servidão avança para `'app'` (em vez de
  `setReviewing(true)`), e `'app'` avança para a revisão.
- `appVisited` marca ✓ (igual `servidaoVisited`).
- **"Pular etapa":** em `TypedLayerControls`, quando `mandatoryType === null` **e** a
  lista está vazia, o primário mostra "Pular etapa"; com itens, "Avançar". Aplicar
  também à Servidão.
- `ReviewPanel` ganha a seção APP/Uso Restrito (lista por tipo, área, editar/ocultar),
  espelhando a servidão.
- Demo shapefile (`importAppShapefile`) opcional, no mesmo padrão dos outros.

### Componente novo (`components/AppRestritoControls.tsx`)

Painel da etapa, no mesmo molde dos demais (usa `StepPanelShell`, o stepper
compartilhado e os botões Voltar/Avançar-ou-Pular). Diferença em relação a
`TypedLayerControls`: o seletor é o **select agrupado** acima, em vez da lista
plana de tipos. Reaproveita o miolo de edição (pontos/linha + salvar) e a lista de
áreas (`LayerAreasList`) — não reescreve essa lógica.

> Decisão: **componente novo** (e não estender `TypedLayerControls` com grupos),
> para manter o `TypedLayerControls` simples; o select agrupado é específico do APP.

## Fora de escopo (protótipo)

- Cálculo real/legal das larguras por classe de rio além das 2 primeiras faixas.
- Offset de polígono (faixa externa) para reservatórios e demais polígonos.
- Camadas não-funcionais (aparecem, mas sem ação).
- Detecção automática de topo de morro / declividade a partir de relevo (DEM).
