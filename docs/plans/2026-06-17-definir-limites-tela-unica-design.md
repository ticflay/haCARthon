# Design — "Definir limites" como etapa única (unificação método + edição)

Date: 2026-06-17
Builds on: US 01/02 (local + método), US 07 (desenhar), US 08 (caminhar)

## Problema

Hoje a delimitação tem um **fork rígido** em 3 passos: Selecionar local → Escolher método →
Desenhar/Caminhar. O `MethodChoice` é um overlay bloqueante e o usuário fica "preso" num modo
(`drawingActive` vs `walkActive`), com troca de método via modal. Mas a edição manual é o
substrato universal — independente do método, sempre se acaba editando vértices no mapa.
Caminhar não é um caminho paralelo; é só uma forma **opcional de capturar** os pontos iniciais.

## Decisão central

**A edição é a etapa; caminhar é uma ação dentro dela.** "Escolher método" e
"Desenhar/Caminhar" colapsam em **uma etapa: "Definir limites"**. O sub-fluxo interno cai de
3 → 2 passos (*Selecionar local · Definir limites*). Depois da escolha inicial, **nunca mais se
volta para escolher método** — tudo acontece na mesma tela.

## Fluxo

1. **Selecionar local** — inalterado.
2. **Porta de entrada (uma vez)** ao confirmar o local: "Como você quer começar?" com os dois
   cartões (reaproveita sketches/explicações do `MethodChoice`).
   - **Desenhar no mapa** → tela única em modo editor (vazio).
   - **Caminhar pelo limite** → tela única já gravando (permissão de GPS pedida just-in-time).
   - Sai o rótulo "Etapa 1 · método" e o "você pode trocar depois"; tem "‹ Voltar" para o local.
3. **Tela única "Definir limites"** — manual e caminhada coexistem:
   - **Editor manual é sempre o lugar** (tocar p/ adicionar, arrastar, inserir, remover,
     desfazer/refazer, fechar, confirmar).
   - **Origem manual:** botão secundário **"Caminhar pelo limite"** sempre disponível no painel.
   - **Origem caminhada** (`method === 'walk'`): o editor troca esse botão por
     **"Continuar caminhada"** + **"Refazer caminhada"**.
   - **Caminhar é modo temporário** (`walkRecording`): foco em distância/sinal/pausar/finalizar,
     toque-para-adicionar desligado, trilha ao vivo; ao **finalizar volta ao editor**.

## Rede de segurança — "finish acidental"

Como o perímetro pode ter vindo de uma caminhada finalizada cedo demais, quando
`method === 'walk'` o editor oferece dois caminhos em vez de só "Refazer":

- **Continuar caminhada** — retoma a gravação **de onde parou**: semeia o `useWalkTracking` com
  os vértices atuais (`reset(track)` com status `paused`) e segue anexando ao fim. O mapa
  **destaca o último ponto** (de onde retomaria) para ajudar a decidir continuar vs recomeçar.
  Se o perímetro estava confirmado, volta a editável (não-confirmado) ao retomar.
- **Refazer caminhada** — descarta tudo e grava do zero (com confirmação).

Origem manual (`method` ≠ `'walk'`): só **"Caminhar pelo limite"**, que confirma substituição
quando já há pontos. Vazio entra direto.

## Estado (`PropertyAreaPage`)

| Antes | Depois |
|---|---|
| `definingRegion` | `definingRegion` (inalterado) |
| `showMethodChoice` | `showStartChoice` (porta única; sem reabertura por "trocar método") |
| `drawingActive` | — (deixa de existir; o editor **é** a tela `definingBoundary`) |
| `walkActive` | `walkRecording` (sub-estado de `definingBoundary`, liga/desliga pelo botão) |

`draft.method` mantém o tipo (`'draw' | 'walk'`) mas vira **registro lazy da última captura**
(toque manual → `'draw'`; finalizar caminhada → `'walk'`), não mais um portão. Setado pela
primeira ação, não pela escolha.

## Componentes

- **`MethodChoice` → `StartChoice`** — mesma estética dos cartões, copy de "começar", sem label
  de etapa, sem "trocar depois", permissão just-in-time.
- **`DrawControls`** — `StepsNav` cai p/ 2 passos; remove `onGoToMethod` e o retorno "Escolher
  método". Ganha o botão secundário de caminhada; quando `method === 'walk'`, troca por
  "Continuar caminhada" + "Refazer caminhada" (o `onRedoWalk` atual evolui para
  `onStartWalk` / `onContinueWalk` / `onWalkAgain`).
- **`WalkControls`** — `StepsNav` interno também cai p/ 2 passos; remove `onGoToMethod`.
- **`useWalkTracking`** — `reset(track)` semeia `path` a partir de vértices (para "Continuar"),
  sempre com status `paused` (nunca retoma gravando sozinho). Sem mudança de assinatura.
- Inalterados: `usePerimeter`, `geometry.ts` (incl. `simplifyPath`), `WalkTrackLayer`.

## Casos de borda

- **Descartar pontos** → continua no editor vazio (manual + botão Caminhar). **Não** reabre a
  porta; `method` volta a `null`.
- **Retomar rascunho:** `walkTrack` em andamento → gravação pausada; perímetro → editor; nada →
  porta de entrada.
- **Voltar na porta** → ajusta o local (`onBack` atual).
- **Permissão negada na porta** ao escolher Caminhar → aviso inline; Desenhar segue disponível.

## Remoções

- "Método como modo travado" e o modal de troca de método.
- Passo "Escolher método" do `StepsNav` e os `onGoToMethod`.
- O fork `walkActive` vs `drawingActive`.

## Verificação

Sem test runner — validar com `npm run build` (tsc -b) + `npm run lint`.

## Fora de escopo

Validação de auto-interseção, múltiplos anéis/buracos, classificação de elementos, revisão final
consolidada, export / SICAR.
