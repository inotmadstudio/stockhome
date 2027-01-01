import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { InputFoto } from './Foto'

type Nilai = string | number | boolean | string[] | null
export type Kolom<V> = {
  kunci: keyof V & string
  label: string | ((v: V) => string)
  tipe?: 'teks' | 'angka' | 'rupiah' | 'bulat' | 'tahun' | 'tanggal' | 'pilih' | 'panjang' | 'centang' | 'foto'
  opsi?: readonly (string | { nilai: string; teks: string })[]
  saran?: string[]
  wajib?: boolean
  separuh?: boolean
  bantu?: string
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
          const umum = { id, required: k.wajib, 'aria-describedby': k.bantu ? id + '-b' : undefined }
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
              {k.tipe === 'pilih' ? (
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
                <>
                  <input
                    {...umum}
                    type="text"
                    autoComplete="off"
                    pattern={k.wajib ? '.*\\S.*' : undefined}
                    list={k.saran?.length ? id + '-s' : undefined}
                    value={String(nilai ?? '')}
                    onChange={(e) => set(k.kunci, e.target.value)}
                  />
                  {k.saran?.length ? (
                    <datalist id={id + '-s'}>{k.saran.map((s) => <option key={s} value={s} />)}</datalist>
                  ) : null}
                </>
              )}
              {k.bantu && <small id={id + '-b'}>{k.bantu}</small>}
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
