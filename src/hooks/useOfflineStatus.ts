import { useEffect, useState } from 'react'

export type DownloadState =
  | { status: 'idle' }
  | { status: 'downloading'; done: number; total: number }
  | { status: 'done'; cachedCount: number }

export type OfflineStatus = {
  online: boolean
  download: DownloadState
  setDownload: (s: DownloadState) => void
}

// Tracks navigator.onLine without synchronous setState in effect bodies
// (listeners fire async, so React batch rules are satisfied).
export function useOfflineStatus(): OfflineStatus {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [download, setDownload] = useState<DownloadState>({ status: 'idle' })

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  return { online, download, setDownload }
}
