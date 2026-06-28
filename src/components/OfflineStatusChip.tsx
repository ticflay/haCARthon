import type { DownloadState } from '../hooks/useOfflineStatus'

type Props = {
  online: boolean
  download: DownloadState
}

export function OfflineStatusChip({ online, download }: Props) {
  if (online && download.status !== 'done') {
    return (
      <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-paper-50">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Online
      </span>
    )
  }

  if (download.status === 'downloading') {
    const pct = Math.round((download.done / download.total) * 100)
    return (
      <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-paper-50">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
        Baixando {pct}%
      </span>
    )
  }

  if (download.status === 'done' && download.cachedCount > 0) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-paper-50">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Offline · mapa pronto
      </span>
    )
  }

  // offline, no cached tiles
  return (
    <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-paper-50">
      <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
      Offline · sem mapa
    </span>
  )
}
