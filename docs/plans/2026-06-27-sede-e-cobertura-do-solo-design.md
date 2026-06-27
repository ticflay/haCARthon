# Design — Sede do imóvel e Cobertura do solo (etapas após o limite)

Date: 2026-06-27
Builds on: US 07 (desenhar perímetro), US 08 (caminhar), "Definir limites — tela única"

## Contexto

A tela "Área do imóvel" hoje produz **um perímetro** (desenhado ou caminhado), que **é o limite
do imóvel**. Depois de definir esse limite, faltam outras coletas no mesmo fluxo de campo. Este
documento planeja as próximas duas etapas, ambas **na mesma tela e no mesmo mapa persistente**,
trocadas pelo **painel lateral de etapas** (o `StepsNav` dentro de `DrawControls` — no mobile, o
bottom sheet; no desktop, o card lateral).

> **Prioridade número um: mobile-first.** O uso principal é no celular em campo. Tudo é desenhado
> primeiro para o toque (alvos ≥44px, mapa dominante, legível ao sol); o desktop é adaptação.

> **Pilar: usabilidade para o agricultor sozinho.** Cada etapa explica, em linguagem do dia a dia
> (sem jargão "vértice/polígono" — usar "ponto", "área", "contorno"), o que é e o que fazer.

## Etapas no painel lateral

O `StepsNav` deixa de ter uma etapa só e passa a ter três, sempre na mesma tela/mapa:

1. **Limite do imóvel** — o que já existe (perímetro desenhado/caminhado).
2. **Sede do imóvel** — 1 ponto (**obrigatório**).
3. **Cobertura do solo** — polígonos classificados.

Um estado `activeStep: 'limite' | 'sede' | 'cobertura'` no `PropertyAreaPage` controla o que está
editável no mapa. Botões **Voltar / Avançar** no rodapé do painel movem entre etapas; o acordeão
mostra a etapa ativa e as concluídas (✓). O `activeStep` é salvo no rascunho (offline-first), então
um reload volta na etapa certa.

### Gate de avanço

Só dá para **Avançar** quando a etapa atual está válida:

- **Limite** — perímetro confirmado.
- **Sede** — ponto marcado e **dentro do limite** (obrigatório).
- **Cobertura** — área consolidada presente, **nada fora do limite** e **sem sobreposições não
  resolvidas**.

## Modelo de dados (`delimitationDraft.ts`)

Novos campos no `DelimitationDraft`, todos opcionais na leitura (mesmo padrão de `method`/
`perimeter`/`walkTrack`), para rascunhos antigos continuarem carregando:

- `homestead: LatLng | null` — a sede.
- `landCover: CoverPolygon[]` — onde
  `CoverPolygon = { id: string; type: CoverType; vertices: LatLng[] }` e
  `CoverType = 'consolidada' | 'remanescente' | 'pousio'`.
- `activeStep: Step` — etapa atual.

Funções novas, no mesmo padrão store-direct dos autosaves atuais:
`updateDraftHomestead`, `updateDraftLandCover`, `updateDraftActiveStep`.

## Etapa "Sede do imóvel"

**O que é (microcopy):** *"A sede é o ponto principal do imóvel: a casa, o galpão ou a entrada da
propriedade. Toque no mapa para marcar onde fica."*

**Interação no mapa:**
- Tocar no mapa coloca o **pino da sede** (ícone de casa, cor distinta — `earth-*`).
- Pode **arrastar** o pino ou tocar em outro lugar para mover.
- O limite confirmado fica **visível** ao fundo (contorno) para orientação.
- **Dentro do limite (tempo real):** tocar fora **não coloca** o pino e mostra aviso suave
  (*"A sede precisa ficar dentro do limite do imóvel."*); ao arrastar para fora, o pino **gruda na
  borda** mais próxima.

**Painel:** texto explicativo + status (*"Sede marcada"* com coordenadas, ou instrução), botão
**Remover sede**. **Avançar desabilitado** até existir sede válida (obrigatória).

**Arquivos:** novo `HomesteadLayer.tsx` (marker arrastável, ícone de casa). Reuso de
`pointInPolygon` (geometry).

## Etapa "Cobertura do solo"

**O que é (intro):** *"Agora vamos marcar como a terra é usada dentro do imóvel. Desenhe as áreas
de cada tipo. A área consolidada é obrigatória; as outras, só se existirem."*

**Tipos (cor própria via tokens do tema — sem hex solto):**

| Tipo | Cor | Obrigatório | Exemplo (microcopy) |
|---|---|---|---|
| Área consolidada | `earth-*` (ocre) | **Sim** | "Onde já há roça, pasto, casas ou benfeitorias." |
| Remanescente de vegetação nativa | `forest-*` (verde mata) | Não | "Mata nativa em pé." |
| Área de pousio | `moss-*` (verde claro) | Não | "Área de descanso, sem cultivo no momento." |

**Painel:** lista dos três tipos, cada um com nº de polígonos e área somada. Tocar num tipo o torna
o **polígono ativo**; o mapa entra em modo de desenho com a **mesma mecânica do limite** (tocar para
adicionar, arrastar vértices, handles-fantasma no meio das arestas, undo/redo, área ao vivo).

**Vários polígonos por tipo:** botão *"+ Nova área de [tipo]"* (ex.: 3 manchas de remanescente).

**Copiar polígono (qualquer → qualquer):** ao adicionar uma área, além de "desenhar do zero" há
**"Copiar de uma forma existente"** — lista *o limite do imóvel* + cada polígono de cobertura já
desenhado. A cópia é **independente** (editar não afeta o original). Caso clássico: copiar o limite
→ vira "área consolidada" cobrindo tudo, e a pessoa recorta o que não for.

## Validações

1. **Dentro do limite (tempo real, rígido):** vértice tocado fora do limite **não entra** (aviso
   suave); vértice arrastado para fora **gruda na borda** mais próxima. Vale para cobertura e sede.
2. **Sobreposição entre coberturas (aviso, não bloqueia o desenho):** polígonos que se cruzam ganham
   contorno de alerta + mensagem (*"Estas áreas estão se sobrepondo — ajuste para não contar a mesma
   terra duas vezes."*). **Bloqueia concluir a etapa** enquanto não resolvido.
3. **Perímetro reduzido depois:** reduzir o limite é permitido; mas se sede ou cobertura ficarem
   **fora** do novo limite, a etapa de cobertura fica pendente e **Avançar bloqueia**, com a lista do
   que corrigir (*"A área consolidada X está fora do novo limite"*).

**Geometria nova (`geometry.ts`):** `pointInPolygon`, interseção/sobreposição de polígonos, e
"clampar ponto à borda do polígono".

## Camada de usabilidade

- **Introdução por etapa** (cartão curto "o que é / o que fazer" + "Entendi, começar").
- **Dicas dos tipos** (ícone + 1 frase de exemplo; "?" abre explicação completa).
- **Sempre dizer o próximo passo** (reescrever a linha `instruction()` por contexto).
- **Erros gentis e específicos** — dizem o que fazer, não só "erro"; cor agressiva só quando bloqueiam.
- **Confirmações destrutivas** (apagar área/sede) no padrão de modal já existente.
- **Selo "Salvo automaticamente"** sempre visível (reusa o autosave atual).
- **Resumo ao final da cobertura:** *"Consolidada: 12 ha · Remanescente: 3 ha · Pousio: 0 ha · Total
  dentro do limite: 15 de 20 ha"* — conferência sem precisar entender de mapa.

## Plano de implementação (incremental, commitável por fase, direto na `main`)

**Fase 0 — Fundação compartilhada**
- `geometry.ts`: `pointInPolygon`, interseção/sobreposição de polígonos, clamp à borda.
- `delimitationDraft.ts`: campos `homestead`, `landCover`, `activeStep` + updates + leitura
  retrocompatível.
- `PropertyAreaPage`: estado `activeStep` + navegação Voltar/Avançar com gate (sem quebrar o limite).

**Fase 1 — Etapa Sede**
- `HomesteadLayer.tsx` (pino-casa arrastável, dentro do limite em tempo real).
- Modo "sede" no painel + intro + obrigatoriedade no gate.

**Fase 2 — Generalizar a edição de polígono**
- Extrair de `usePerimeter` um hook reutilizável (vértices/undo/redo) e de `PerimeterLayers` um
  renderizador parametrizável por cor/editável. O limite passa a usar o mesmo, sem mudar comportamento.

**Fase 3 — Etapa Cobertura do solo**
- `useLandCover` (lista de polígonos, ativo, por tipo) + camada que desenha todos coloridos.
- Painel: lista de tipos, "+ nova área", copiar de forma existente, área somada, intro/explicações.
- Validação dentro-do-limite em tempo real.

**Fase 4 — Validações de fechamento e resumo**
- Sobreposição (aviso + bloqueio de conclusão), reconferência ao reduzir o limite, resumo final.

**Fase 5 — Polimento mobile**
- Bottom sheet de cada etapa, microcopy, confirmações, selo de salvo, contraste/toque.
</content>
</invoke>
