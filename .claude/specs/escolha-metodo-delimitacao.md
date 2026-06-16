# US 02 — Escolher como marcar o limite da propriedade

## História de usuário
**Como** usuário,
**quero** escolher como desejo marcar o limite da propriedade,
**para** usar a alternativa mais adequada à minha realidade em campo.

## Objetivo
Criar a **Etapa 1 da delimitação** — um passo de **escolha do método** de marcação do perímetro:
**desenhar no mapa** ou **caminhar pelo limite**. Esta história cobre **apenas a escolha e a
navegação**: explicar cada alternativa em linguagem simples, conduzir ao fluxo correspondente e
permitir voltar/trocar antes de confirmar o perímetro. O desenho e a captura por GPS são US futuras.

---

## Decisões técnicas
- **Tela única (sem navegação):** continua na tela da Área do imóvel — o mapa é instância única que
  **nunca remonta**. O passo de escolha é um **overlay em tela cheia sobre o mapa**, não uma rota.
- **Etapas internas da delimitação:** a delimitação é apresentada como etapas próprias (sub-fluxo da
  etapa "Área do imóvel" do CAR). Esta é a **Etapa 1 · Delimitação do imóvel**.
- **Persistência:** o método escolhido é gravado no rascunho (`localStorage`, mesma chave
  `hacarthon-geo:delimitation-draft`), salvo automaticamente.
- **Modelo do rascunho (acréscimo):**
  ```
  {
    ...campos da US 01,
    method: 'draw' | 'walk' | null   // null enquanto não escolhido
  }
  ```
  Rascunhos antigos sem `method` são normalizados para `null` na leitura.
- **Permissão de localização:** "caminhar" depende de GPS. O estado da permissão vem da Permissions
  API (`navigator.permissions.query({ name: 'geolocation' })`), que também atualiza em tempo real.
  Sem suporte à API, trata-se como `prompt` (o clique dispara o pedido nativo).

---

## Fluxo principal

### Estados da delimitação (após "Confirmar localização")
- **`escolha`** — overlay em tela cheia da Etapa 1 (as duas opções).
- **`andamento`** — barra compacta sobre o mapa ("Delimitação em andamento · salvo"), o "lar" da
  delimitação, com ações de marcar/trocar o limite e **Mudar localização**.

### 1. Abrir a escolha
A Etapa 1 abre **automaticamente ao confirmar a localização**. Também é acessível depois, pela barra
de andamento (ação **Marcar limite**, quando ainda não há método; ou **Trocar forma**, quando já há).

### 2. Escolher o método (overlay em tela cheia)
Cabeçalho **"Etapa 1 · Delimitação do imóvel"** e título em linguagem fácil
(**"Como você quer marcar o limite da propriedade?"**). Duas opções grandes (empilhadas no mobile,
lado a lado no desktop). Cada opção tem:
- **ícone + nome**;
- **desenho ilustrativo** (sempre visível) de como funciona;
- **explicação breve** (uma linha);
- **ícone "saber mais" (ⓘ)** que expande os detalhes ali mesmo (não seleciona);
- ação de **selecionar** (toque no cartão / botão "Usar esta forma").

Textos sugeridos:
> **Desenhar no mapa** — "Toque no mapa pra marcar os cantos do terreno."
> Detalhe: "Bom quando dá pra ver bem os limites no satélite. Você toca canto a canto e pode ajustar
> depois. Não precisa estar no local."

> **Caminhar pelo limite** — "Ande pela divisa com o celular; ele registra o caminho."
> Detalhe: "Bom pra mata fechada ou sem imagem boa. Leve o celular pela borda e o GPS marca por onde
> passou. Precisa estar no terreno."

### 3. Gate de permissão (caminhar)
- **`granted`** → opção habilitada; selecionar avança ao fluxo de caminhada.
- **`prompt`/sem suporte** → opção **desabilitada** + ação **"Permitir localização"** (dispara o
  pedido do navegador; conceder habilita na hora, **sem mover o pino**).
- **`denied`** → opção **desabilitada** + aviso simples: "Pra caminhar pelo limite, ative a
  localização nas configurações do navegador e recarregue."

"Desenhar no mapa" está sempre disponível (não usa GPS).

### 4. Conduzir ao fluxo e persistir
Selecionar uma opção grava `method` no rascunho, fecha o overlay e leva ao fluxo correspondente
(**placeholder "em breve"** nesta US). A barra de andamento passa a indicar o método ativo.

### 5. Voltar e trocar
- No overlay, **Voltar** fecha a Etapa 1 e volta à barra de andamento (sem escolher).
- Com um método já escolhido, **Trocar forma** reabre a Etapa 1. A troca é livre (ainda não há
  perímetro, então não há perda de dados).

### 6. Retomar (offline-first)
Ao reabrir o app com rascunho e escolher **Continuar**: se `method` for `null` → abre a Etapa 1; se já
houver `method` → retoma direto no fluxo do método (com "Trocar forma" disponível).

---

## Estados da interface
- **Etapa 1 — escolha**: overlay em tela cheia, cabeçalho de etapa + 2 opções (ícone, desenho,
  explicação, ⓘ saber mais, selecionar) + Voltar.
- **Caminhar desabilitado**: opção apagada + "Permitir localização" (`prompt`) ou aviso de
  configuração (`denied`).
- **Andamento**: barra "Delimitação em andamento · salvo" com Marcar limite / Trocar forma e Mudar
  localização; quando há método, indica o método ativo ("em breve").

---

## Critérios de aceite

**CA01 — Escolher entre as alternativas:** a Etapa 1 oferece "Desenhar no mapa" e "Caminhar pelo
limite" como opções claras.

**CA02 — Explicação simples:** cada opção tem explicação breve em linguagem fácil, com um "saber mais"
(ⓘ) e um desenho ilustrativo.

**CA03 — Voltar e trocar antes de confirmar:** o usuário pode voltar da Etapa 1 sem escolher e, já
tendo escolhido, trocar de forma livremente antes de confirmar o perímetro.

**CA04 — Conduzir ao fluxo:** selecionar uma opção leva ao fluxo correspondente (placeholder nesta US)
e grava o método no rascunho.

**CA05 — Persistência/retomada:** o método sobrevive a recarregar; retomar abre a Etapa 1 (sem método)
ou o fluxo do método (com método).

**CA06 — Caminhar exige permissão:** "Caminhar pelo limite" só fica habilitado com a permissão de
localização concedida; sem ela, a opção fica desabilitada com caminho para conceder/ativar.

---

## Fora do escopo
- Mecânica de desenhar pontos/vértices no mapa;
- captura do perímetro caminhando (tracking por GPS);
- cálculo de área, validação de sobreposição e fechamento do polígono;
- revisão e confirmação final do perímetro;
- múltiplos rascunhos / gestão de versões.
