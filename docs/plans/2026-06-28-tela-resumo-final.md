# Tela final de resumo do levantamento

Data: 2026-06-28

## Objetivo

Substituir o resumo atual — hoje um painel lateral / bottom-sheet (`ReviewPanel`)
sobreposto ao mapa — por uma **tela cheia sem mapa**, aberta ao concluir a última
etapa (Reserva Legal). A tela apresenta uma **tabela** com todos os itens do
levantamento e adiciona uma linha de **Área não classificada**.

## Decisões

- **Formato:** tela cheia, sem mapa. Ao avançar da Reserva Legal (`setReviewing(true)`),
  cobre toda a página (inclusive header/stepper). "Voltar" retorna ao fluxo do mapa.
- **Tabela** com colunas: `Camada` · `Área declarada (ha)` · `Ações`.
- **Área não classificada:** valor **falso / placeholder** (constante de demo, sem
  cálculo geométrico). Marcado com `// TODO` para troca futura por cálculo real.
- **Ações por linha:** `Editar` (sai do resumo e abre a etapa correspondente no
  mapa) + `Remover` (apaga a camada/tipo direto do resumo). O olho de esconder/exibir
  é removido — não faz sentido sem mapa.

## Layout da tabela

Uma linha por item, com bolinha de cor (quando houver) + nome:

| Camada | Área declarada (ha) | Ações |
|---|---|---|
| Limite do imóvel | 100,00 ha | Editar |
| Sede do imóvel | — | Editar · Remover |
| Cobertura — Área consolidada | 60,00 ha | Editar · Remover |
| Cobertura — Vegetação nativa | 22,00 ha | Editar · Remover |
| Servidão — Infraestrutura | 1,20 ha | Editar · Remover |
| APP — Curso d'água | 3,40 ha | Editar · Remover |
| Reserva Legal — Proposta | 18,00 ha | Editar · Remover |
| **Área não classificada** | *12,00 ha (placeholder)* | — |

Observações:
- Uma linha por **tipo presente** (mesmo agrupamento por tipo já usado no `ReviewPanel`,
  via `groupByType`), recortado ao limite com `clippedArea`.
- **Limite:** sem `Remover` (tudo depende dele) — só `Editar`.
- **Sede:** sem área (`—`); `Remover` usa `removeHomestead` (já existe).
- **Área não classificada:** última linha, destacada, sem ações; valor placeholder.
- Categorias opcionais como subcabeçalhos de seção, ou prefixo "Categoria — Tipo" na
  célula Camada (mais simples para uma tabela única). Vamos de prefixo.

## Mudanças no código

### 1. Novo componente `components/ReviewScreen.tsx`
Tela cheia (substitui o uso visual do `ReviewPanel` ao concluir). Renderiza:
- Barra de topo: título "Resumo do levantamento" + botão Voltar.
- Tabela responsiva (scroll horizontal em telas estreitas via `overflow-x-auto`).
- Linha final "Área não classificada" com valor placeholder.

Recebe as mesmas listas (`limit`, `homestead`, `coverPolygons`, `servidaoPolygons`,
`appPolygons`, `reservaPolygons`) + callbacks de editar/remover por tipo e por
singleton (limite/sede). Reaproveita `clippedArea`, `formatArea`, `groupByType` e os
`*TypeConfig` (cor + label) já existentes.

Estrutura de linhas montada por uma pequena tabela de descritores
(categoria, polígonos, config, handlers de editar/remover) para evitar repetição
entre cobertura/servidão/app/reserva.

### 2. `pages/PropertyAreaPage.tsx`
- **Renderização:** trocar o bloco `{reviewing && ...}` (linhas ~1699) que monta o
  `ReviewPanel` por um overlay full-screen `absolute inset-0 z-[2000] bg-paper-50
  overflow-auto` com o `ReviewScreen` — cobrindo header + stepper + mapa. O mapa
  permanece montado por baixo (arquitetura: instância única, nunca remonta).
- **Novos handlers de remover por tipo** (usam `ctl.reset(filtrado)`):
  - `removeCoverType(type)` → `landCoverCtl.reset(coverPolygons.filter(p => p.type !== type))`
  - `removeServidaoType`, `removeAppType`, `removeReservaType` (análogos).
  - `removeHomestead` já existe.
- Constante de placeholder para a área não classificada (ex.: derivada de uma
  proporção fixa do limite só para parecer plausível na demo, com `// TODO`).
- Passar tudo ao `ReviewScreen`.

### 3. Remoção do antigo (limpeza)
- `ReviewPanel` deixa de ser usado. Avaliar remover `components/ReviewPanel.tsx`
  (e helpers exclusivos) ou mantê-lo até validar a nova tela. Decisão: **remover**
  após a nova tela funcionar, para não deixar código morto (checks `noUnusedLocals`).

## Pontos de atenção (build/lint)
- `import type { ... }` para tipos (verbatimModuleSyntax).
- Sem `useMemo`/`useCallback` manuais (React Compiler).
- Sem ternários aninhados (SonarLint) — extrair helpers para as linhas.
- Tokens de cor do tema (`paper-*`, `forest-*`, ...), nada de hex.
- Toque ≥44px nos botões de ação; tabela legível no mobile.
