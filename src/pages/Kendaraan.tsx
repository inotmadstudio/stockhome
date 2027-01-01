import { ArrowLeft, Motorbike, Car, Fuel, Pencil, Plus, ReceiptText, Truck, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { Aksi } from '../data/gudang'
import { angka, biayaTahun, hariIni, pengingat, rupiah, tambahTahun, tanggal } from '../data/hitung'
import { type Catatan, type Kendaraan, baru } from '../data/model'
import { gudang, useGudang } from '../data/pakai'
import { Kosong } from '../ui/bagian'
import { Foto } from '../ui/Foto'
import { Formulir, type Kolom } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

const IKON: Record<string, typeof Motorbike> = { Motor: Motorbike, Mobil: Car }
const TIPE = [
  { nilai: 'servis', teks: 'Servis' },
  { nilai: 'bbm', teks: 'Isi BBM' },
  { nilai: 'pajak', teks: 'Pajak tahunan' },
  { nilai: 'stnk', teks: 'STNK 5 tahunan' },
  { nilai: 'lainnya', teks: 'Biaya lain' },
]
const namaTipe = (t: string) => TIPE.find((x) => x.nilai === t)?.teks ?? (t || 'Biaya lain')

export function HalamanKendaraan() {
  const { data } = useGudang()
  const [tambah, setTambah] = useState(false)
  const kini = hariIni()
  const daftar = [...data.kendaraan].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  return (
    <>
      <div className="kepala">
        <h1>Kendaraan</h1>
        <button className="tombol utama" onClick={() => setTambah(true)}><Plus aria-hidden /> Tambah</button>
      </div>
      {!daftar.length && (
        <Kosong judul="Belum ada kendaraan">
          Tambahkan motor atau mobil untuk mencatat servis, BBM, dan jatuh tempo pajaknya.
        </Kosong>
      )}
      <ul className="kisi">
        {daftar.map((k) => {
          const Ikon = IKON[k.jenis] ?? Truck
          const ingat = pengingat([k], kini)
          return (
            <li key={k.id}>
              <a href={`#/kendaraan/${k.id}`} className="kartu">
                <span className="judul-kartu">
                  {k.foto.length ? <Foto id={k.foto[0]} alt="" /> : <Ikon aria-hidden />}
                  <span><b>{k.nama}</b><small>{[k.plat, k.tahun].filter(Boolean).join(' · ') || k.jenis}</small></span>
                </span>
                {ingat.map((p) => <mark key={p.judul + p.ket} className={p.lewat ? 'merah' : undefined}>{p.judul}: {p.ket}</mark>)}
                <span className="jumlah">
                  <span>Biaya {kini.slice(0, 4)}</span>
                  <b>{rupiah(biayaTahun(data.catatan_kendaraan.filter((c) => c.kendaraan_id === k.id), kini.slice(0, 4)))}</b>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      {tambah && <FormKendaraan k={null} tutup={() => setTambah(false)} />}
    </>
  )
}

export function DetailKendaraan({ id }: { id: string }) {
  const { data } = useGudang()
  const [edit, setEdit] = useState(false)
  const [catat, setCatat] = useState<Catatan | 'baru' | null>(null)
  const k = data.kendaraan.find((x) => x.id === id)
  const kembali = <a href="#/kendaraan" className="kembali"><ArrowLeft aria-hidden /> Semua kendaraan</a>
  if (!k) return <>{kembali}<Kosong judul="Kendaraan ini tidak ditemukan">Mungkin sudah dihapus.</Kosong></>

  const catatan = data.catatan_kendaraan
    .filter((c) => c.kendaraan_id === id)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.dibuat.localeCompare(a.dibuat))
  const kini = hariIni()
  const ingat = pengingat([k], kini)
  const tgl = (t: string | null) => (t ? tanggal(t) : 'Belum diisi')
  const servis = [k.servis_berikutnya && tanggal(k.servis_berikutnya), k.servis_km !== null && `${angka(k.servis_km)} km`].filter(Boolean).join(' atau ')

  return (
    <>
      {kembali}
      <div className="kepala">
        <div>
          <h1>{k.nama}</h1>
          <p className="redup">{[k.jenis, k.plat, k.tahun].filter(Boolean).join(' · ')}</p>
        </div>
        <button className="tombol lembut" onClick={() => setEdit(true)}><Pencil aria-hidden /> Ubah</button>
      </div>
      {ingat.map((p) => <p key={p.judul + p.ket} className={p.lewat ? 'peringatan' : 'peringatan kuning'}><b>{p.judul}</b> {p.ket}</p>)}
      <div className="dua-lajur">
        <section>
          <h2>Jadwal</h2>
          <dl className="rincian">
            <div><dt>Pajak tahunan</dt><dd>{tgl(k.pajak_berikutnya)}</dd></div>
            <div><dt>STNK 5 tahunan</dt><dd>{tgl(k.stnk_berikutnya)}</dd></div>
            <div><dt>Servis berikutnya</dt><dd>{servis || 'Belum diisi'}</dd></div>
            <div><dt>Kilometer</dt><dd>{k.km === null ? 'Belum diisi' : `${angka(k.km)} km`}</dd></div>
          </dl>
        </section>
        <section>
          <div className="kepala">
            <h2>Catatan</h2>
            <button className="tombol utama" onClick={() => setCatat('baru')}><Plus aria-hidden /> Catat</button>
          </div>
          <p className="jumlah besar"><span>Biaya {kini.slice(0, 4)}</span><b>{rupiah(biayaTahun(catatan, kini.slice(0, 4)))}</b></p>
          {catatan.length ? (
            <ul className="daftar">
              {catatan.map((c) => {
                const Ikon = c.tipe === 'bbm' ? Fuel : c.tipe === 'servis' ? Wrench : ReceiptText
                return (
                  <li key={c.id} className="baris">
                    <Ikon aria-hidden />
                    <button className="isi" onClick={() => setCatat(c)}>
                      <b>{namaTipe(c.tipe)}</b>
                      <small>{[tanggal(c.tanggal), c.liter !== null && `${angka(c.liter)} liter`, c.km !== null && `${angka(c.km)} km`, c.keterangan].filter(Boolean).join(' · ')}</small>
                    </button>
                    {c.biaya !== null && <span className="nilai">{rupiah(c.biaya)}</span>}
                  </li>
                )
              })}
            </ul>
          ) : (
            <Kosong judul="Belum ada catatan">Catat servis, isi BBM, atau pembayaran pajak di sini.</Kosong>
          )}
        </section>
      </div>
      {edit && <FormKendaraan k={k} tutup={() => setEdit(false)} />}
      {catat && <FormCatatan k={k} c={catat === 'baru' ? null : catat} tutup={() => setCatat(null)} />}
    </>
  )
}

function FormKendaraan({ k, tutup }: { k: Kendaraan | null; tutup: () => void }) {
  const { data } = useGudang()
  const kolom: Kolom<Kendaraan>[] = [
    { kunci: 'foto', label: 'Gambar kendaraan', tipe: 'foto' },
    { kunci: 'nama', label: 'Nama kendaraan', wajib: true, bantu: 'Misalnya Beat Ayah atau Avanza' },
    { kunci: 'jenis', label: 'Jenis', menu: 'jenis_kendaraan', separuh: true },
    { kunci: 'plat', label: 'Nomor polisi', separuh: true },
    { kunci: 'tahun', label: 'Tahun', tipe: 'tahun', separuh: true },
    { kunci: 'km', label: 'Kilometer sekarang', tipe: 'bulat', separuh: true },
    { kunci: 'pajak_berikutnya', label: 'Jatuh tempo pajak tahunan', tipe: 'tanggal' },
    { kunci: 'stnk_berikutnya', label: 'Jatuh tempo STNK 5 tahunan', tipe: 'tanggal' },
    { kunci: 'servis_berikutnya', label: 'Tanggal servis lagi', tipe: 'tanggal', separuh: true },
    { kunci: 'servis_km', label: 'Atau di kilometer', tipe: 'bulat', separuh: true },
  ]
  return (
    <Lembar judul={k ? 'Ubah kendaraan' : 'Tambah kendaraan'} tutup={tutup}>
      <Formulir
        awal={k ?? baru('kendaraan', { jenis: 'Motor' })}
        kolom={kolom}
        simpan={(v) => {
          gudang.lakukan([{ tabel: 'kendaraan', dari: k ?? undefined, simpan: { ...v, plat: v.plat.toUpperCase() } }])
          tutup()
        }}
        hapus={k ? () => {
          const aksi: Aksi[] = data.catatan_kendaraan
            .filter((c) => c.kendaraan_id === k.id)
            .map((c) => ({ tabel: 'catatan_kendaraan', hapus: c.id }))
          kabari(`${k.nama} dan catatannya dihapus`, gudang.lakukan([...aksi, { tabel: 'kendaraan', hapus: k.id }]))
          tutup()
          location.hash = '#/kendaraan'
        } : undefined}
      />
    </Lembar>
  )
}

function FormCatatan({ k, c, tutup }: { k: Kendaraan; c: Catatan | null; tutup: () => void }) {
  type V = Catatan & Pick<Kendaraan, 'pajak_berikutnya' | 'stnk_berikutnya' | 'servis_berikutnya' | 'servis_km'>
  // Jadwal berikutnya hanya diatur saat mencatat baru, supaya mengoreksi catatan lama tidak menggeser jadwal.
  const jadwal = (...tipe: string[]) => (v: V) => !c && tipe.includes(v.tipe)
  const kolom: Kolom<V>[] = [
    { kunci: 'tipe', label: 'Jenis catatan', menu: 'tipe_catatan', tetap: TIPE },
    { kunci: 'tanggal', label: 'Tanggal', tipe: 'tanggal', wajib: true, separuh: true },
    { kunci: 'biaya', label: 'Biaya', tipe: 'rupiah', separuh: true, bantu: 'Boleh diisi nanti' },
    { kunci: 'km', label: 'Kilometer', tipe: 'bulat', separuh: true },
    { kunci: 'liter', label: 'Liter', tipe: 'angka', separuh: true, tampil: (v) => v.tipe === 'bbm' },
    { kunci: 'keterangan', label: 'Keterangan', tipe: 'panjang' },
    { kunci: 'pajak_berikutnya', label: 'Pajak tahunan berikutnya', tipe: 'tanggal', tampil: jadwal('pajak', 'stnk') },
    { kunci: 'stnk_berikutnya', label: 'STNK 5 tahunan berikutnya', tipe: 'tanggal', tampil: jadwal('stnk') },
    { kunci: 'servis_berikutnya', label: 'Tanggal servis lagi', tipe: 'tanggal', separuh: true, tampil: jadwal('servis') },
    { kunci: 'servis_km', label: 'Atau di kilometer', tipe: 'bulat', separuh: true, tampil: jadwal('servis') },
  ]
  const isiJadwal = (v: V): V => ({
    ...v,
    pajak_berikutnya: v.tipe === 'pajak' || v.tipe === 'stnk' ? tambahTahun(k.pajak_berikutnya ?? v.tanggal, 1) : k.pajak_berikutnya,
    stnk_berikutnya: v.tipe === 'stnk' ? tambahTahun(k.stnk_berikutnya ?? v.tanggal, 5) : k.stnk_berikutnya,
    servis_berikutnya: v.tipe === 'servis' ? null : k.servis_berikutnya,
    servis_km: v.tipe === 'servis' ? null : k.servis_km,
  })
  const awal = c ?? baru('catatan_kendaraan', { kendaraan_id: k.id, tipe: 'servis', tanggal: hariIni() })
  return (
    <Lembar judul={c ? 'Ubah catatan' : `Catat untuk ${k.nama}`} tutup={tutup}>
      <Formulir<V>
        awal={isiJadwal({ ...awal, pajak_berikutnya: null, stnk_berikutnya: null, servis_berikutnya: null, servis_km: null })}
        kolom={kolom}
        ubahan={(v, kunci) => (kunci === 'tipe' ? isiJadwal(v) : v)}
        simpan={({ pajak_berikutnya, stnk_berikutnya, servis_berikutnya, servis_km, ...isi }) => {
          if (isi.tipe !== 'bbm') isi.liter = null
          const km = isi.km === null ? k.km : Math.max(isi.km, k.km ?? 0)
          const aksi: Aksi[] = [{ tabel: 'catatan_kendaraan', dari: c ?? undefined, simpan: isi }]
          if (!c) aksi.push({ tabel: 'kendaraan', dari: k, simpan: { ...k, km, pajak_berikutnya, stnk_berikutnya, servis_berikutnya, servis_km } })
          gudang.lakukan(aksi)
          tutup()
        }}
        hapus={c ? () => {
          kabari('Catatan dihapus', gudang.lakukan([{ tabel: 'catatan_kendaraan', hapus: c.id }]))
          tutup()
        } : undefined}
      />
    </Lembar>
  )
}
