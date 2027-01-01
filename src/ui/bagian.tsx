import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { geserBulan, namaBulan } from '../data/hitung'

export function Kosong({ judul, children }: { judul: string; children?: ReactNode }) {
  return (
    <div className="kosong">
      <i className="pegangan" aria-hidden />
      <strong>{judul}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Pilihan<T extends string>({
  label, nilai, ubah, opsi,
}: { label: string; nilai: T; ubah: (n: T) => void; opsi: { nilai: T; teks: string }[] }) {
  return (
    <div className="pilihan" role="group" aria-label={label}>
      {opsi.map((o) => (
        <button key={o.nilai} type="button" aria-pressed={o.nilai === nilai} onClick={() => ubah(o.nilai)}>
          {o.teks}
        </button>
      ))}
    </div>
  )
}

export function GantiBulan({ bulan, ubah, maks }: { bulan: string; ubah: (b: string) => void; maks: string }) {
  return (
    <div className="ganti-bulan">
      <button className="ikon" aria-label="Bulan sebelumnya" onClick={() => ubah(geserBulan(bulan, -1))}>
        <ChevronLeft />
      </button>
      <h2 aria-live="polite">{namaBulan(bulan)}</h2>
      <button className="ikon" aria-label="Bulan berikutnya" disabled={bulan >= maks} onClick={() => ubah(geserBulan(bulan, 1))}>
        <ChevronRight />
      </button>
    </div>
  )
}

export function Cari({ nilai, ubah, label }: { nilai: string; ubah: (s: string) => void; label: string }) {
  return (
    <div className="cari">
      <Search aria-hidden />
      <input type="search" aria-label={label} placeholder={label} value={nilai} onChange={(e) => ubah(e.target.value)} />
    </div>
  )
}
