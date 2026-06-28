import type { ServidaoType } from './delimitationDraft'
import type { LayerKind, LayerTypeConfig } from './coverTypes'

// Visual + textual config for the administrative-easement types. Colors follow
// the reference mockup (warm browns/red + purple) so the easements read clearly
// apart from the green/earth land-cover layer beneath them.
export const SERVIDAO_TYPES: LayerTypeConfig<ServidaoType>[] = [
  {
    id: 'infraestrutura',
    label: 'Infraestrutura Pública',
    hint: 'Estradas e vias que cortam o imóvel.',
    description:
      'Faixa de estradas, rodovias ou outras vias públicas que passam por dentro da propriedade. Desenhe como linha (com largura) ou como área.',
    color: '#8c5a3c', // marrom
    fill: '#8c5a3c',
    mandatory: false,
    geometries: ['polygon', 'line'],
    defaultWidthMeters: 8,
  },
  {
    id: 'utilidade',
    label: 'Utilidade Pública',
    hint: 'Rede elétrica, dutos e faixas de serviço.',
    description:
      'Faixa de domínio de linhas de transmissão de energia, dutos ou outras instalações de utilidade pública que atravessam o imóvel. Desenhe como linha (com largura) ou como área.',
    color: '#a83232', // vermelho
    fill: '#a83232',
    mandatory: false,
    geometries: ['polygon', 'line'],
    defaultWidthMeters: 15,
  },
  {
    id: 'reservatorio',
    label: 'Reservatório para Abastecimento ou Geração de Energia',
    hint: 'Áreas de barragens e represas do poder público.',
    description:
      'Área de reservatório (barragem/represa) destinada ao abastecimento de água ou à geração de energia que alcança o imóvel.',
    color: '#6b46a3', // roxo
    fill: '#6b46a3',
    mandatory: false,
    geometries: ['polygon'],
  },
]

export function servidaoTypeConfig(type: ServidaoType): LayerTypeConfig<ServidaoType> {
  return SERVIDAO_TYPES.find((t) => t.id === type) ?? SERVIDAO_TYPES[0]
}

// The administrative-easement step (4th of 4). Fully optional — no mandatory type.
export const SERVIDAO_KIND: LayerKind<ServidaoType> = {
  step: 'servidao',
  title: 'Servidão Administrativa',
  badge: '4 de 4',
  types: SERVIDAO_TYPES,
  typeConfig: servidaoTypeConfig,
  defaultType: 'infraestrutura',
  mandatoryType: null,
  mandatoryWarning: null,
  addLabel: '+ Adicionar servidão…',
  introText:
    'Marque as faixas de servidão que passam dentro do imóvel. Esta etapa é opcional — marque só o que existir.',
  emptyListText: 'Nenhuma servidão marcada. Use "Adicionar servidão" se houver alguma.',
  shapefileLayer: 'servidao',
}
