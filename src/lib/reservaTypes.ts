import type { ReservaType } from './delimitationDraft'
import type { LayerKind, LayerTypeConfig } from './coverTypes'

export const RESERVA_TYPES: LayerTypeConfig<ReservaType>[] = [
  {
    id: 'proposta',
    label: 'Reserva Legal Proposta',
    hint: 'Área proposta como Reserva Legal, aguardando aprovação.',
    description:
      'Área indicada para ser a Reserva Legal do imóvel, ainda em fase de proposta para o órgão ambiental competente.',
    color: '#2d6a4f',
    fill: '#2d6a4f',
    mandatory: false,
  },
  {
    id: 'aprovada-nao-averbada',
    label: 'Reserva Legal Aprovada e não Averbada',
    hint: 'Aprovada pelo órgão ambiental, mas ainda não averbada em cartório.',
    description:
      'Área de Reserva Legal com aprovação do órgão ambiental, porém sem averbação no registro de imóveis.',
    color: '#40a85f',
    fill: '#40a85f',
    mandatory: false,
  },
  {
    id: 'averbada',
    label: 'Reserva Legal Averbada',
    hint: 'Reserva Legal com averbação no cartório de registro de imóveis.',
    description:
      'Área de Reserva Legal regularmente averbada na matrícula do imóvel no cartório de registro de imóveis.',
    color: '#7a2e1e',
    fill: '#7a2e1e',
    mandatory: false,
  },
  {
    id: 'compensacao-outro-imovel',
    label: 'Reserva Legal vinculada à compensação em outro imóvel',
    hint: 'RL compensada em outro imóvel rural (servidão ambiental ou cotas).',
    description:
      'A Reserva Legal deste imóvel é compensada por área equivalente em outro imóvel, via servidão ambiental, cotas de reserva ambiental ou doação ao poder público.',
    color: '#9ca3af',
    fill: '#9ca3af',
    mandatory: false,
  },
]

export function reservaTypeConfig(type: ReservaType): LayerTypeConfig<ReservaType> {
  return RESERVA_TYPES.find((t) => t.id === type) ?? RESERVA_TYPES[0]
}

export const RESERVA_KIND: LayerKind<ReservaType> = {
  step: 'reserva',
  title: 'Reserva Legal',
  badge: '6 de 6',
  types: RESERVA_TYPES,
  typeConfig: reservaTypeConfig,
  defaultType: 'proposta',
  mandatoryType: null,
  mandatoryWarning: null,
  addLabel: '+ Adicionar Reserva Legal…',
  introText:
    'Marque as áreas de Reserva Legal dentro do imóvel e classifique o status de cada uma. Esta etapa é opcional. Selecione uma camada para começar:',
  emptyListText:
    'Nenhuma área de Reserva Legal marcada. Use "Adicionar Reserva Legal" para começar.',
  shapefileLayer: 'reserva',
}
