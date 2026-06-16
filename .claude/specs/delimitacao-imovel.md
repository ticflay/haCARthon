# US 01 — Iniciar um rascunho de delimitação do imóvel

## História de usuário
**Como** produtor rural ou técnico,
**quero** iniciar um rascunho de delimitação do imóvel,
**para** começar a mapear a propriedade dentro do fluxo do CAR sem precisar preencher tudo de uma vez.

## Objetivo
Criar a etapa **Delimitação do imóvel**, acessada a partir da ação "Iniciar delimitação" da etapa
anterior (Área do imóvel). Esta história cobre **apenas iniciar/criar o rascunho** — o desenho do
perímetro é uma história futura. A etapa deve explicar seu objetivo, criar um rascunho persistido
"em andamento", deixar claro que pode ser salvo e retomado, e permitir sair sem perder nada.

---

## Decisões técnicas
- **Tela única (sem navegação):** tudo acontece na própria tela do mapa (Área do imóvel). Não há
  troca de página nem rota — o mapa é uma instância única que **nunca remonta** (sem "piscada"). Iniciar
  a delimitação não leva para outra tela; o usuário continua livre para mexer no mapa.
- **Persistência:** `localStorage`, chave única `hacarthon-geo:delimitation-draft` (um rascunho atual).
- **Modelo do rascunho:**
  ```
  {
    id: string,
    status: 'in-progress',
    createdAt: ISO8601,
    updatedAt: ISO8601,
    location: { center: [lat,lng], zoom: number, marker: [lat,lng] | null } | null
  }
  ```
  A `location` é a região definida no mapa (GPS, busca ou ajuste manual).
- **Retomar na carga:** ao abrir o app, se já existe um rascunho, o mapa é restaurado na região dele e o
  sistema oferece retomá-lo pelo mesmo modal (Fluxo 3).

---

## Fluxo principal

### 1. Card único de localização (sem rascunho)
Tudo acontece num **único card**, inferior-centralizado no mobile **e** no desktop. O pino fica
**sempre no mapa**: começa no centro do Brasil e, ao abrir a tela sem rascunho, o app solicita a
localização do dispositivo automaticamente e voa até ela (se concedida). No mesmo card o usuário
ajusta o ponto de partida e confirma:
- **arrastando o pino** ou **tocando no mapa** para reposicioná-lo;
- **Usar localização** (GPS) e **Pesquisar** (endereço/município/coordenadas), embutidos no card;
- **Confirmar localização** (ação principal, sempre ativa).

Mover o pino ou navegar no mapa **não recentraliza** a view (sem "pulo"); só GPS e busca voam para um
novo ponto.

Texto sugerido:
> **Delimitação do imóvel**
> Confirme onde fica o imóvel: arraste o pino, toque no mapa, pesquise um local ou use sua localização atual.

### 2. Confirmar a localização
A delimitação **só passa a "em andamento" depois** que o usuário aciona **Confirmar localização** (ou
continua um rascunho). A busca é um submodo do próprio card (abre o campo de pesquisa no lugar e volta
ao card ao selecionar/cancelar).

### 3. Criação do rascunho (um único passo)
Ao acionar **Confirmar localização**, o sistema, na mesma tela (sem navegação):
- cria um rascunho com `status: 'in-progress'`, `createdAt`/`updatedAt` e a `location` definida;
- persiste imediatamente no `localStorage`;
- mostra um indicador compacto **Delimitação em andamento · salvo**, mantendo o mapa livre para uso;
- segue para o desenho do perímetro (história futura).

### 4. Retomar (rascunho existente)
Ao abrir o app com um rascunho salvo, o mapa é restaurado na região dele e aparece o card de
**retomar** (Continuar rascunho / Começar de novo). Nunca entra em "em andamento" sem a escolha.
- **Continuar rascunho:** segue de onde parou (em andamento).
- **Começar de novo:** após confirmação, descarta o rascunho e **volta ao painel de localização** para
  definir uma nova região do zero.

### 5. Movimentação livre / persistência
Tudo é na mesma tela: o usuário mexe no mapa livremente a qualquer momento. Como o rascunho é
persistido na criação, ele **nunca** se perde — não há ação de "voltar" nem etapa separada.

---

## Estados da interface
- **Card de localização** (sem rascunho): card único inferior-central; pino sempre no mapa
  (arrastável/tocável); localização automática no carregamento; ações Usar localização, Pesquisar
  (submodo) e botão sempre ativo "Confirmar localização".
- **Escolha — retomar** (rascunho existente): card "Rascunho em andamento" + Continuar / Começar de novo.
- **Em andamento**: indicador compacto "Delimitação em andamento · salvo" (não bloqueante).
- **Confirmação de descarte**: diálogo "Começar de novo?" (descarta o rascunho atual e volta à
  localização; confirmar/cancelar).

---

## Critérios de aceite

**CA00 — Pino sempre presente + localização automática:** dado que não há rascunho, ao abrir a tela há
sempre um pino no mapa (centro do Brasil por padrão) e o app solicita a localização do dispositivo,
voando até ela se concedida.

**CA01 — Iniciar nova delimitação:** dado que não há rascunho, quando o usuário aciona "Confirmar
localização", então o sistema cria um rascunho em andamento num único passo.

**CA02 — Objetivo claro:** o card de escolha apresenta o objetivo da etapa de forma simples.

**CA03 — Salvar e retomar comunicado:** o card deixa explícito que o rascunho é salvo automaticamente
e pode ser feito/retomado depois.

**CA04 — Rascunho persistido:** o rascunho criado é gravado (localStorage) com status "em andamento"
e sobrevive a recarregar a página.

**CA05 — Escolha explícita antes de "em andamento":** ao abrir com um rascunho salvo, o sistema
apresenta o passo de escolha (retomar) e **não** entra em "em andamento" automaticamente.

**CA06 — Retomar existente:** dado que já existe um rascunho, o card oferece continuar o rascunho ou
começar de novo.

**CA07 — Começar de novo com confirmação:** "Começar de novo" só descarta o rascunho atual após
confirmação explícita e, ao descartar, volta ao painel de localização para definir uma nova região.

**CA08 — Ajuste manual do ponto de partida:** com a região definida (sem rascunho), o usuário pode
mover o pino arrastando-o ou tocando no mapa, sem que a view recentralize sozinha.

---

## Fora do escopo
- Desenho/edição do perímetro e de vértices;
- cálculo de área e validação de sobreposição;
- lista/gestão de múltiplos rascunhos;
- navegação por URL / deep-link (a etapa vive em estado no app);
- sincronização com servidor / envio ao SICAR;
- captura de fotos ou anexos.
