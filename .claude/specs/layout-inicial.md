# US 01 — Exibir a etapa de localização da Área do Imóvel

## História de usuário

**Como** produtor rural ou técnico responsável pelo preenchimento do CAR,
**quero** permitir que o sistema identifique minha localização atual,
**para** visualizar rapidamente no mapa a região onde está o imóvel e me preparar para delimitar sua área.

---

## Objetivo

Criar a estrutura inicial da etapa **Área do Imóvel**, simulando que o usuário já preencheu as informações anteriores do CAR e chegou à etapa de localização geográfica da propriedade.

Ao acessar a página, o sistema deve priorizar a solicitação da localização do dispositivo.

A pesquisa manual por endereço, município ou coordenadas deve ser apresentada apenas como alternativa, para os casos em que:

* o usuário não esteja fisicamente próximo ao imóvel;
* o usuário não queira compartilhar sua localização;
* a permissão seja negada;
* a localização não possa ser obtida;
* a localização encontrada não corresponda à região desejada.

A delimitação do imóvel não será realizada nesta história.

---

# Fluxo principal

## 1. Entrada na etapa

Ao acessar a página, o usuário deve visualizar:

* a identificação da etapa **Área do imóvel**;
* uma explicação breve sobre o uso da localização;
* uma ação principal para permitir o acesso à localização;
* uma opção secundária para pesquisar outro local.

Texto sugerido:

> Para facilitar a localização do imóvel, permita o acesso à localização do seu dispositivo. Depois, você poderá ajustar a região no mapa e delimitar o perímetro da propriedade.

Ação principal:

> Usar minha localização

Ação secundária:

> Pesquisar outro local

A ação de pesquisa deve possuir menor destaque visual que a ação principal.

---

## 2. Solicitação da localização

Ao selecionar **Usar minha localização**, o navegador deve solicitar permissão para acessar a localização do dispositivo.

Enquanto a localização estiver sendo obtida, o sistema deve apresentar um estado de carregamento.

Texto sugerido:

> Identificando sua localização...

O usuário não deve precisar preencher nenhum campo antes dessa solicitação.

---

## 3. Localização encontrada

Quando a localização for obtida, o sistema deve:

* exibir o mapa;
* centralizar o mapa na posição encontrada;
* aplicar um nível de zoom adequado;
* indicar a posição aproximada do usuário;
* informar que o usuário pode movimentar o mapa para encontrar a propriedade;
* disponibilizar a opção de pesquisar outro local.

Texto sugerido:

> Localização encontrada. Movimente o mapa para encontrar a propriedade ou pesquise outro local.

A localização do dispositivo representa apenas um ponto de partida e não deve ser considerada automaticamente como a localização exata do imóvel.

---

## 4. Pesquisa manual como alternativa

A pesquisa manual não deve ser o primeiro elemento de interação apresentado ao usuário.

Ela deve ficar disponível por meio da ação secundária:

> Pesquisar outro local

Ao selecionar essa opção, o sistema deve exibir um campo que permita pesquisar por:

* endereço;
* município e estado;
* localidade;
* CEP;
* coordenadas geográficas.

Placeholder sugerido:

> Pesquise por endereço, município ou coordenadas

Ao selecionar um resultado:

* o mapa deve ser centralizado na localização encontrada;
* o zoom deve ser ajustado;
* um marcador temporário pode indicar o resultado selecionado;
* o usuário deve poder realizar uma nova pesquisa.

---

# Estrutura inicial da página

## Cabeçalho

O cabeçalho deve seguir uma identidade visual compatível com o contexto do SICAR e apresentar:

* identificação visual do sistema;
* indicação de que se trata do preenchimento do CAR;
* ação para voltar;
* identificação da etapa atual.

Não haverá autenticação, nome de usuário, perfil ou controle de acesso.

---

## Progresso do preenchimento

A página deve simular que o usuário já iniciou o preenchimento do CAR.

Exemplo de etapas:

1. Dados do cadastrante;
2. Dados do imóvel;
3. Área do imóvel;
4. Cobertura do solo;
5. Áreas protegidas;
6. Revisão.

A etapa **Área do imóvel** deve aparecer como ativa.

As etapas anteriores devem aparecer como concluídas e as etapas posteriores como pendentes.

Essa navegação possui finalidade visual nesta história.

---

# Estrutura em desktop

## Estado inicial

Em telas desktop, a página deve apresentar o mapa como fundo ou área principal da interface.

Sobre o mapa, deve ser exibido um painel de orientação contendo:

* título da etapa;
* texto explicativo;
* botão principal **Usar minha localização**;
* ação secundária **Pesquisar outro local**.

O painel pode ficar centralizado sobre o mapa ou posicionado lateralmente.

O botão de localização deve possuir maior destaque visual.

A opção de pesquisa não deve exibir inicialmente o campo aberto. O campo deve aparecer somente após a seleção da ação secundária.

## Após localizar o usuário

Depois que a localização for obtida:

* o painel inicial deve ser reduzido ou removido;
* o mapa deve ocupar a maior parte da tela;
* as orientações devem aparecer em um painel lateral compacto;
* a pesquisa manual deve permanecer acessível;
* os controles do mapa devem permanecer visíveis.

Uma possível organização é:

### Painel lateral

Contém:

* título da etapa;
* orientação resumida;
* status da localização;
* ação para pesquisar outro local;
* indicação da próxima etapa.

### Área principal

Contém:

* mapa interativo;
* marcador da localização;
* controles de zoom;
* futuras áreas reservadas para as ferramentas de delimitação.

O mapa deve ocupar aproximadamente 70% a 80% da largura disponível.

---

# Estrutura em mobile

## Estado inicial

Em dispositivos móveis, a tela inicial deve ser simples e direcionada.

Deve apresentar:

* cabeçalho compacto;
* indicação `Etapa 3 de 6 — Área do imóvel`;
* mapa ao fundo ou na área central;
* painel inferior com a explicação;
* botão principal **Usar minha localização**;
* link ou botão secundário **Pesquisar outro local**.

A pesquisa não deve aparecer como campo aberto inicialmente.

## Painel inferior

A solicitação de localização pode ser apresentada em um painel inferior sobre o mapa.

O painel deve ocupar apenas o espaço necessário e não deve esconder completamente o mapa.

Conteúdo sugerido:

**Título:**
Localize seu imóvel

**Descrição:**
Use a localização do dispositivo para encontrar mais rapidamente a região da propriedade.

**Ação principal:**
Usar minha localização

**Ação secundária:**
Pesquisar outro local

## Após encontrar a localização

Depois que a posição for obtida:

* o painel deve ser recolhido;
* o mapa deve ocupar a maior parte da tela;
* a posição aproximada deve ser exibida;
* uma orientação curta deve informar que o mapa pode ser movimentado;
* a pesquisa manual deve ficar acessível por um botão ou ícone.

## Pesquisa manual no mobile

Quando o usuário selecionar **Pesquisar outro local**, o campo de pesquisa pode ser apresentado em:

* um painel inferior expandido;
* uma tela sobreposta;
* um campo no topo do mapa.

Após a seleção de um resultado, a interface deve retornar o foco para o mapa.

---

# Estados da interface

## Estado inicial

* mapa visível ao fundo ou como área principal;
* solicitação da localização em destaque;
* campo de pesquisa fechado;
* opção secundária para pesquisar outro local.

## Solicitando localização

* indicação de carregamento;
* botão principal temporariamente desabilitado;
* mensagem informando que a localização está sendo identificada.

## Localização encontrada

* mapa centralizado;
* posição aproximada indicada;
* orientação para movimentar o mapa;
* pesquisa manual disponível de forma secundária.

## Permissão negada

Quando o usuário negar a permissão, a pesquisa manual deve ganhar destaque.

Mensagem sugerida:

> Não foi possível acessar sua localização. Pesquise o endereço, município ou as coordenadas do imóvel.

Nesse estado, o campo de pesquisa pode ser aberto automaticamente.

## Erro ao obter a localização

Quando houver erro:

* o sistema deve informar o problema;
* permitir uma nova tentativa;
* oferecer a pesquisa manual.

Mensagem sugerida:

> Não foi possível identificar sua localização neste momento. Tente novamente ou pesquise outro local.

## Pesquisa manual aberta

* campo de pesquisa visível;
* possibilidade de fechar ou cancelar;
* resultados apresentados conforme a digitação;
* mapa permanece disponível.

## Resultado pesquisado

* mapa centralizado no resultado;
* marcador temporário exibido;
* possibilidade de alterar ou limpar a pesquisa.

---

# Orientação sobre a delimitação

Após a localização do usuário ou a seleção de um resultado de pesquisa, a interface deve explicar o próximo passo.

Texto sugerido:

> Agora que você encontrou a região da propriedade, poderá delimitar o perímetro do imóvel diretamente no mapa.

Pode ser apresentada a ação:

> Iniciar delimitação

Nesta história, a ação pode permanecer desabilitada ou funcionar apenas como indicação da próxima funcionalidade.

---

# Critérios de aceite

## CA01 — Contexto do CAR

**Dado que** o usuário acessou o protótipo,
**quando** a página for carregada,
**então** o sistema deve simular que ele já está preenchendo um CAR e chegou à etapa **Área do imóvel**.

## CA02 — Solicitação prioritária de localização

**Dado que** o usuário acessou a etapa,
**então** a ação **Usar minha localização** deve ser apresentada como principal forma de localizar o imóvel.

## CA03 — Pesquisa como ação secundária

**Dado que** o usuário ainda não tentou obter sua localização,
**então** a pesquisa manual deve ser apresentada como ação secundária e o campo de pesquisa não deve estar aberto inicialmente.

## CA04 — Permissão de localização

**Dado que** o usuário selecionou **Usar minha localização**,
**quando** o navegador solicitar acesso à localização,
**então** o sistema deve aguardar a resposta e apresentar um estado de carregamento.

## CA05 — Localização autorizada

**Dado que** o usuário autorizou o acesso,
**quando** a posição for obtida,
**então** o mapa deve ser centralizado nessa posição e indicar a localização aproximada do dispositivo.

## CA06 — Ajuste da região

**Dado que** a localização foi encontrada,
**então** o usuário deve poder movimentar e aproximar o mapa para encontrar a propriedade.

## CA07 — Permissão negada

**Dado que** o usuário negou o acesso à localização,
**então** o sistema deve informar o ocorrido e apresentar a pesquisa manual como principal alternativa.

## CA08 — Erro na localização

**Dado que** não foi possível obter a localização,
**então** o sistema deve permitir uma nova tentativa e disponibilizar a pesquisa manual.

## CA09 — Abertura da pesquisa

**Dado que** o usuário selecionou **Pesquisar outro local**,
**então** o sistema deve exibir um campo para pesquisar endereço, município, localidade ou coordenadas.

## CA10 — Seleção de resultado

**Dado que** o usuário selecionou um resultado válido,
**então** o mapa deve ser centralizado no local correspondente.

## CA11 — Mapa sempre disponível

**Dado que** a localização foi permitida, negada ou não pôde ser obtida,
**então** o mapa deve continuar disponível para interação.

## CA12 — Responsividade

**Dado que** o usuário acessa a página em desktop ou mobile,
**então** os elementos devem se reorganizar conforme a estrutura definida, mantendo o mapa como elemento principal.

## CA13 — Limite da história

**Dado que** o usuário encontrou a região do imóvel,
**então** o sistema deve orientar sobre a futura delimitação, sem disponibilizar ferramentas de desenho nesta história.

---

# Fora do escopo

Não fazem parte desta história:

* autenticação;
* cadastro de usuário;
* preenchimento real das etapas anteriores;
* desenho do perímetro;
* edição de vértices;
* cálculo da área;
* validação de sobreposição;
* importação de arquivos;
* funcionamento offline;
* salvamento definitivo;
* envio de dados ao SICAR;
* persistência completa do cadastro.
