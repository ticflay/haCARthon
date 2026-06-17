import { useState, type KeyboardEvent, type ReactNode } from 'react'
import type { DelimitationMethod } from '../lib/delimitationDraft'

export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'unknown'

type StartChoiceProps = {
  permission: LocationPermission
  onSelect: (method: DelimitationMethod) => void
  onRequestPermission: () => void
  onBack: () => void
}

/**
 * The entry door to "Definir limites": a full-screen overlay (over the
 * persistent map) where the user picks how to *start* the boundary — draw on
 * the map or walk it. It is shown once; after choosing, everything happens in
 * the single boundary screen (manual editing is always available, and walking
 * is an action there), so there is no "method" to switch back to. Walking asks
 * for the location permission just-in-time here.
 */
export function StartChoice({
  permission,
  onSelect,
  onRequestPermission,
  onBack,
}: StartChoiceProps) {
  const walkEnabled = permission === 'granted'

  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/40 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl bg-paper-50 p-4 shadow-2xl shadow-forest-900/30 md:p-5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-moss-500 md:text-[11px]">
          Definir limites do imóvel
        </span>
        <h2 className="mt-1 font-display text-lg font-semibold text-forest-900 md:text-2xl">
          Como você quer começar?
        </h2>
        <p className="mt-1 text-[13px] text-ink-600 md:mt-2 md:text-sm">
          Escolha por onde começar. Depois você ajusta os pontos no mapa do
          mesmo jeito — e pode caminhar quando quiser.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 md:mt-5 md:grid-cols-2 md:gap-3">
          <MethodOption
            icon={<DrawIcon />}
            sketch={<DrawSketch />}
            name="Desenhar no mapa"
            brief="Toque no mapa pra marcar os cantos do terreno."
            details="Bom quando dá pra ver bem os limites no satélite. Você toca canto a canto e pode ajustar depois. Não precisa estar no local."
            enabled
            onSelect={() => onSelect('draw')}
          />
          <MethodOption
            icon={<WalkIcon />}
            sketch={<WalkSketch />}
            name="Caminhar pelo limite"
            brief="Ande pela divisa com o celular; ele registra o caminho."
            details="Bom pra mata fechada ou sem imagem boa. Leve o celular pela borda e o GPS marca por onde passou. Precisa estar no terreno."
            enabled={walkEnabled}
            onSelect={() => onSelect('walk')}
            footer={
              walkEnabled ? null : (
                <PermissionGate
                  permission={permission}
                  onRequestPermission={onRequestPermission}
                />
              )
            }
          />
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-5 self-start rounded-xl px-4 py-2.5 text-sm font-medium text-ink-600 transition hover:bg-paper-100 active:scale-[0.99]"
        >
          ‹ Voltar
        </button>
      </div>
    </div>
  )
}

type MethodOptionProps = {
  icon: ReactNode
  sketch: ReactNode
  name: string
  brief: string
  details: string
  enabled: boolean
  onSelect: () => void
  footer?: ReactNode
}

function MethodOption({
  icon,
  sketch,
  name,
  brief,
  details,
  enabled,
  onSelect,
  footer,
}: MethodOptionProps) {
  const [open, setOpen] = useState(false)

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect()
    }
  }

  return (
    <div
      {...(enabled
        ? { role: 'button' as const, tabIndex: 0, onClick: onSelect, onKeyDown }
        : {})}
      className={`flex h-full flex-col rounded-2xl border bg-white p-3 shadow-sm transition md:p-4 ${
        enabled
          ? 'cursor-pointer border-paper-100 hover:border-forest-600 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40'
          : 'border-paper-100 opacity-60 grayscale'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-forest-800">
          {icon}
          <h3 className="font-display text-base font-semibold text-forest-900 md:text-lg">
            {name}
          </h3>
        </div>
        {/* Toggle is mobile-only; on desktop the details are always shown. */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setOpen((v) => !v)
          }}
          aria-expanded={open}
          aria-label="Saber mais"
          className="shrink-0 rounded-full p-1 text-moss-500 transition hover:bg-paper-100 active:scale-95 md:hidden"
        >
          <InfoIcon />
        </button>
      </div>

      <div className="mt-2 overflow-hidden rounded-xl bg-forest-600/5 p-2 md:mt-3 md:p-3">
        {sketch}
      </div>

      <p className="mt-2 text-[13px] text-ink-600 md:mt-3 md:text-sm">{brief}</p>

      <p
        className={`${open ? 'block' : 'hidden'} mt-2 rounded-lg bg-forest-600/10 px-3 py-2 text-[13px] text-forest-800 md:mb-4 md:block md:text-sm`}
      >
        {details}
      </p>

      {footer}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
        disabled={!enabled}
        className="mt-3 w-full rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 md:mt-auto md:py-3 md:text-base"
      >
        Começar assim
      </button>
    </div>
  )
}

function PermissionGate({
  permission,
  onRequestPermission,
}: {
  permission: LocationPermission
  onRequestPermission: () => void
}) {
  if (permission === 'denied') {
    return (
      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
        Pra caminhar pelo limite, ative a localização nas configurações do
        navegador e recarregue a página.
      </p>
    )
  }

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg bg-amber-50 px-3 py-2.5">
      <p className="text-sm text-amber-800">
        Esta forma precisa da sua localização para registrar o caminho.
      </p>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onRequestPermission()
        }}
        className="self-start rounded-lg bg-forest-700 px-3 py-2 text-sm font-medium text-paper-50 transition hover:bg-forest-800 active:scale-95"
      >
        Permitir localização
      </button>
    </div>
  )
}

function DrawIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5 shrink-0 md:h-5.5 md:w-5.5"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

function WalkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5 shrink-0 md:h-5.5 md:w-5.5"
    >
      <circle cx="13" cy="4" r="2" />
      <path d="M7 21l3-5 1-4 3 2 2 3" />
      <path d="M11 12 9 9 6 10" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  )
}

const DRAW_VERTICES = [
  [40, 58],
  [64, 22],
  [110, 28],
  [124, 56],
  [80, 68],
] as const

// A stylized rural aerial view — a patchwork of fields split by a dirt road,
// with a tree cluster — so each sketch reads as "on a map". No external asset,
// keeping the app offline-first.
function MapBackdrop() {
  return (
    <g>
      {/* Field patchwork (different crops/soil) */}
      <polygon points="0,0 74,0 64,38 0,44" className="text-earth-300" fill="currentColor" />
      <polygon points="74,0 160,0 160,34 64,38" className="text-forest-600" fill="currentColor" fillOpacity="0.22" />
      <polygon points="0,44 64,38 72,80 0,80" className="text-moss-100" fill="currentColor" />
      <polygon points="64,38 160,34 160,80 72,80" className="text-earth-300" fill="currentColor" fillOpacity="0.5" />
      {/* Furrow lines hint at planted rows */}
      <g className="text-forest-800" stroke="currentColor" strokeWidth="0.75" opacity="0.18">
        <line x1="6" y1="10" x2="66" y2="6" />
        <line x1="8" y1="20" x2="64" y2="16" />
        <line x1="10" y1="30" x2="62" y2="26" />
      </g>
      {/* Dirt road tracing the field boundaries */}
      <g className="text-earth-500" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
        <path d="M0 43 L64 38 L72 80" strokeWidth="3" />
        <path d="M64 38 L160 33" strokeWidth="3" />
      </g>
      {/* Tree cluster in a corner of the plot */}
      <g className="text-forest-700" fill="currentColor" opacity="0.55">
        <circle cx="120" cy="60" r="3" />
        <circle cx="127" cy="64" r="2.5" />
        <circle cx="114" cy="65" r="2.5" />
        <circle cx="123" cy="69" r="2" />
      </g>
    </g>
  )
}

// A polygon traced corner-by-corner over the map (how "draw" feels).
function DrawSketch() {
  return (
    <svg
      viewBox="0 0 160 80"
      className="h-14 w-full text-forest-700 md:h-20"
      role="img"
      aria-label="Polígono desenhado tocando nos cantos do terreno no mapa"
    >
      <MapBackdrop />
      <polygon
        points="40,58 64,22 110,28 124,56 80,68"
        fill="currentColor"
        fillOpacity="0.15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {DRAW_VERTICES.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="4"
          fill="#fff"
          stroke="currentColor"
          strokeWidth="2"
        />
      ))}
    </svg>
  )
}

// A dotted path looping around the plot on the map, with a walker (how "walk" feels).
function WalkSketch() {
  return (
    <svg
      viewBox="0 0 160 80"
      className="h-14 w-full text-forest-700 md:h-20"
      role="img"
      aria-label="Trajeto contornando o terreno a pé sobre o mapa"
    >
      <MapBackdrop />
      <path
        d="M40 60 Q30 30 70 22 Q120 14 126 40 Q130 64 84 66 Q54 68 40 60Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="2 7"
      />
      <g className="text-earth-500">
        <circle cx="40" cy="60" r="6" fill="currentColor" />
        <circle
          cx="40"
          cy="60"
          r="11"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="opacity-40"
        />
      </g>
    </svg>
  )
}
