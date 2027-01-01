import { Camera, ImageOff, X } from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { kecilkan } from '../data/foto'
import { rakFoto } from '../data/pakai'
import { kabari } from './Kabar'
import { Lembar } from './Lembar'

/** Menampilkan satu foto. Foto baru dimuat ketika mendekati layar, supaya hemat kuota. */
export function Foto({ id, alt, className = 'foto', besar = false }: { id: string; alt: string; className?: string; besar?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [alamat, setAlamat] = useState('')
  const [gagal, setGagal] = useState(false)
  useEffect(() => {
    let url = ''
    let batal = false
    const pengamat = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        pengamat.disconnect()
        ;(besar ? rakFoto.ambil(id) : rakFoto.ambilKecil(id)).then(
          (b) => {
            if (batal) return
            if (!b) return setGagal(true)
            url = URL.createObjectURL(b)
            setAlamat(url)
          },
          () => batal || setGagal(true),
        )
      },
      { rootMargin: '300px' },
    )
    pengamat.observe(ref.current!)
    return () => {
      batal = true
      pengamat.disconnect()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, besar])
  return (
    <span className={className} ref={ref}>
      {alamat ? <img src={alamat} alt={alt} /> : gagal && <ImageOff role="img" aria-label="Foto belum tersedia di perangkat ini" />}
    </span>
  )
}

/** Gambar barang di dalam daftar: ketuk untuk memperbesar, atau untuk menambah bila belum ada. */
export function FotoBaris({ foto, nama, tambah }: { foto: string[]; nama: string; tambah: (id: string) => void }) {
  const [buka, setBuka] = useState(false)
  const [sibuk, setSibuk] = useState(false)
  if (!foto.length)
    return (
      <label className="foto foto-daftar tanpa" aria-busy={sibuk}>
        <Camera aria-hidden />
        <input
          type="file" accept="image/*" className="tersembunyi" disabled={sibuk} aria-label={`Tambah gambar ${nama}`}
          onChange={async (e) => {
            const berkas = e.target.files?.[0]
            e.target.value = ''
            if (!berkas) return
            setSibuk(true)
            try {
              tambah(await rakFoto.simpan(await kecilkan(berkas)))
            } catch (err) {
              console.warn('Foto tidak bisa dipakai.', err)
              kabari(FOTO_RUSAK)
            }
            setSibuk(false)
          }}
        />
      </label>
    )
  return (
    <>
      <button type="button" className="tombol-foto" onClick={() => setBuka(true)} aria-label={`Lihat gambar ${nama}`}>
        <Foto id={foto[0]} alt="" className="foto foto-daftar" />
      </button>
      {buka && (
        <Lembar judul={nama} tutup={() => setBuka(false)}>
          <div className="deret-foto">
            {foto.map((id, i) => <Foto key={id} id={id} alt={`${nama}, gambar ${i + 1}`} className="foto-besar" besar />)}
          </div>
        </Lembar>
      )}
    </>
  )
}

const FOTO_RUSAK = 'Foto tidak bisa dibuka. Coba pilih foto JPG atau PNG.'
const FOTO_MAKS = 4

export function InputFoto({
  nilai, ubah, sibuk, setSibuk,
}: {
  nilai: string[]
  ubah: (f: (lama: string[]) => string[]) => void
  sibuk: boolean
  setSibuk: (s: boolean) => void
}) {
  const [besar, setBesar] = useState<string | null>(null)

  const pilih = async (e: ChangeEvent<HTMLInputElement>) => {
    const berkas = [...(e.target.files ?? [])]
    e.target.value = ''
    const muat = berkas.slice(0, FOTO_MAKS - nilai.length)
    if (!muat.length) return
    setSibuk(true)
    let rusak = 0
    for (const b of muat) {
      try {
        const id = await rakFoto.simpan(await kecilkan(b))
        ubah((lama) => [...lama, id])
      } catch (err) {
        console.warn('Foto tidak bisa dipakai.', err)
        rusak++
      }
    }
    setSibuk(false)
    if (rusak) kabari(FOTO_RUSAK)
    else if (berkas.length > muat.length) kabari(`Paling banyak ${FOTO_MAKS} foto untuk satu data.`)
  }

  return (
    <div className="input-foto">
      {nilai.map((id, i) => (
        <div key={id}>
          <button type="button" onClick={() => setBesar(id)} aria-label={`Lihat foto ${i + 1}`}><Foto id={id} alt={`Foto ${i + 1}`} /></button>
          <button type="button" className="buang" onClick={() => ubah((lama) => lama.filter((x) => x !== id))} aria-label={`Hapus foto ${i + 1}`}>
            <X />
          </button>
        </div>
      ))}
      {nilai.length < FOTO_MAKS && (
        <label className="tambah-foto">
          <Camera aria-hidden />
          {sibuk ? 'Memproses' : 'Tambah foto'}
          <input type="file" accept="image/*" multiple className="tersembunyi" disabled={sibuk} onChange={(e) => void pilih(e)} />
        </label>
      )}
      {besar && (
        <Lembar judul="Foto" tutup={() => setBesar(null)}>
          <Foto id={besar} alt="Foto ukuran penuh" className="foto-besar" besar />
        </Lembar>
      )}
    </div>
  )
}
