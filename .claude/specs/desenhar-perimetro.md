# US 07 — Delimitar o imóvel desenhando no mapa

## História de usuário
**Como** usuário,
**quero** desenhar manualmente o limite da propriedade no mapa,
**para** criar o perímetro do imóvel sem precisar caminhar por toda a área.

## Objetivo
Implementar o fluxo real do método **Desenhar no mapa** (`method: 'draw'`), que hoje é apenas um
placeholder ("em breve") após a Etapa 1 (US 02). O usuário marca os cantos do terreno tocando no
mapa, ajusta/remove/desfaz pontos, fecha o anel e **confirma** o perímetro. Tudo é salvo
automaticamente como rascunho (offline-first) e só se torna definitivo ao confirmar.

Esta história **herda** da US 01/02: card de localização, rascunho em `localStorage`
(`hacarthon-geo:delimitation-draft`), barra de andamento e a escolha de método. Substitui o
placeholder do método `draw` pelo desenho funcional do perímetro.

---

## Decisões técnicas
- **Tela única (sem navegação):** continua na tela da Área do imóvel; o mapa é instância única que
  **nunca remonta**. O desenho acontece sobre o mapa persistente.
- **Persistência:** os vértices são gravados no rascunho a cada modificação (mesma chave de
  `localStorage`), salvo automaticamente. Coerente com o requisito offline-first.
- **Modelo do rascunho (acréscimo à US 01/02):**
  ```
  {
    ...campos da US 01/02,            // id, status, createdAt, updatedAt, location, method
    perimeter: {
      vertices: [ [lat,lng], ... ],   // ordem de inserção; [] enquanto vazio
      closed: boolean,                // true quando o anel foi fechado (≥3 pontos)
      confirmed: boolean              // true após "Confirmar perímetro" (trava a edição)
    } | null
  }
  ```
  Rascunhos antigos sem `perimeter` são normalizados para `null` na leitura.
- **Medidas são derivadas, não persistidas:** área e comprimentos de aresta são calculados em render
  a partir dos `vertices`, evitando dado desatualizado.
  - **Comprimento de aresta:** distância de Haversine entre vértices consecutivos (metros).
  - **Área:** fórmula de área esférica (geodésica) sobre o anel; sem dependência externa
    (continua offline-first).
- **Histórico (desfazer/refazer):** pilha de modificações mantida em **estado de sessão**
  (não vai para o `localStorage`). O rascunho guarda apenas o resultado atual dos vértices.

---

## Fluxo principal

### Estados do desenho (sub-fluxo de `method: 'draw'`)
- **`drawing`** — modo ativo. Tocar no mapa adiciona vértice; vértices são arrastáveis; um toque
  curto num vértice o seleciona.
- **`vertex-selected`** — um vértice selecionado; surge **Remover ponto** e o vértice fica destacado
  (no mapa e na lista).
- **`closed`** — anel fechado (≥3 pontos): polígono preenchido, ainda editável; ações **Confirmar
  perímetro** e reabrir para editar.
- **`confirmed`** — perímetro confirmado: polígono **travado** (sem edição). Volta à barra de
  andamento indicando "Limite desenhado · salvo". Editar de novo exige ação explícita.

### 1. Entrar no desenho
Escolher (Etapa 1) ou retomar o método `draw` entra em `drawing`, substituindo o placeholder.

### 2. Adicionar pontos
Tocar no mapa adiciona vértices em ordem, formando o limite. Cada aresta exibe seu comprimento em
metros; o segmento entre o último vértice e o ponto em aberto também é medido. A área total aparece a
partir do 3º ponto (anel implícito fecha do último ao primeiro).

### 3. Ajustar / remover / desfazer / refazer
- **Ajustar:** arrastar um vértice o reposiciona; medidas recalculam ao vivo.
- **Remover:** toque curto seleciona o vértice → **Remover ponto** (tocar fora / "Limpar seleção"
  desfaz a seleção).
- **Desfazer / Refazer:** percorrem o histórico de modificações da sessão (adicionar, mover, remover,
  fechar). Desabilitados quando não há o que desfazer/refazer.

### 4. Fechar o perímetro
**Fechar perímetro** fica habilitado apenas com **≥3 pontos**; fecha o anel (`closed: true`),
preenchendo o polígono. Ainda é possível editar (move/remove/desfaz) após fechar.

### 5. Confirmar
**Confirmar perímetro** (disponível em `closed`) trava o desenho (`confirmed: true`) e volta à barra
de andamento ("Limite desenhado · salvo"). Reabrir para edição exige ação explícita.

### 6. Persistência / retomada
Cada modificação de vértice, fechamento e confirmação é salva automaticamente. Ao retomar um rascunho
com `perimeter`, os vértices e o estado (aberto / fechado / confirmado) são restaurados.

---

## Layout

### Desktop — painel lateral fixo à esquerda
Painel de altura cheia à esquerda; o mapa ocupa o restante (~70%). Os controles de zoom do Leaflet
ficam dentro da área do mapa (à direita do painel) — sem colisão. Conteúdo, de cima para baixo:
- **Resumo ao vivo:** nº de pontos · perímetro total · área (a partir de ≥3 pontos);
- **Lista ordenada de pontos:** cada item com a coordenada e o comprimento da aresta até o próximo;
  item selecionado mostra **Remover ponto**;
- **Ações de desenho:** Desfazer / Refazer, Fechar perímetro (≥3 pontos), Confirmar perímetro (quando
  fechado).

Selecionar um vértice no mapa destaca o item correspondente na lista, e vice-versa.

### Mobile — bottom sheet expansível
- **Recolhido:** resumo (pontos · perímetro · área) + Desfazer / Refazer / Fechar perímetro.
- **Expandido:** lista completa de pontos (mesma da desktop), por arrastar/tocar para cima.
- O mapa permanece o elemento dominante.

---

## Estados da interface
- **Desenhando (`drawing`):** painel/sheet com resumo + lista + ações; mapa aceita toque para
  adicionar e arraste de vértices.
- **Ponto selecionado (`vertex-selected`):** vértice e item da lista destacados; ação **Remover
  ponto** visível.
- **Fechado (`closed`):** polígono preenchido; **Confirmar perímetro** disponível; edição ainda ativa.
- **Confirmado (`confirmed`):** polígono travado; barra de andamento "Limite desenhado · salvo";
  desfazer/refazer e edição indisponíveis até reabrir.

---

## Critérios de aceite

**CA01 — Adicionar pontos:** tocar no mapa adiciona vértices em ordem, formando o limite do imóvel.

**CA02 — Ajustar, remover, desfazer e refazer:** antes de confirmar, o usuário pode arrastar um
vértice (ajustar), selecioná-lo e removê-lo, e desfazer/refazer a última modificação.

**CA03 — Fechar com pontos suficientes:** "Fechar perímetro" só fica habilitado com ≥3 pontos.

**CA04 — Visualizar a área delimitada:** o sistema mostra o polígono preenchido, o comprimento de
cada aresta em metros e a área total (em m² até < 1 ha, em hectares acima), atualizados ao vivo.

**CA05 — Salvo como rascunho:** o desenho é salvo automaticamente, sobrevive a recarregar a página e
só se torna definitivo ao **Confirmar perímetro**.

**CA06 — Travar após confirmar:** após confirmar, o perímetro fica travado (sem edição) até uma ação
explícita de reabrir.

**CA07 — Retomar:** retomar um rascunho com perímetro restaura os vértices e o estado
(aberto / fechado / confirmado).

**CA08 — Responsividade:** desktop usa painel lateral à esquerda com a lista de pontos; mobile usa
bottom sheet expansível; em ambos o mapa permanece dominante.

---

## Fora do escopo
- Validação de auto-interseção / polígono inválido (apenas a regra de ≥3 pontos);
- múltiplos anéis, buracos ou exclusões (ilhas);
- classificação de elementos internos (vegetação nativa, APP, cursos d'água, etc.);
- captura por GPS (método "caminhar");
- revisão final consolidada e edição pós-confirmação detalhada;
- exportação e envio ao SICAR.
