import { LogOut, Share2, UserPlus, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { gudang, rakFoto, useGudang } from '../data/pakai'
import { supabase } from '../data/supabase'
import { Formulir } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

type Anggota = { id: string; email: string; pemilik: boolean }
type Undangan = { pemilik: string; email: string }

const PESAN: Record<string, string> = {
  EMAIL_SALAH: 'Alamat email tidak lengkap. Periksa lagi.',
  SUDAH_ANGGOTA: 'Email ini sudah menjadi anggota rumah.',
  TERLALU_BANYAK: 'Terlalu banyak undangan yang belum dijawab. Batalkan sebagian dulu.',
  UNDANGAN_TIDAK_ADA: 'Undangan ini sudah dibatalkan. Minta diundang lagi.',
  SUDAH_BERGABUNG: 'Anda sudah bergabung di rumah lain. Keluar dulu dari rumah itu di Pengaturan.',
  PUNYA_ANGGOTA: 'Rumah Anda masih punya anggota. Keluarkan mereka dulu sebelum bergabung ke rumah lain.',
}
const artikan = (e: { code?: string; message: string }) =>
  PESAN[e.message] ??
  (e.code === 'PGRST202'
    ? 'Database perlu diperbarui. Jalankan isi berkas terbaru supabase/skema.sql di SQL Editor Supabase.'
    : 'Tidak bisa terhubung ke server. Periksa internet, lalu coba lagi.')

/** Undangan dari orang lain untuk akun ini. Muncul di Beranda dan Pengaturan. */
export function UndanganMasuk() {
  const g = useGudang()
  const [daftar, setDaftar] = useState<Undangan[]>([])
  const [sibuk, setSibuk] = useState(false)

  useEffect(() => {
    const muat = async () => {
      if (!supabase || document.visibilityState !== 'visible') return
      const { data } = await supabase.rpc('undangan_masuk')
      if (data) setDaftar(data)
    }
    void muat()
    document.addEventListener('visibilitychange', muat)
    return () => document.removeEventListener('visibilitychange', muat)
  }, [g.pemilikData])

  const terima = async (u: Undangan) => {
    // Semua isian harus sampai ke akun sendiri dulu, karena sesudah ini yang dibuka data rumah bersama.
    await gudang.sinkron()
    if (gudang.belumTerkirim || rakFoto.tertunda) return kabari('Masih ada isian yang belum terkirim. Periksa internet, lalu coba lagi.')
    const { error } = await supabase!.rpc('terima_undangan', { dari: u.pemilik })
    if (error) return kabari(artikan(error))
    setDaftar([])
    await gudang.sinkron()
    kabari('Anda sudah bergabung. Semua data sekarang dipakai bersama.')
  }
  const tolak = async (u: Undangan) => {
    const { error } = await supabase!.rpc('tolak_undangan', { dari: u.pemilik })
    if (error) return kabari(artikan(error))
    setDaftar((d) => d.filter((x) => x.pemilik !== u.pemilik))
  }
  const jalankan = async (f: Promise<unknown>) => {
    setSibuk(true)
    await f
    setSibuk(false)
  }

  return daftar.map((u) => (
    <section key={u.pemilik} className="peringatan kuning undangan">
      <b>{u.email} mengajak Anda berbagi rumah</b>
      <p>Anda akan mengisi data rumah yang sama. Data yang sudah Anda catat sendiri disimpan terpisah dan muncul lagi bila Anda keluar dari rumah itu.</p>
      <div className="tombol-tombol">
        <button className="tombol utama" disabled={sibuk} onClick={() => void jalankan(terima(u))}>Gabung</button>
        <button className="tombol" disabled={sibuk} onClick={() => void jalankan(tolak(u))}>Tolak</button>
      </div>
    </section>
  ))
}

export function Rumah({ akun }: { akun: string }) {
  const g = useGudang()
  const [anggota, setAnggota] = useState<Anggota[] | null>(null)
  const [diundang, setDiundang] = useState<string[]>([])
  const [salah, setSalah] = useState('')
  const [undang, setUndang] = useState(false)
  const [terkirim, setTerkirim] = useState('')
  const [keluarkan, setKeluarkan] = useState<Anggota | null>(null)

  const muat = useCallback(async () => {
    const [a, u] = await Promise.all([supabase!.rpc('daftar_anggota'), supabase!.rpc('daftar_undangan')])
    const error = a.error ?? u.error
    setSalah(error ? artikan(error) : '')
    if (a.data) setAnggota(a.data)
    if (u.data) setDiundang((u.data as { email: string }[]).map((x) => x.email))
  }, [])
  // Dimuat ulang juga ketika anggota bertambah atau akun ini pindah rumah.
  useEffect(() => void muat(), [muat, g.anggota, g.pemilikData])

  const pemilik = g.pemilikData === akun
  const bersama = (anggota?.length ?? 1) > 1

  const kirimUndangan = async (email: string) => {
    const { error } = await supabase!.rpc('undang_anggota', { email_anggota: email })
    if (error) return kabari(artikan(error))
    setUndang(false)
    setTerkirim(email.toLowerCase())
    await muat()
  }
  const batalkan = async (email: string) => {
    const { error } = await supabase!.rpc('batal_undangan', { email_anggota: email })
    if (error) return kabari(artikan(error))
    kabari(`Undangan untuk ${email} dibatalkan`)
    await muat()
  }

  const bagikan = async (email: string) => {
    const url = location.origin + location.pathname
    const text = `Saya mengundang Anda berbagi rumah di StockHome. Masuk atau buat akun dengan email ${email}, lalu ketuk Gabung.`
    try {
      if (navigator.share) await navigator.share({ title: 'StockHome', text, url })
      else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        kabari('Pesan undangan disalin')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') kabari('Pesan tidak bisa dibagikan. Kabari anggota keluarga secara langsung.')
    }
  }

  const lepas = async (a: Anggota) => {
    if (a.id === akun) await gudang.sinkron()
    const { error } = await supabase!.rpc('keluarkan_anggota', { anggota: a.id })
    setKeluarkan(null)
    if (error) return kabari(artikan(error))
    kabari(a.id === akun ? 'Anda sudah keluar dari rumah bersama' : `${a.email} sudah dikeluarkan`)
    await gudang.sinkron()
    await muat()
  }

  return (
    <section>
      <h2>Rumah bersama</h2>
      {salah && <p className="peringatan">{salah}</p>}
      {bersama ? (
        <>
          <p>Belanja, stok, kendaraan, barang, dan gambar dipakai bersama. Semua anggota bisa mengisi dan mengubahnya.</p>
          <ul className="daftar">
            {anggota!.map((a) => (
              <li key={a.id} className="baris">
                <span className="isi"><b>{a.email}</b><small>{[a.pemilik && 'Pemilik rumah', a.id === akun && 'Anda'].filter(Boolean).join(' · ') || 'Anggota'}</small></span>
                {pemilik && a.id !== akun && <button className="isi-harga" onClick={() => setKeluarkan(a)}>Keluarkan</button>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Ajak keluarga mengisi data yang sama dari akun masing-masing.</p>
      )}
      {pemilik && diundang.length > 0 && (
        <>
          <h3>Menunggu jawaban</h3>
          <ul className="daftar">
            {diundang.map((e) => (
              <li key={e} className="baris">
                <span className="isi"><b>{e}</b><small>Undangan muncul saat email ini masuk ke StockHome</small></span>
                <button className="ikon" onClick={() => void bagikan(e)} aria-label={`Kabari ${e}`}><Share2 /></button>
                <button className="ikon" onClick={() => void batalkan(e)} aria-label={`Batalkan undangan ${e}`}><X /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="tombol-tombol">
        {pemilik && <button className="tombol lembut" onClick={() => setUndang(true)}><UserPlus aria-hidden /> Undang anggota</button>}
        {!pemilik && anggota && (
          <button className="tombol lembut" onClick={() => setKeluarkan(anggota.find((a) => a.id === akun) ?? null)}>
            <LogOut aria-hidden /> Keluar dari rumah ini
          </button>
        )}
      </div>

      {undang && (
        <Lembar judul="Undang anggota" tutup={() => setUndang(false)}>
          <Formulir
            awal={{ email: '' }}
            kolom={[{ kunci: 'email', label: 'Email anggota keluarga', tipe: 'email', wajib: true }]}
            anak={() => <p className="redup">Setelah bergabung, orang ini bisa membuka dan mengubah semua data rumah.</p>}
            tombol="Undang"
            simpan={(v) => void kirimUndangan(v.email)}
          />
        </Lembar>
      )}
      {terkirim && (
        <Lembar judul="Undangan dibuat" tutup={() => setTerkirim('')}>
          <div className="formulir">
            <p>Undangan muncul di StockHome saat <b>{terkirim}</b> masuk dengan email itu. StockHome tidak mengirim email, jadi kabari orangnya.</p>
            <button className="tombol utama" onClick={() => void bagikan(terkirim)}><Share2 aria-hidden /> Kabari lewat WhatsApp atau lainnya</button>
          </div>
        </Lembar>
      )}
      {keluarkan && (
        <Lembar judul={keluarkan.id === akun ? 'Keluar dari rumah ini?' : `Keluarkan ${keluarkan.email}?`} tutup={() => setKeluarkan(null)}>
          <p>
            {keluarkan.id === akun
              ? 'Anda tidak bisa lagi membuka data rumah ini. Data milik Anda sendiri akan muncul kembali.'
              : 'Akun ini tidak bisa lagi membuka data rumah. Isian yang pernah dibuatnya tetap ada.'}
          </p>
          <div className="aksi-form">
            <button className="tombol bahaya" onClick={() => void lepas(keluarkan)}>{keluarkan.id === akun ? 'Keluar' : 'Keluarkan'}</button>
            <button className="tombol utama" onClick={() => setKeluarkan(null)}>Batal</button>
          </div>
        </Lembar>
      )}
    </section>
  )
}
