import { useRef, useState } from 'react'
import type { DownloadState } from '../hooks/useOfflineStatus'
import {
  tilesForBounds,
  downloadTiles,
  estimateSizeMB,
  MAX_TILES,
  type Bounds,
} from '../lib/tileDownload'

type Props = {
  bounds: Bounds
  currentZoom: number
  onDownloadStateChange: (s: DownloadState) => void
}

// Fixed zoom range: current zoom level down to current-2 (wider context).
function zoomRange(zoom: number): { min: number; max: number } {
  const max = Math.min(Math.floor(zoom), 19)
  const min = Math.max(max - 2, 1)
  return { min, max }
}

type ModalState =
  | { phase: 'confirm'; count: number; sizeMB: number }
  | { phase: 'downloading'; done: number; total: number }
  | { phase: 'done'; count: number }
  | { phase: 'tooMany'; count: number }

export function MapDownloadControl({ bounds, currentZoom, onDownloadStateChange }: Props) {
  const [modal, setModal] = useState<ModalState | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  function openModal() {
    const { min, max } = zoomRange(currentZoom)
    const tiles = tilesForBounds(bounds, min, max)
    const count = tiles.length
    if (count > MAX_TILES) {
      setModal({ phase: 'tooMany', count })
      return
    }
    setModal({ phase: 'confirm', count, sizeMB: estimateSizeMB(count) })
  }

  async function startDownload() {
    const { min, max } = zoomRange(currentZoom)
    const tiles = tilesForBounds(bounds, min, max)
    const total = tiles.length
    const abort = new AbortController()
    abortRef.current = abort
    setModal({ phase: 'downloading', done: 0, total })
    onDownloadStateChange({ status: 'downloading', done: 0, total })

    await downloadTiles(tiles, {
      signal: abort.signal,
      concurrency: 6,
      onProgress: ({ done }) => {
        setModal((prev) =>
          prev?.phase === 'downloading' ? { ...prev, done } : prev,
        )
        onDownloadStateChange({ status: 'downloading', done, total })
      },
    })

    if (!abort.signal.aborted) {
      setModal({ phase: 'done', count: total })
      onDownloadStateChange({ status: 'done', cachedCount: total })
    }
  }

  function cancel() {
    abortRef.current?.abort()
    setModal(null)
    onDownloadStateChange({ status: 'idle' })
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/30 bg-forest-900/80 px-2 py-2 md:px-3 md:py-2 text-sm font-medium text-paper-50 shadow-lg backdrop-blur transition hover:bg-forest-900 active:scale-[0.99]"
        aria-label="Baixar mapa desta área para uso offline"
      >
        <DownloadIcon />
        <span className='hidden md:flex'>Baixar mapa</span>
      </button>

      {modal && (
        <div className="pointer-events-auto fixed inset-0 z-1300 flex items-end justify-center bg-forest-900/50 p-4 md:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-paper-50 p-5 shadow-2xl">
            {modal.phase === 'confirm' && (
              <ConfirmBody
                count={modal.count}
                sizeMB={modal.sizeMB}
                onConfirm={startDownload}
                onCancel={() => setModal(null)}
              />
            )}
            {modal.phase === 'downloading' && (
              <DownloadingBody
                done={modal.done}
                total={modal.total}
                onCancel={cancel}
              />
            )}
            {modal.phase === 'done' && (
              <DoneBody count={modal.count} onClose={() => setModal(null)} />
            )}
            {modal.phase === 'tooMany' && (
              <TooManyBody count={modal.count} onClose={() => setModal(null)} />
            )}
          </div>
        </div>
      )}
    </>
  )
}

function ConfirmBody({
  count,
  sizeMB,
  onConfirm,
  onCancel,
}: {
  count: number
  sizeMB: number
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <>
      <h3 className="font-display text-lg font-semibold text-forest-900">
        Baixar mapa desta área
      </h3>
      <p className="mt-2 text-sm text-ink-600">
        Serão baixados <strong className="text-ink-900">{count} tiles</strong>{' '}
        (Esri Satélite, ~{sizeMB} MB). O mapa ficará disponível sem internet.
      </p>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
        >
          Baixar
        </button>
      </div>
    </>
  )
}

function DownloadingBody({
  done,
  total,
  onCancel,
}: {
  done: number
  total: number
  onCancel: () => void
}) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <>
      <h3 className="font-display text-lg font-semibold text-forest-900">
        Baixando mapa…
      </h3>
      <p className="mt-1 text-sm text-ink-600">
        {done} / {total} tiles
      </p>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-paper-100">
        <div
          className="h-full rounded-full bg-forest-600 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="mt-4 w-full rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
      >
        Cancelar
      </button>
    </>
  )
}

function DoneBody({ count, onClose }: { count: number; onClose: () => void }) {
  return (
    <>
      <h3 className="font-display text-lg font-semibold text-forest-900">
        Mapa baixado!
      </h3>
      <p className="mt-2 text-sm text-ink-600">
        {count} tiles salvos. Esta área estará disponível sem internet.
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
      >
        Fechar
      </button>
    </>
  )
}

function TooManyBody({ count, onClose }: { count: number; onClose: () => void }) {
  return (
    <>
      <h3 className="font-display text-lg font-semibold text-forest-900">
        Área muito grande
      </h3>
      <p className="mt-2 text-sm text-ink-600">
        Esta área tem {count} tiles — o limite é {MAX_TILES}. Aproxime o mapa
        ou reduza a área antes de baixar.
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 w-full rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
      >
        Fechar
      </button>
    </>
  )
}

function DownloadIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}
