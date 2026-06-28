import { useRef, useState } from 'react'
import { downloadExampleShapefile } from '../lib/shapefileDemo'

type LayerDataControlProps = {
  // Layer name used for the example download filename (e.g. "limite").
  layer: string
  // Fired when the user picks a file to import. The file itself is ignored for
  // now (demo) — the handler fills the active step with sample data.
  onImport: () => void
  // Export is only offered once the active layer has geometry to export.
  canExport: boolean
}

/**
 * Floating map control for importing / exporting the active step's layer. A
 * single icon button (top-right, under the view controls) opens a small popover
 * with the two actions, so the step panels stay free of the bulky "Camada"
 * block. Both actions are demonstration stand-ins — see lib/shapefileDemo.ts.
 */
export function LayerDataControl({
  layer,
  onImport,
  canExport,
}: LayerDataControlProps) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="pointer-events-auto absolute right-3 top-14 z-1000">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Importar ou exportar camada"
        aria-expanded={open}
        title="Importar ou exportar camada"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/30 bg-forest-900/80 text-paper-50 shadow-lg backdrop-blur transition hover:bg-forest-900 active:scale-95"
      >
        <FileTransferIcon />
      </button>

      {open && (
        <>
          {/* Click-away layer to dismiss the popover. */}
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-1000 cursor-default"
          />
          <div className="absolute right-0 top-11 z-1100 w-52 overflow-hidden rounded-xl bg-paper-50 shadow-2xl shadow-forest-900/25 animate-sheet-in">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                inputRef.current?.click()
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
            >
              <ImportIcon />
              Importar
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                downloadExampleShapefile(layer)
              }}
              disabled={!canExport}
              title={canExport ? undefined : 'Desenhe a camada antes de exportar.'}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100"
            >
              <ExportIcon />
              Exportar
            </button>
          </div>
        </>
      )}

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

// A document (the layer file) with a double-headed vertical arrow inside, to
// read as "data file in/out" without committing to a single direction (the
// popover names importar/exportar) and without clashing with the base-layer
// toggle's "stacked layers" meaning.
function FileTransferIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M12 9v8" />
      <path d="m9.5 11.5 2.5-2.5 2.5 2.5" />
      <path d="m9.5 14.5 2.5 2.5 2.5-2.5" />
    </svg>
  )
}

function ImportIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  )
}

function ExportIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 21h14" />
    </svg>
  )
}
