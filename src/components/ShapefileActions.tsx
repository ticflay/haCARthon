import { useRef } from 'react'
import { downloadExampleShapefile } from '../lib/shapefileDemo'

type ShapefileActionsProps = {
  // Layer name used for the example download filename (e.g. "limite").
  layer: string
  // Fired when the user picks a file to import. The file itself is ignored for
  // now (demo) — the handler fills the step with sample data.
  onImport: () => void
  // Export is only offered once this step's layer has geometry to export.
  canExport: boolean
}

/**
 * Import / export controls for the current step's layer. Import opens a file
 * picker (shapefile, GeoJSON, KML, …) and calls `onImport`; export downloads an
 * example file and is disabled until the layer has been drawn. Both are
 * demonstration stand-ins — see lib/shapefileDemo.ts.
 */
export function ShapefileActions({ layer, onImport, canExport }: ShapefileActionsProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-1.5 border-t border-paper-100 pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Camada
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          <ImportIcon />
          Importar
        </button>
        <button
          type="button"
          onClick={() => downloadExampleShapefile(layer)}
          disabled={!canExport}
          title={canExport ? undefined : 'Desenhe a camada antes de exportar.'}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100"
        >
          <ExportIcon />
          Exportar
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".json,.geojson,.zip,.kml,.shp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) onImport()
          // Reset so picking the same file again re-fires onChange.
          e.target.value = ''
        }}
      />
    </div>
  )
}

function ImportIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  )
}

function ExportIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 21h14" />
    </svg>
  )
}
