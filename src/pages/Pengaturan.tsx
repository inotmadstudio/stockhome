import { Download, FileSpreadsheet, ListChecks, LogOut, RefreshCw, Trash2, Upload } from 'lucide-react'
import { type ChangeEvent, useState } from 'react'
import { dataLama } from '../data/bersih'
import { bacaCadangan, buatCadangan } from '../data/gudang'
import { hariIni } from '../data/hitung'
import { gudang, useGudang, useRakFoto } from '../data/pakai'
import { lupakanAkun } from '../data/sesi'
import { supabase } from '../data/supabase'
import { Kosong } from '../ui/bagian'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'
import { Rumah, UndanganMasuk } from './Rumah'

function unduh(isi: Blob, akhiran: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(isi)
  a.download = `stockhome-${hariIni()}.${akhiran}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

const STATUS = {
  lokal: 'Data hanya tersimpan di perangkat ini.',
  tersimpan: 'Semua data sudah tersimpan di akun.',
  mengirim: 'Sedang menyamakan data.',
  tertunda: 'Ada perubahan yang belum terkirim. Data tetap aman di perangkat ini.',
}

/** Tabel atau kolom yang dibutuhkan aplikasi belum ada di database. */
const SKEMA_LAMA = ['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703']

export function Pengaturan({ akun }: { akun?: { id: string; email: string } }) {
  const g = useGudang()
  const foto = useRakFoto()
  const tertunda = g.belumTerkirim + foto.tertunda
  const [bersih, setBersih] = useState(false)
  const [tanyaKeluar, setTanyaKeluar] = useState(false)

  const excel = async () => {
    try {
      const { buatExcel } = await import('../data/excel')
      unduh(await buatExcel(g.data), 'xlsx')
    } catch (e) {
      console.error(e)
      kabari('Berkas Excel gagal dibuat. Coba lagi.')
    }
  }

  const pulihkan = async (e: ChangeEvent<HTMLInputElement>) => {
    const berkas = e.target.files?.[0]
    e.target.value = ''
    if (!berkas) return
    try {
      const aksi = bacaCadangan(await berkas.text())
      kabari(`${aksi.length} data dipulihkan`, gudang.lakukan(aksi, true))
    } catch {
      kabari('Berkas ini bukan cadangan StockHome. Pilih berkas .json yang diunduh dari sini.')
    }
  }

  const keluar = async () => {
    // Hanya perangkat ini; perangkat lain tetap masuk.
    const { pemilikData } = gudang
    const { error } = await supabase!.auth.signOut({ scope: 'local' })
    if (error) kabari('Belum bisa keluar. Periksa internet, lalu coba lagi.')
    else if (akun) await lupakanAkun(akun.id, pemilikData)
  }

  return (
    <div className="sempit">
      <h1>Pengaturan</h1>
      <section>
        <h2>{akun ? 'Akun' : 'Penyimpanan'}</h2>
        {akun && <p><b>{akun.email}</b></p>}
        <p>{STATUS[g.status]}</p>
        {foto.tertunda > 0 && <p>{foto.tertunda} foto {foto.gagal ? 'belum terkirim. Foto tetap aman di perangkat ini.' : 'sedang dikirim.'}</p>}
        {SKEMA_LAMA.includes(g.galat) && (
          <p className="peringatan">Database perlu diperbarui. Jalankan isi berkas terbaru supabase/skema.sql di SQL Editor Supabase, lalu samakan lagi.</p>
        )}
        {!supabase && <p className="redup">Data akan hilang bila riwayat browser dihapus, jadi unduh cadangan secara berkala.</p>}
        {supabase && (
          <div className="tombol-tombol">
            <button className="tombol lembut" disabled={g.status === 'mengirim'} onClick={() => void gudang.sinkron()}>
              <RefreshCw aria-hidden /> Samakan sekarang
            </button>
            <button className="tombol lembut" onClick={() => (tertunda ? setTanyaKeluar(true) : void keluar())}>
              <LogOut aria-hidden /> Keluar
            </button>
          </div>
        )}
      </section>
      {akun && <><UndanganMasuk /><Rumah akun={akun.id} /></>}
      <section>
        <h2>Menu pilihan</h2>
        <p>Ubah isi menu kategori, satuan, lokasi, dan lainnya.</p>
        <div className="tombol-tombol">
          <a className="tombol lembut" href="#/pengaturan/pilihan"><ListChecks aria-hidden /> Atur menu pilihan</a>
        </div>
      </section>
      <section>
        <h2>Salinan data</h2>
        <p>Simpan berkasnya ke Google Drive. Excel untuk dibaca, cadangan untuk dipulihkan ke aplikasi ini. Foto tidak ikut di kedua berkas.</p>
        <div className="tombol-tombol">
          <button className="tombol lembut" onClick={() => void excel()}><FileSpreadsheet aria-hidden /> Unduh Excel</button>
          <button className="tombol lembut" onClick={() => unduh(new Blob([buatCadangan(g.data)], { type: 'application/json' }), 'json')}>
            <Download aria-hidden /> Unduh cadangan
          </button>
          <label className="tombol lembut">
            <Upload aria-hidden /> Pulihkan cadangan
            <input type="file" accept=".json,application/json" className="tersembunyi" onChange={(e) => void pulihkan(e)} />
          </label>
        </div>
      </section>
      <section>
        <h2>Data yang tidak dipakai</h2>
        <p>Satu data bisa dihapus dengan mengetuknya, lalu pilih Hapus. Untuk menghapus banyak data lama sekaligus, pakai tombol ini.</p>
        <div className="tombol-tombol">
          <button className="tombol lembut" onClick={() => setBersih(true)}><Trash2 aria-hidden /> Pilih data lama</button>
        </div>
      </section>
      <section>
        <h2>Pasang di HP</h2>
        <p><b>Android:</b> buka menu Chrome, lalu pilih Tambahkan ke layar utama.</p>
        <p><b>iPhone:</b> buka di Safari, ketuk Bagikan, lalu pilih Tambah ke Layar Utama.</p>
      </section>
      {bersih && <Bersihkan tutup={() => setBersih(false)} />}
      {tanyaKeluar && (
        <Lembar judul="Keluar sekarang?" tutup={() => setTanyaKeluar(false)}>
          <p>{tertunda} perubahan atau foto belum terkirim ke akun dan akan hilang bila Anda keluar.</p>
          <div className="aksi-form">
            <button className="tombol bahaya" onClick={() => void keluar()}>Tetap keluar</button>
            <button className="tombol utama" onClick={() => setTanyaKeluar(false)}>Jangan keluar</button>
          </div>
        </Lembar>
      )}
    </div>
  )
}

function Bersihkan({ tutup }: { tutup: () => void }) {
  const { data } = useGudang()
  const [pilih, setPilih] = useState<string[]>([])
  const kelompok = dataLama(data, hariIni())
  const aksi = kelompok.filter((k) => pilih.includes(k.kunci)).flatMap((k) => k.aksi)
  return (
    <Lembar judul="Hapus data lama" tutup={tutup}>
      {kelompok.length ? (
        <div className="formulir">
          <p className="redup">Data terhapus dari semua perangkat. Unduh cadangan dulu bila masih ragu.</p>
          <ul className="daftar">
            {kelompok.map((k) => (
              <li key={k.kunci}>
                <label className="baris">
                  <input
                    type="checkbox" className="cek" checked={pilih.includes(k.kunci)}
                    onChange={(e) => setPilih(e.target.checked ? [...pilih, k.kunci] : pilih.filter((x) => x !== k.kunci))}
                  />
                  <span className="isi"><b>{k.judul}</b><small>{k.ket}</small></span>
                  <span className="nilai">{k.aksi.length} data</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="aksi-form">
            <button
              className="tombol bahaya lebar" disabled={!aksi.length}
              onClick={() => {
                kabari(`${aksi.length} data dihapus`, gudang.lakukan(aksi))
                tutup()
              }}
            >
              Hapus {aksi.length} data
            </button>
          </div>
        </div>
      ) : (
        <Kosong judul="Tidak ada data lama">Semua data masih baru atau masih dipakai.</Kosong>
      )}
    </Lembar>
  )
}
