import { useSyncExternalStore } from 'react'
import type { Balik } from '../data/gudang'
import { gudang } from '../data/pakai'

type Isi = { teks: string; balik?: Balik } | null
let kini: Isi = null
let jeda: ReturnType<typeof setTimeout> | undefined
const pendengar = new Set<() => void>()

/** Pesan singkat di bawah layar. Isi `balik` untuk menampilkan tombol Urungkan. */
export function kabari(teks: string, balik?: Balik | null) {
  pasang({ teks, balik: balik ?? undefined })
}
function pasang(isi: Isi) {
  clearTimeout(jeda)
  kini = isi
  pendengar.forEach((f) => f())
  if (isi) jeda = setTimeout(() => pasang(null), isi.balik || isi.teks.length > 70 ? 7000 : 3500)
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
                gudang.urungkan(isi.balik!)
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

export const SUDAH_DICENTANG = (nama: string) => 
  `${nama} juga sudah dibeli anggota lain. Keduanya dicatat. Bila ternyata sama, hilangkan satu centangnya.`
gudang.saatGanda = (nama) => kabari(SUDAH_DICENTANG(nama))
