import { Plus } from 'lucide-react'
import { useState } from 'react'
import { cocok, hariIni, ringkasBarang, rupiah, tanggal } from '../data/hitung'
import { type Barang, baru } from '../data/model'
import { gudang, useGudang } from '../data/pakai'
import { Cari, Kosong, Pilihan } from '../ui/bagian'
import { Foto } from '../ui/Foto'
import { Formulir, type Kolom, unik } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

const KATEGORI = ['Elektronik', 'Perabot', 'Peralatan dapur', 'Perkakas', 'Hobi', 'Mainan', 'Pakaian', 'Perhiasan']
const LOKASI = ['Ruang tamu', 'Ruang keluarga', 'Kamar utama', 'Kamar anak', 'Dapur', 'Garasi', 'Gudang']

export function HalamanBarang() {
  const { data } = useGudang()
  const [status, setStatus] = useState<'dimiliki' | 'terjual'>('dimiliki')
  const [cari, setCari] = useState('')
  const [edit, setEdit] = useState<Barang | 'baru' | null>(null)
  const r = ringkasBarang(data.barang)
  const tanpaBeli = data.barang.filter((b) => (b.status === 'terjual') === (status === 'terjual') && b.harga_beli === null).length
  const daftar = data.barang
    .filter((b) => (b.status === 'terjual') === (status === 'terjual') && cocok(cari, b.nama, b.kategori, b.lokasi, b.catatan))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))

  return (
    <>
      <div className="kepala">
        <h1>Barang rumah</h1>
        <button className="tombol utama" onClick={() => setEdit('baru')}><Plus aria-hidden /> Tambah</button>
      </div>
      {!data.barang.length ? (
        <Kosong judul="Belum ada barang">
          Catat barang beserta harga belinya. Isi perkiraan harga jual bila suatu saat ingin dijual.
        </Kosong>
      ) : (
        <>
          <Pilihan
            label="Status barang" nilai={status} ubah={setStatus}
            opsi={[
              { nilai: 'dimiliki', teks: `Dimiliki (${r.jumlahDimiliki})` },
              { nilai: 'terjual', teks: `Terjual (${r.jumlahTerjual})` },
            ]}
          />
          <dl className="angka-angka">
            {status === 'dimiliki' ? (
              <>
                <div><dt>Total harga beli</dt><dd>{rupiah(r.beli)}</dd></div>
                <div><dt>Perkiraan harga jual</dt><dd>{rupiah(r.jual)}</dd></div>
              </>
            ) : (
              <>
                <div><dt>Hasil penjualan</dt><dd>{rupiah(r.hasilJual)}</dd></div>
                <div><dt>{r.selisih < 0 ? 'Turun dari harga beli' : 'Lebih dari harga beli'}</dt><dd>{rupiah(Math.abs(r.selisih))}</dd></div>
              </>
            )}
          </dl>
          {tanpaBeli > 0 && <p className="redup">{tanpaBeli} barang belum ada harga belinya dan belum masuk hitungan. Ketuk barangnya untuk mengisi.</p>}
          {data.barang.length > 5 && <Cari nilai={cari} ubah={setCari} label="Cari nama, kategori, atau lokasi" />}
          {daftar.length ? (
            <ul className="daftar dua-kolom">
              {daftar.map((b) => (
                <li key={b.id}>
                  <button className="baris" onClick={() => setEdit(b)}>
                    {b.foto.length > 0 && <Foto id={b.foto[0]} alt="" />}
                    <span className="isi">
                      <b>{b.nama}</b>
                      <small>
                        {[b.kategori, b.status === 'terjual' ? b.tanggal_jual && `terjual ${tanggal(b.tanggal_jual)}` : b.lokasi].filter(Boolean).join(' · ') || 'Tanpa kategori'}
                      </small>
                    </span>
                    <span className="harga">
                      <span><small>Beli</small> {b.harga_beli === null ? <i>belum diisi</i> : rupiah(b.harga_beli)}</span>
                      <span><small>Jual</small> {b.harga_jual === null ? <i>belum diisi</i> : rupiah(b.harga_jual)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Kosong judul={cari ? `Tidak ada barang yang cocok dengan "${cari}"` : status === 'terjual' ? 'Belum ada barang yang terjual' : 'Semua barang sudah terjual'} />
          )}
        </>
      )}
      {edit && <FormBarang b={edit === 'baru' ? null : edit} tutup={() => setEdit(null)} />}
    </>
  )
}

function FormBarang({ b, tutup }: { b: Barang | null; tutup: () => void }) {
  const { data } = useGudang()
  const terjual = (v: Barang) => v.status === 'terjual'
  const kolom: Kolom<Barang>[] = [
    { kunci: 'nama', label: 'Nama barang', wajib: true },
    { kunci: 'kategori', label: 'Kategori', saran: unik(...KATEGORI, ...data.barang.map((x) => x.kategori)), separuh: true },
    { kunci: 'lokasi', label: 'Lokasi', saran: unik(...LOKASI, ...data.barang.map((x) => x.lokasi)), separuh: true },
    { kunci: 'harga_beli', label: 'Harga beli', tipe: 'rupiah', separuh: true, bantu: 'Boleh diisi nanti' },
    { kunci: 'tanggal_beli', label: 'Tanggal beli', tipe: 'tanggal', separuh: true },
    { kunci: 'status', label: 'Status', tipe: 'pilih', opsi: [{ nilai: 'dimiliki', teks: 'Masih dimiliki' }, { nilai: 'terjual', teks: 'Sudah terjual' }] },
    { kunci: 'harga_jual', label: (v) => (terjual(v) ? 'Harga terjual' : 'Perkiraan harga jual'), tipe: 'rupiah', separuh: true },
    { kunci: 'tanggal_jual', label: 'Tanggal terjual', tipe: 'tanggal', wajib: true, separuh: true, tampil: terjual },
    { kunci: 'catatan', label: 'Catatan', tipe: 'panjang', bantu: 'Misalnya masa garansi atau nomor seri' },
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
  ]
  return (
    <Lembar judul={b ? 'Ubah barang' : 'Tambah barang'} tutup={tutup}>
      <Formulir
        awal={b ?? baru('barang', { status: 'dimiliki' })}
        kolom={kolom}
        ubahan={(v, kunci) => (kunci === 'status' ? { ...v, tanggal_jual: terjual(v) ? (v.tanggal_jual ?? hariIni()) : null } : v)}
        anak={(v) =>
          v.harga_beli !== null && v.harga_jual !== null ? (
            <p className="jumlah">
              <span>{v.harga_jual < v.harga_beli ? 'Turun dari harga beli' : 'Lebih dari harga beli'}</span>
              <b>{rupiah(Math.abs(v.harga_jual - v.harga_beli))}</b>
            </p>
          ) : null
        }
        simpan={(v) => {
          gudang.lakukan([{ tabel: 'barang', simpan: v }])
          tutup()
        }}
        hapus={b ? () => {
          kabari(`${b.nama} dihapus`, gudang.lakukan([{ tabel: 'barang', hapus: b.id }]))
          tutup()
        } : undefined}
      />
    </Lembar>
  )
}
