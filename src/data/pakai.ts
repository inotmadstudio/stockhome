import { useSyncExternalStore } from 'react'
import { RakFoto, laciIndexedDB } from './foto'
import { Gudang } from './gudang'

export const gudang = new Gudang(localStorage)
export const rakFoto = new RakFoto(laciIndexedDB(), localStorage)

let statusLalu = gudang.status
gudang.langganan(() => {
  const { status } = gudang
  if (status === 'tersimpan' && statusLalu !== 'tersimpan') void rakFoto.sinkron(gudang.data)
  statusLalu = status
})

export function useRakFoto() {
  useSyncExternalStore(rakFoto.langganan, rakFoto.potret)
  return rakFoto
}

export function useGudang() {
  useSyncExternalStore(gudang.langganan, gudang.potret)
  return gudang
}

window.addEventListener('storage', (e) => gudang.dariTabLain(e.key))
window.addEventListener('online', () => void gudang.sinkron())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void gudang.sinkron()
})
