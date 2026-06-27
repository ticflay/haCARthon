import type { CoverType } from './delimitationDraft'

// Visual + textual config for each land-cover type. Colors are hex (Leaflet path
// layers take values, not Tailwind classes) but mirror the theme tokens:
// earth-500, forest-700 and moss-500.
export type CoverTypeConfig = {
  id: CoverType
  label: string
  // Short plain-language example for the farmer.
  hint: string
  // Fuller plain-language explanation, shown in the info popup.
  description: string
  color: string // stroke / accent
  fill: string // same hue, used as the translucent fill
  mandatory: boolean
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
