import { Check } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { gudang, useGudang } from '../data/pakai'
import { type Menu, isiMenu, tambahPilihan } from '../data/pilihan'
import { InputFoto } from './Foto'

type Nilai = string | number | boolean | string[] | null
export type Kolom<V> = {
  kunci: keyof V & string
  label: string | ((v: V) => string)
  tipe?: 'teks' | 'email' | 'angka' | 'rupiah' | 'bulat' | 'tahun' | 'tanggal' | 'pilih' | 'panjang' | 'centang' | 'foto'
  opsi?: readonly (string | { nilai: string; teks: string })[]
  /** Menu yang isinya bisa diubah pengguna. `tetap` selalu ada di urutan pertama. */
  menu?: Menu
  tetap?: readonly { nilai: string; teks: string }[]
  wajib?: boolean
  separuh?: boolean
  bantu?: string | ((v: V) => string)
  tampil?: (v: V) => boolean
}

const ribuan = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 0 })
const tulis = (n: number | null, tipe: string) =>
  n === null ? '' : tipe === 'angka' ? String(n).replace('.', ',') : tipe === 'tahun' ? String(n) : ribuan(n)

/** Kotak angka: titik ribuan muncul saat mengetik, koma untuk pecahan pada tipe "angka". */
export function InputAngka({
  nilai, ubah, tipe, ...sisa
}: {
  nilai: number | null
  ubah: (n: number | null) => void
  tipe: 'angka' | 'rupiah' | 'bulat' | 'tahun'
  id?: string
  required?: boolean
  'aria-describedby'?: string
}) {
  const [teks, setTeks] = useState(() => tulis(nilai, tipe))
  return (
    <span className={tipe === 'rupiah' ? 'bingkai-rp' : undefined}>
      <input
        {...sisa}
        type="text"
        inputMode={tipe === 'angka' ? 'decimal' : 'numeric'}
        autoComplete="off"
        maxLength={tipe === 'tahun' ? 4 : 15}
        value={teks}
        onChange={(e) => {
          if (tipe === 'angka') {
            const bersih = e.target.value.replace(/\./g, ',').replace(/[^\d,]/g, '').replace(/(,\d*),.*/, '$1')
            setTeks(bersih)
            ubah(/\d/.test(bersih) ? Number(bersih.replace(',', '.')) : null)
          } else {
            const digit = e.target.value.replace(/\D/g, '')
            const n = digit ? Number(digit) : null
            setTeks(tulis(n, tipe))
            ubah(n)
          }
        }}
      />
    </span>
  )
}

const BARU = '\u0000baru'

/** Menu pilihan dengan jalan pintas untuk menambah isinya tanpa meninggalkan formulir. */
function PilihMenu({
  menu, tetap = [], nilai, ubah, ...sisa
}: {
  menu: Menu
  tetap?: readonly { nilai: string; teks: string }[]
  nilai: string
  ubah: (n: string) => void
  id: string
  required?: boolean
}) {
  const { data } = useGudang()
  const [tulis, setTulis] = useState<string | null>(null)
  const isi = isiMenu(data, menu)
  const simpan = () => {
    const n = tulis?.trim()
    if (n) {
      const cocok = (x: string) => x.toLowerCase() === n.toLowerCase()
      const ada = tetap.find((t) => cocok(t.teks))?.nilai ?? isi.find(cocok)
      if (!ada) gudang.lakukan(tambahPilihan(data, menu, n))
      ubah(ada ?? n)
    }
    setTulis(null)
  }
  if (tulis !== null)
    return (
      <span className="pilihan-baru">
        <input
          id={sisa.id} type="text" autoFocus autoComplete="off" placeholder="Pilihan baru" value={tulis}
          onChange={(e) => setTulis(e.target.value)}
          onBlur={simpan}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            simpan()
          }}
        />
        <button type="button" className="tombol lembut" aria-label="Simpan pilihan baru" onClick={simpan}><Check aria-hidden /></button>
      </span>
    )
  const dikenal = tetap.some((t) => t.nilai === nilai) || isi.includes(nilai)
  return (
    <select {...sisa} value={nilai} onChange={(e) => (e.target.value === BARU ? setTulis('') : ubah(e.target.value))}>
      {!tetap.length && <option value="">Belum dipilih</option>}
      {tetap.map((t) => <option key={t.nilai} value={t.nilai}>{t.teks}</option>)}
      {/* Nilai yang sudah dihapus dari menu tetap tampil untuk data yang memakainya. */}
      {nilai && !dikenal && <option value={nilai}>{nilai}</option>}
      {isi.map((n) => <option key={n} value={n}>{n}</option>)}
      <option value={BARU}>+ Tambah pilihan baru</option>
    </select>
  )
}

export function Formulir<V extends object>({
  awal, kolom, simpan, hapus, tombol = 'Simpan', ubahan, anak,
}: {
  awal: V
  kolom: Kolom<V>[]
  simpan: (v: V) => void
  hapus?: () => void
  tombol?: string
  /** Menyesuaikan kolom lain ketika satu kolom berubah. */
  ubahan?: (baru: V, kunci: keyof V) => V
  anak?: (v: V) => ReactNode
}) {
  const [v, setV] = useState(awal)
  const [sibuk, setSibuk] = useState(false)
  const dasar = useId()
  const set = (kunci: keyof V, nilai: Nilai) =>
    setV((lama) => {
      const baru = { ...lama, [kunci]: nilai }
      return ubahan ? ubahan(baru, kunci) : baru
    })

  const kirim = (e: FormEvent) => {
    e.preventDefault()
    simpan(
      Object.fromEntries(Object.entries(v).map(([k, n]) => [k, typeof n === 'string' ? n.trim() : n])) as V,
    )
  }

  return (
    <form onSubmit={kirim} className="formulir">
      {kolom
        .filter((k) => !k.tampil || k.tampil(v))
        .map((k) => {
          const id = `${dasar}-${k.kunci}`
          const nilai = v[k.kunci] as Nilai
          const label = typeof k.label === 'string' ? k.label : k.label(v)
          const bantu = typeof k.bantu === 'function' ? k.bantu(v) : k.bantu
          const umum = { id, required: k.wajib, 'aria-describedby': bantu ? id + '-b' : undefined }
          if (k.tipe === 'centang')
            return (
              <label key={k.kunci} className="centang">
                <input type="checkbox" checked={Boolean(nilai)} onChange={(e) => set(k.kunci, e.target.checked)} />
                {label}
              </label>
            )
          if (k.tipe === 'foto')
            return (
              <div key={k.kunci} className="kolom" role="group" aria-label={label}>
                <span className="label">{label}</span>
                <InputFoto
                  nilai={nilai as string[]} sibuk={sibuk} setSibuk={setSibuk}
                  ubah={(f) => setV((lama) => ({ ...lama, [k.kunci]: f(lama[k.kunci] as string[]) }))}
                />
              </div>
            )
          return (
            <div key={k.kunci} className={k.separuh ? 'kolom separuh' : 'kolom'}>
              <label htmlFor={id}>{label}</label>
              {k.menu ? (
                <PilihMenu {...umum} menu={k.menu} tetap={k.tetap} nilai={String(nilai ?? '')} ubah={(n) => set(k.kunci, n)} />
              ) : k.tipe === 'pilih' ? (
                <select {...umum} value={String(nilai ?? '')} onChange={(e) => set(k.kunci, e.target.value)}>
                  {k.opsi!.map((o) => {
                    const { nilai: n, teks } = typeof o === 'string' ? { nilai: o, teks: o } : o
                    return <option key={n} value={n}>{teks}</option>
                  })}
                </select>
              ) : k.tipe === 'panjang' ? (
                <textarea {...umum} rows={2} value={String(nilai ?? '')} onChange={(e) => set(k.kunci, e.target.value)} />
              ) : k.tipe === 'tanggal' ? (
                <input {...umum} type="date" max="2100-12-31" value={String(nilai ?? '')} onChange={(e) => set(k.kunci, e.target.value || null)} />
              ) : k.tipe === 'angka' || k.tipe === 'rupiah' || k.tipe === 'bulat' || k.tipe === 'tahun' ? (
                <InputAngka {...umum} tipe={k.tipe} nilai={nilai as number | null} ubah={(n) => set(k.kunci, n)} />
              ) : (
                <input
                  {...umum}
                  type={k.tipe === 'email' ? 'email' : 'text'}
                  autoComplete="off"
                  pattern={k.wajib ? '.*\\S.*' : undefined}
                  value={String(nilai ?? '')}
                  onChange={(e) => set(k.kunci, e.target.value)}
                />
              )}
              {bantu && <small id={id + '-b'}>{bantu}</small>}
            </div>
          )
        })}
      {anak?.(v)}
      <div className="aksi-form">
        {hapus && <button type="button" className="tombol bahaya" onClick={hapus}>Hapus</button>}
        <button type="submit" className="tombol utama" disabled={sibuk}>{tombol}</button>
      </div>
    </form>
  )
}

/** Nilai unik yang pernah dipakai, untuk saran isian. */
export const unik = (...daftar: string[]) => [...new Set(daftar.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'))
