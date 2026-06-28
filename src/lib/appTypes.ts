import type { AppType } from './delimitationDraft'
import type { LayerKind, LayerTypeConfig } from './coverTypes'

// Extended config for APP/Uso Restrito types: the two extra fields are
// APP-specific and not needed by Cobertura / Servidão.
export type AppTypeConfig = LayerTypeConfig<AppType> & {
  // When false, selecting this type in the grouped select is a no-op (the
  // option appears normally but does not start a drawing). Omit = true.
  draftReady?: boolean
  // For line types (waterways): the total corridor width in meters passed to
  // useTypedLayer when saving the buffered line.
  faixaMeters?: number
}

export type AppTypeGroup = {
  label: string
  types: AppTypeConfig[]
}

// Four groups matching the Brazilian Forest Code APP categories.
export const APP_GROUPS: AppTypeGroup[] = [
  {
    label: 'APPs de curso d\'água',
    types: [
      {
        id: 'rio-ate-10',
        label: 'Curso d\'água natural de até 10 m',
        hint: 'Rio ou riacho com largura de até 10 m.',
        description:
          'APP de curso d\'água com até 10 m de largura. A faixa de APP é de 30 m medida a partir de cada margem.',
        color: '#1a73b5',
        fill: '#1a73b5',
        mandatory: false,
        geometries: ['line'],
        defaultWidthMeters: 10,
        draftReady: true,
        faixaMeters: 10,
      },
      {
        id: 'rio-10-50',
        label: 'Curso d\'água natural de 10 a 50 m',
        hint: 'Rio com largura entre 10 m e 50 m.',
        description:
          'APP de curso d\'água com largura entre 10 m e 50 m. A faixa de APP é de 50 m medida a partir de cada margem.',
        color: '#1560a0',
        fill: '#1560a0',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'rio-50-200',
        label: 'Curso d\'água natural de 50 a 200 m',
        hint: 'Rio com largura entre 50 m e 200 m.',
        description: 'APP de curso d\'água com largura entre 50 m e 200 m. Faixa de APP de 100 m.',
        color: '#1254a0',
        fill: '#1254a0',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'rio-200-600',
        label: 'Curso d\'água natural de 200 a 600 m',
        hint: 'Rio com largura entre 200 m e 600 m.',
        description: 'APP de curso d\'água com largura entre 200 m e 600 m. Faixa de APP de 200 m.',
        color: '#1254a0',
        fill: '#1254a0',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'rio-acima-600',
        label: 'Curso d\'água natural acima de 600 m',
        hint: 'Rio com largura acima de 600 m.',
        description: 'APP de curso d\'água com largura acima de 600 m. Faixa de APP de 500 m.',
        color: '#1254a0',
        fill: '#1254a0',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'lago-natural',
        label: 'Lago ou lagoa natural',
        hint: 'Lago ou lagoa natural.',
        description: 'APP de lago ou lagoa natural. Faixa de 100 m (zona rural) ou 30 m (zona urbana).',
        color: '#1254a0',
        fill: '#1254a0',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'nascente',
        label: 'Nascente ou olho d\'água perene',
        hint: 'Nascente ou ponto de surgência de água perene.',
        description: 'APP de nascente ou olho d\'água perene: raio de 50 m ao redor do ponto.',
        color: '#1254a0',
        fill: '#1254a0',
        mandatory: false,
        draftReady: false,
      },
    ],
  },
  {
    label: 'APPs especiais',
    types: [
      {
        id: 'reservatorio-artificial',
        label: 'Reservatório artificial (barramento/represamento)',
        hint: 'Barragem ou represa artificial sem fins de geração de energia.',
        description:
          'APP ao redor de reservatório artificial destinado ao abastecimento de água. A área desenhada representa diretamente a APP.',
        color: '#2060a0',
        fill: '#2060a0',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'vereda',
        label: 'Vereda',
        hint: 'Área úmida com buritis e palmeiras.',
        description:
          'APP de vereda: faixa de 50 m ao redor da área úmida com espécies típicas (buriti, etc.). A área desenhada representa diretamente a APP.',
        color: '#3a8c4a',
        fill: '#3a8c4a',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'reservatorio-energia',
        label: 'Reservatório de geração de energia (até 24/08/2021)',
        hint: 'Reservatório para geração de energia elétrica.',
        description: 'APP ao redor de reservatório de geração de energia.',
        color: '#2060a0',
        fill: '#2060a0',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'manguezal',
        label: 'Manguezal',
        hint: 'Vegetação de manguezal.',
        description: 'APP de manguezal em toda a sua extensão.',
        color: '#3a8c4a',
        fill: '#3a8c4a',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'restinga',
        label: 'Restinga',
        hint: 'Vegetação de restinga fixadora de dunas.',
        description: 'APP de restinga fixadora de dunas ou estabilizadora de mangues.',
        color: '#3a8c4a',
        fill: '#3a8c4a',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'banhado',
        label: 'Banhado',
        hint: 'Área de banhado.',
        description: 'APP de banhado (área úmida com vegetação típica).',
        color: '#2060a0',
        fill: '#2060a0',
        mandatory: false,
        draftReady: false,
      },
    ],
  },
  {
    label: 'APPs de relevo',
    types: [
      {
        id: 'topo-morro',
        label: 'Área de topo de morro',
        hint: 'Cume de morro, montanha ou chapada.',
        description:
          'APP de topo de morro, montanha ou elevação acima de 100 m. A área desenhada representa diretamente a APP.',
        color: '#8c6420',
        fill: '#8c6420',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'altitude-1800',
        label: 'Área com altitude superior a 1800 m',
        hint: 'Área acima de 1800 m de altitude.',
        description:
          'APP de áreas com altitude superior a 1800 m, qualquer que seja a vegetação.',
        color: '#7a5418',
        fill: '#7a5418',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'chapada',
        label: 'Borda de chapada',
        hint: 'Borda de chapada ou tabuleiro.',
        description: 'APP de borda de chapada ou tabuleiro: faixa de 100 m a partir da borda.',
        color: '#7a5418',
        fill: '#7a5418',
        mandatory: false,
        draftReady: false,
      },
      {
        id: 'declividade-45',
        label: 'Declividade maior que 45°',
        hint: 'Encosta com declividade acima de 45°.',
        description: 'APP de encostas ou partes destas com declividade superior a 45°.',
        color: '#7a5418',
        fill: '#7a5418',
        mandatory: false,
        draftReady: false,
      },
    ],
  },
  {
    label: 'Uso restrito',
    types: [
      {
        id: 'uso-restrito-declividade',
        label: 'Uso Restrito — declividade de 25 a 45°',
        hint: 'Área com declividade entre 25° e 45°.',
        description:
          'Área de uso restrito com declividade entre 25° e 45°. Uso permitido, mas com restrições.',
        color: '#b55a1a',
        fill: '#b55a1a',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
      {
        id: 'uso-restrito-pantaneiro',
        label: 'Uso Restrito — regiões pantaneiras',
        hint: 'Pantanal e planícies pantaneiras.',
        description:
          'Área de uso restrito em regiões pantaneiras e planícies pantaneiras abaixo da cota 150 m.',
        color: '#a04818',
        fill: '#a04818',
        mandatory: false,
        geometries: ['polygon'],
        draftReady: true,
      },
    ],
  },
]

// Flat list of all types (functional + non-functional), in group order.
export const APP_TYPES: AppTypeConfig[] = APP_GROUPS.flatMap((g) => g.types)

export function appTypeConfig(type: AppType): AppTypeConfig {
  return APP_TYPES.find((t) => t.id === type) ?? APP_TYPES[0]
}

// The APP / Uso Restrito step (5th of 5). Optional — no mandatory type.
export const APP_KIND: LayerKind<AppType> = {
  step: 'app',
  title: 'APP / Uso Restrito',
  badge: '5 de 6',
  types: APP_TYPES,
  typeConfig: appTypeConfig,
  defaultType: 'rio-ate-10',
  mandatoryType: null,
  mandatoryWarning: null,
  addLabel: '+ Adicionar camada…',
  introText:
    'Marque as áreas de APP e uso restrito dentro do imóvel. Esta etapa é opcional — marque só o que existir.',
  emptyListText: 'Nenhuma área de APP marcada. Use "Adicionar camada" para começar.',
  shapefileLayer: 'app',
}
