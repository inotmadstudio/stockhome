import { useSyncExternalStore } from 'react'
import { Gudang } from './gudang'

export const gudang = new Gudang(localStorage)

export function useGudang() {
  useSyncExternalStore(gudang.langganan, gudang.potret)
  return gudang
}

window.addEventListener('storage', (e) => gudang.dariTabLain(e.key))
window.addEventListener('online', () => void gudang.sinkron())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void gudang.sinkron()
})
