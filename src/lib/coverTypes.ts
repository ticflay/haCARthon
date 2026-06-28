import type { LayerGeometry, LayerPolygon, CoverType, Step } from './delimitationDraft'

// Visual + textual config for a typed polygon layer. Colors are hex (Leaflet path
// layers take values, not Tailwind classes). For land cover they mirror the theme
// tokens (earth-500, forest-700, moss-500); other layers may use their own hues.
export type LayerTypeConfig<T extends string> = {
  id: T
  label: string
  // Short plain-language example for the farmer.
  hint: string
  // Fuller plain-language explanation, shown in the info popup.
  description: string
  color: string // stroke / accent
  fill: string // same hue, used as the translucent fill
  mandatory: boolean
  // Which drawing modes this type offers; the first is the default. Omit ⇒
  // polygon only. Types that list both let the user choose line or area per item.
  geometries?: LayerGeometry[]
  // Starting corridor width (meters) when drawing as a line.
  defaultWidthMeters?: number
}

// Backward-compatible alias for the land-cover config shape.
export type CoverTypeConfig = LayerTypeConfig<CoverType>

// Everything a generic typed-polygon step needs to render: its identity in the
// stepper, the available types, and the copy shown around the editor/list. One
// of these drives `TypedLayerControls` for both Cobertura and Servidão.
export type LayerKind<T extends string> = {
  step: Step
  title: string
  // Mobile collapsed-bar badge, e.g. "3 de 4".
  badge: string
  types: LayerTypeConfig<T>[]
  typeConfig: (type: T) => LayerTypeConfig<T>
  // Type started when adding/walking without an explicit choice.
  defaultType: T
  // The type that gates advancing (Cobertura's "consolidada"); null when the
  // whole step is optional (Servidão).
  mandatoryType: T | null
  // Warning shown until a mandatory area exists; null when nothing is required.
  mandatoryWarning: string | null
  // "+ Adicionar …" select label.
  addLabel: string
  // Desktop intro paragraph above the list.
  introText: string
  // Empty-list placeholder.
  emptyListText: string
  // Layer name passed to the shapefile import/export controls.
  shapefileLayer: string
}

// Ordered as shown in the panel; "consolidada" first (the mandatory one).
export const COVER_TYPES: CoverTypeConfig[] = [
  {
    id: 'consolidada',
    label: 'Área consolidada',
    hint: 'Onde já há roça, pasto, casas ou benfeitorias.',
    description:
      'Áreas já em uso pela produção: roça, pasto, casas, currais, galpões e outras benfeitorias. É a única obrigatória.',
    color: '#b08968', // earth-500
    fill: '#b08968',
    mandatory: true,
  },
  {
    id: 'remanescente',
    label: 'Remanescente de vegetação nativa',
    hint: 'Mata nativa em pé.',
    description:
      'Vegetação nativa ainda em pé e preservada — floresta, cerrado ou outra mata original da região.',
    color: '#2d6a4f', // forest-700
    fill: '#2d6a4f',
    mandatory: false,
  },
  {
    id: 'pousio',
    label: 'Área de pousio',
    hint: 'Área de descanso, sem cultivo no momento.',
    description:
      'Área de cultivo em descanso temporário, sem plantio no momento, para o solo se recuperar.',
    color: '#52796f', // moss-500
    fill: '#52796f',
    mandatory: false,
  },
]

export function coverTypeConfig(type: CoverType): CoverTypeConfig {
  // Every CoverType has an entry, so the find never misses.
  return COVER_TYPES.find((t) => t.id === type) ?? COVER_TYPES[0]
}

// The land-cover step (3rd of 4), with its mandatory "consolidada".
export const COVER_KIND: LayerKind<CoverType> = {
  step: 'cobertura',
  title: 'Cobertura do solo',
  badge: '3 de 4',
  types: COVER_TYPES,
  typeConfig: coverTypeConfig,
  defaultType: 'consolidada',
  mandatoryType: 'consolidada',
  mandatoryWarning: 'Marque ao menos uma área consolidada para avançar.',
  addLabel: '+ Adicionar cobertura…',
  introText:
    'Marque as áreas de cada tipo dentro do imóvel. A consolidada é obrigatória; as outras, só se existirem.',
  emptyListText: 'Nenhuma área marcada ainda. Use "Adicionar cobertura" para começar.',
  shapefileLayer: 'cobertura',
}

// Group a polygon list by type, preserving first-seen order of both the types
// and the items within each. Drives the "one row per type" summaries.
export function groupByType<T extends string>(
  polygons: LayerPolygon<T>[],
): { type: T; items: LayerPolygon<T>[] }[] {
  const order: T[] = []
  const byType = new Map<T, LayerPolygon<T>[]>()
  for (const p of polygons) {
    const bucket = byType.get(p.type)
    if (bucket) {
      bucket.push(p)
    } else {
      byType.set(p.type, [p])
      order.push(p.type)
    }
  }
  return order.map((type) => ({ type, items: byType.get(type)! }))
}

// Position of a typed polygon within its own type (for "Área consolidada 2").
export function indexInType<T extends string>(
  polygons: LayerPolygon<T>[],
  id: string,
): number {
  const target = polygons.find((p) => p.id === id)
  if (!target) return 0
  return polygons
    .filter((p) => p.type === target.type)
    .findIndex((p) => p.id === id)
}
