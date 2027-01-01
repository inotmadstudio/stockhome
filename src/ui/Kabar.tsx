import { useSyncExternalStore } from 'react'
import type { Aksi } from '../data/gudang'
import { gudang } from '../data/pakai'

type Isi = { teks: string; balik?: Aksi[] } | null
let kini: Isi = null
let jeda: ReturnType<typeof setTimeout> | undefined
const pendengar = new Set<() => void>()

/** Pesan singkat di bawah layar. Isi `balik` untuk menampilkan tombol Urungkan. */
export function kabari(teks: string, balik?: Aksi[]) {
  pasang({ teks, balik })
}
function pasang(isi: Isi) {
  clearTimeout(jeda)
  kini = isi
  pendengar.forEach((f) => f())
  if (isi) jeda = setTimeout(() => pasang(null), isi.balik ? 7000 : 3500)
}

export function Kabar() {
  const isi = useSyncExternalStore(
    (f) => {
      pendengar.add(f)
      return () => void pendengar.delete(f)
    },
    () => kini,
  )
  return (
    <div className="kabar" role="status">
      {isi && (
        <div>
          <span>{isi.teks}</span>
          {isi.balik && (
            <button
              onClick={() => {
                gudang.lakukan(isi.balik!)
                pasang(null)
              }}
            >
              Urungkan
            </button>
          )}
        </div>
      )}
    </div>
  )
}
