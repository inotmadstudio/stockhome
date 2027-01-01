import { ClipboardList, Lightbulb, Minus, PackagePlus, Plus } from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import type { Aksi } from '../data/gudang'
import {
  type Kebiasaan, angka, cocok, dibeliBulan, fotoBelanja, hariIni, kebiasaan, kebiasaanUntuk, menipis, namaBulan, perluDibeli, produkUntuk, rupiah, saranBelanja, tanggal, tanpaHarga, totalBelanja,
} from '../data/hitung'
import { type Belanja, type Produk, baru } from '../data/model'
import { gudang, useGudang } from '../data/pakai'
import { Cari, GantiBulan, Kosong, Pilihan } from '../ui/bagian'
import { FotoBaris } from '../ui/Foto'
import { Formulir, InputAngka, type Kolom, unik } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

const KATEGORI = ['Bahan pokok', 'Bumbu dapur', 'Sayur dan buah', 'Lauk', 'Minuman', 'Camilan', 'Kebersihan', 'Perawatan diri', 'Kebutuhan bayi', 'Obat']
const SATUAN = ['kg', 'gram', 'liter', 'botol', 'bungkus', 'dus', 'butir', 'buah', 'sachet', 'tabung']

export function HalamanBelanja({ awalStok }: { awalStok: boolean }) {
  return (
    <>
      <h1>Belanja</h1>
      <Pilihan
        label="Tampilan belanja"
        nilai={awalStok ? 'stok' : 'daftar'}
        ubah={(n) => { location.hash = n === 'stok' ? '#/belanja/stok' : '#/belanja' }}
        opsi={[{ nilai: 'daftar', teks: 'Daftar belanja' }, { nilai: 'stok', teks: 'Stok di rumah' }]}
      />
      {awalStok ? <Stok /> : <Daftar />}
    </>
  )
}

const dariProduk = (p: Produk, jumlah = 1) =>
  baru('belanja', { produk_id: p.id, nama: p.nama, satuan: p.satuan, harga: p.harga_terakhir, jumlah })

export const useKebiasaan = () => {
  const { data } = useGudang()
  return useMemo(() => kebiasaan(data, hariIni().slice(0, 7)), [data])
}
const ketBiasa = (k: Kebiasaan) =>
  `${k.sumber === 'opname' ? 'Terpakai sekitar' : 'Biasanya beli'} ${angka(k.perBulan)} ${k.satuan}`.trim() + ' per bulan' +
  (!k.sudahAda ? '' : k.sumber === 'opname' ? `, sisa stok ${angka(k.sudahAda)}` : `, bulan ini sudah beli ${angka(k.sudahAda)}`)
const dariSaran = (k: Kebiasaan, jumlah = k.saran) =>
  baru('belanja', { produk_id: k.produk_id, nama: k.nama, satuan: k.satuan, harga: k.harga, foto: k.foto, jumlah })

const simpanGambar = (b: Belanja, p: Produk | undefined, foto: string[]): Aksi =>
  p ? { tabel: 'produk', simpan: { ...p, foto } } : { tabel: 'belanja', simpan: { ...b, foto } }

function GambarBelanja({ b }: { b: Belanja }) {
  const { data } = useGudang()
  const p = produkUntuk(data.produk, b)
  return <FotoBaris foto={fotoBelanja(b, p)} nama={b.nama} tambah={(id) => gudang.lakukan([simpanGambar(b, p, [id])])} />
}

function KeteranganHarga({ daftar }: { daftar: Belanja[] }) {
  const n = tanpaHarga(daftar)
  return n ? <p className="redup catatan-kecil">{n} barang belum ada harganya dan belum masuk hitungan.</p> : null
}

function Daftar() {
  const { data } = useGudang()
  const bulanIni = hariIni().slice(0, 7)
  const [bulan, setBulan] = useState(bulanIni)
  const [nama, setNama] = useState('')
  const [edit, setEdit] = useState<Belanja | null>(null)
  const [beli, setBeli] = useState<Belanja | null>(null)
  const [bukaSaran, setBukaSaran] = useState(false)
  const biasa = useKebiasaan()
  const saran = saranBelanja(biasa, data.belanja)

  const perlu = data.belanja.filter((b) => !b.dibeli_pada).sort((a, b) => b.dibuat.localeCompare(a.dibuat))
  const sudah = dibeliBulan(data.belanja, bulan).sort(
    (a, b) => b.dibeli_pada!.localeCompare(a.dibeli_pada!) || a.nama.localeCompare(b.nama, 'id'),
  )
  const tipis = perluDibeli(data.produk, data.belanja)
  const perkiraan = totalBelanja(perlu)

  const tambah = (e: FormEvent) => {
    e.preventDefault()
    const n = nama.trim()
    if (!n) return
    const p = data.produk.find((x) => x.nama.toLowerCase() === n.toLowerCase())
    const k = kebiasaanUntuk(biasa, { produk_id: p?.id ?? null, nama: n })
    gudang.lakukan([{
      tabel: 'belanja',
      simpan: k && k.saran > 0 ? dariSaran(k) : p ? dariProduk(p) : baru('belanja', { nama: n, jumlah: 1 }),
    }])
    setNama('')
  }

  const isiMenipis = () => {
    const balik = gudang.lakukan(tipis.map((p) => {
      const k = kebiasaanUntuk(biasa, { produk_id: p.id, nama: p.nama })
      // Tanpa riwayat, isi sampai dua kali batas minimal supaya stok tidak langsung menipis lagi.
      const simpan = k && k.saran > 0 ? dariSaran(k) : dariProduk(p, Math.max(1, p.stok_min * 2 - p.stok))
      return { tabel: 'belanja', simpan }
    }))
    kabari(`${tipis.length} barang masuk daftar`, balik)
  }

  const batalBeli = (b: Belanja) => {
    const aksi: Aksi[] = [{ tabel: 'belanja', simpan: { ...b, dibeli_pada: null } }]
    const p = data.produk.find((x) => x.id === b.produk_id)
    if (p) aksi.push({ tabel: 'produk', simpan: { ...p, stok: Math.max(0, p.stok - b.jumlah) } })
    kabari(`${b.nama} kembali ke daftar`, gudang.lakukan(aksi))
  }

  return (
    <div className="dua-lajur">
      <section>
        <form className="tambah-cepat" onSubmit={tambah}>
          <input
            type="text" value={nama} onChange={(e) => setNama(e.target.value)} list="produk-ada" autoComplete="off"
            aria-label="Tambah ke daftar belanja" placeholder="Tambah barang, misalnya beras" enterKeyHint="done"
          />
          <datalist id="produk-ada">{data.produk.map((p) => <option key={p.id} value={p.nama} />)}</datalist>
          <button className="tombol utama" aria-label="Tambah"><Plus /></button>
        </form>
        {tipis.length > 0 && (
          <button className="tombol lembut lebar" onClick={isiMenipis}>
            <PackagePlus aria-hidden /> Masukkan {tipis.length} stok yang menipis
          </button>
        )}
        {saran.length > 0 && (
          <button className="tombol lembut lebar" onClick={() => setBukaSaran(true)}>
            <Lightbulb aria-hidden /> Lihat saran belanja ({saran.length})
          </button>
        )}
        {perlu.length ? (
          <>
            <ul className="daftar">
              {perlu.map((b) => (
                <li key={b.id} className="baris">
                  <input type="checkbox" className="cek" checked={false} onChange={() => setBeli(b)} aria-label={`Tandai ${b.nama} sudah dibeli`} />
                  <GambarBelanja b={b} />
                  <button className="isi" onClick={() => setEdit(b)}>
                    <b>{b.nama}</b>
                    <small>{angka(b.jumlah)} {b.satuan}</small>
                  </button>
                  <Harga b={b} isi={() => setEdit(b)} />
                </li>
              ))}
            </ul>
            {perkiraan > 0 && <p className="jumlah"><span>Perkiraan total</span><b>{rupiah(perkiraan)}</b></p>}
            {perkiraan > 0 && <KeteranganHarga daftar={perlu} />}
          </>
        ) : (
          <Kosong judul="Belum ada yang perlu dibeli">Ketik nama barang di atas untuk memulai daftar.</Kosong>
        )}
      </section>

      <section>
        <GantiBulan bulan={bulan} ubah={setBulan} maks={bulanIni} />
        <p className="jumlah besar"><span>Sudah dibelanjakan</span><b>{rupiah(totalBelanja(sudah))}</b></p>
        <KeteranganHarga daftar={sudah} />
        {sudah.length ? (
          <ul className="daftar">
            {sudah.map((b) => (
              <li key={b.id} className="baris">
                <input type="checkbox" className="cek" checked onChange={() => batalBeli(b)} aria-label={`Batalkan pembelian ${b.nama}`} />
                <GambarBelanja b={b} />
                <button className="isi" onClick={() => setEdit(b)}>
                  <b>{b.nama}</b>
                  <small>{tanggal(b.dibeli_pada!)} · {angka(b.jumlah)} {b.satuan}</small>
                </button>
                <Harga b={b} isi={() => setEdit(b)} />
              </li>
            ))}
          </ul>
        ) : (
          <Kosong judul="Belum ada belanja di bulan ini" />
        )}
      </section>

      {bukaSaran && <FormSaran awal={saran} tutup={() => setBukaSaran(false)} />}
      {beli && <FormBeli b={beli} tutup={() => setBeli(null)} />}
      {edit && <FormBelanja b={edit} tutup={() => setEdit(null)} />}
    </div>
  )
}

const Harga = ({ b, isi }: { b: Belanja; isi: () => void }) =>
  b.harga === null
    ? <button className="isi-harga" onClick={isi} aria-label={`Isi harga ${b.nama}`}>Isi harga</button>
    : <span className="nilai">{rupiah(b.harga * b.jumlah)}</span>

function FormSaran({ awal, tutup }: { awal: Kebiasaan[]; tutup: () => void }) {
  // Dibekukan saat dibuka, supaya isian tidak berubah ketika data dari perangkat lain masuk.
  const [isi, setIsi] = useState(() => awal.map((k) => ({ k, pilih: true, jumlah: k.saran as number | null })))
  const ubah = (i: number, baru: { pilih?: boolean; jumlah?: number | null }) =>
    setIsi((lama) => lama.map((x, n) => (n === i ? { ...x, ...baru } : x)))
  const dipilih = isi.filter((x) => x.pilih && x.jumlah)
  const total = dipilih.reduce((a, x) => a + (x.k.harga ?? 0) * x.jumlah!, 0)

  const kirim = (e: FormEvent) => {
    e.preventDefault()
    const balik = gudang.lakukan(dipilih.map((x) => ({ tabel: 'belanja', simpan: dariSaran(x.k, x.jumlah!) })))
    kabari(`${dipilih.length} barang masuk daftar`, balik)
    tutup()
  }

  return (
    <Lembar judul={`Saran ${namaBulan(hariIni().slice(0, 7))}`} tutup={tutup}>
      <form className="formulir" onSubmit={kirim}>
        <p className="redup">Dihitung dari stock opname tiga bulan terakhir. Barang yang belum dua kali dihitung memakai rata-rata pembeliannya.</p>
        <ul className="daftar">
          {isi.map(({ k, pilih, jumlah }, i) => (
            <li key={k.produk_id ?? k.nama} className="baris saran">
              <input type="checkbox" className="cek" checked={pilih} onChange={(e) => ubah(i, { pilih: e.target.checked })} aria-label={`Pilih ${k.nama}`} />
              <span className="isi"><b>{k.nama}</b><small>{ketBiasa(k)}</small></span>
              <label>
                <span className="tersembunyi">Jumlah {k.nama}</span>
                <InputAngka tipe="angka" nilai={jumlah} ubah={(n) => ubah(i, { jumlah: n })} />
                <small>{k.satuan}</small>
              </label>
            </li>
          ))}
        </ul>
        {total > 0 && <p className="jumlah"><span>Perkiraan total</span><b>{rupiah(total)}</b></p>}
        <div className="aksi-form">
          <button className="tombol utama" disabled={!dipilih.length}>Masukkan {dipilih.length} barang</button>
        </div>
      </form>
    </Lembar>
  )
}

const totalHarga = (v: { jumlah: number | null; harga: number | null }) =>
  v.harga !== null && v.jumlah !== null && v.jumlah !== 1 ? (
    <p className="jumlah"><span>Total</span><b>{rupiah(v.harga * v.jumlah)}</b></p>
  ) : null

function FormBeli({ b, tutup }: { b: Belanja; tutup: () => void }) {
  const { data } = useGudang()
  const produk = produkUntuk(data.produk, b)
  const biasa = kebiasaanUntuk(useKebiasaan(), b)
  type V = { jumlah: number | null; satuan: string; harga: number | null; tanggal: string; catat: boolean }
  const kolom: Kolom<V>[] = [
    { kunci: 'jumlah', label: 'Jumlah', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'satuan', label: 'Satuan', saran: SATUAN, separuh: true },
    { kunci: 'harga', label: (v) => `Harga per ${v.satuan || 'satuan'}`, tipe: 'rupiah', bantu: 'Boleh diisi nanti' },
    { kunci: 'tanggal', label: 'Tanggal beli', tipe: 'tanggal', wajib: true },
    { kunci: 'catat', label: produk ? 'Tambahkan ke stok di rumah' : 'Catat juga sebagai stok di rumah', tipe: 'centang' },
  ]
  return (
    <Lembar judul={`Beli ${b.nama}`} tutup={tutup}>
      <Formulir
        awal={{ jumlah: b.jumlah, satuan: b.satuan, harga: b.harga, tanggal: hariIni(), catat: true }}
        kolom={kolom}
        anak={(v) => <>{biasa && <p className="redup">{ketBiasa(biasa)}.</p>}{totalHarga(v)}</>}
        tombol="Sudah dibeli"
        simpan={(v) => {
          const jumlah = v.jumlah ?? 0
          const aksi: Aksi[] = []
          let produk_id: string | null = null
          if (v.catat) {
            const p = produk ?? baru('produk', { nama: b.nama, satuan: v.satuan, foto: b.foto })
            produk_id = p.id
            aksi.push({ tabel: 'produk', simpan: { ...p, stok: p.stok + jumlah, harga_terakhir: v.harga ?? p.harga_terakhir } })
          }
          aksi.push({ tabel: 'belanja', simpan: { ...b, produk_id, jumlah, satuan: v.satuan, harga: v.harga, dibeli_pada: v.tanggal } })
          kabari(`${b.nama} sudah dibeli`, gudang.lakukan(aksi))
          tutup()
        }}
      />
    </Lembar>
  )
}

function FormBelanja({ b, tutup }: { b: Belanja; tutup: () => void }) {
  const { data } = useGudang()
  const produk = produkUntuk(data.produk, b)
  const biasa = kebiasaanUntuk(useKebiasaan(), b)
  type V = Omit<Belanja, 'jumlah'> & { jumlah: number | null }
  const kolom: Kolom<V>[] = [
    { kunci: 'nama', label: 'Nama barang', wajib: true },
    { kunci: 'jumlah', label: 'Jumlah', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'satuan', label: 'Satuan', saran: SATUAN, separuh: true },
    { kunci: 'harga', label: (v) => `Harga per ${v.satuan || 'satuan'}`, tipe: 'rupiah' },
    { kunci: 'dibeli_pada', label: 'Tanggal beli', tipe: 'tanggal', wajib: true, tampil: () => b.dibeli_pada !== null },
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
  ]
  return (
    <Lembar judul="Ubah belanjaan" tutup={tutup}>
      <Formulir<V>
        awal={{ ...b, foto: fotoBelanja(b, produk) }}
        kolom={kolom}
        anak={(v) => <>{biasa && !b.dibeli_pada && <p className="redup">{ketBiasa(biasa)}.</p>}{totalHarga(v)}</>}
        simpan={(v) => {
          // Gambar disimpan di stoknya bila ada, supaya muncul lagi pada belanja berikutnya.
          const isi: Belanja = { ...v, foto: produk ? [] : v.foto, jumlah: v.jumlah ?? 0 }
          const aksi: Aksi[] = [{ tabel: 'belanja', simpan: isi }]
          // Jumlah yang dikoreksi setelah dibeli ikut mengoreksi stok.
          if (produk) {
            const terbaru = b.dibeli_pada && !data.belanja.some((x) => x.produk_id === produk.id && (x.dibeli_pada ?? '') > b.dibeli_pada!)
            aksi.push({
              tabel: 'produk',
              simpan: {
                ...produk,
                foto: v.foto,
                stok: b.dibeli_pada && b.produk_id === produk.id ? Math.max(0, produk.stok + isi.jumlah - b.jumlah) : produk.stok,
                // Harga yang diisi belakangan ikut menjadi harga terakhir.
                harga_terakhir: terbaru && isi.harga !== null ? isi.harga : produk.harga_terakhir,
              },
            })
          }
          gudang.lakukan(aksi)
          tutup()
        }}
        hapus={() => {
          kabari(`${b.nama} dihapus`, gudang.lakukan([{ tabel: 'belanja', hapus: b.id }]))
          tutup()
        }}
      />
    </Lembar>
  )
}

function Stok() {
  const { data } = useGudang()
  const [cari, setCari] = useState('')
  const [edit, setEdit] = useState<Produk | 'baru' | null>(null)
  const tampil = data.produk.filter((p) => cocok(cari, p.nama, p.kategori)).sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  const kelompok = unik(...tampil.map((p) => p.kategori || 'Lainnya'))
  const ubahStok = (p: Produk, n: number) => gudang.lakukan([{ tabel: 'produk', simpan: { ...p, stok: Math.max(0, Math.round((p.stok + n) * 100) / 100) } }])

  return (
    <>
      <div className="alat">
        {data.produk.length > 5 && <Cari nilai={cari} ubah={setCari} label="Cari stok" />}
        <button className="tombol utama" onClick={() => setEdit('baru')}><Plus aria-hidden /> Tambah stok</button>
        {data.produk.length > 0 && <a className="tombol lembut" href="#/belanja/opname"><ClipboardList aria-hidden /> Stock opname</a>}
      </div>
      {!data.produk.length && (
        <Kosong judul="Stok rumah belum dicatat">
          Isi batas minimal tiap barang supaya StockHome mengingatkan saat hampir habis.
        </Kosong>
      )}
      {data.produk.length > 0 && !tampil.length && <Kosong judul={`Tidak ada stok bernama "${cari}"`} />}
      <div className="lajur-kartu">
        {kelompok.map((k) => (
          <section key={k}>
            <h2>{k}</h2>
            <ul className="daftar">
              {tampil.filter((p) => (p.kategori || 'Lainnya') === k).map((p) => (
                <li key={p.id} className="baris">
                  <FotoBaris foto={p.foto} nama={p.nama} tambah={(id) => gudang.lakukan([{ tabel: 'produk', simpan: { ...p, foto: [id] } }])} />
                  <button className="isi" onClick={() => setEdit(p)}>
                    <b>{p.nama}</b>
                    <small>
                      {menipis(p) && <mark>{p.stok === 0 ? 'Habis' : 'Menipis'}</mark>}
                      {p.harga_terakhir !== null ? `${rupiah(p.harga_terakhir)}${p.satuan && ` / ${p.satuan}`}` : !menipis(p) && 'Belum ada harga'}
                    </small>
                  </button>
                  <div className="langkah">
                    <button className="ikon" aria-label={`Kurangi ${p.nama}`} disabled={p.stok <= 0} onClick={() => ubahStok(p, -1)}><Minus /></button>
                    <output>{angka(p.stok)}<small>{p.satuan}</small></output>
                    <button className="ikon" aria-label={`Tambah ${p.nama}`} onClick={() => ubahStok(p, 1)}><Plus /></button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {edit && <FormStok p={edit === 'baru' ? null : edit} tutup={() => setEdit(null)} />}
    </>
  )
}

function FormStok({ p, tutup }: { p: Produk | null; tutup: () => void }) {
  const { data } = useGudang()
  type V = Omit<Produk, 'stok' | 'stok_min'> & { stok: number | null; stok_min: number | null }
  const kolom: Kolom<V>[] = [
    { kunci: 'nama', label: 'Nama barang', wajib: true },
    { kunci: 'kategori', label: 'Kategori', saran: unik(...KATEGORI, ...data.produk.map((x) => x.kategori)), separuh: true },
    { kunci: 'satuan', label: 'Satuan', saran: unik(...SATUAN, ...data.produk.map((x) => x.satuan)), separuh: true },
    { kunci: 'stok', label: 'Stok sekarang', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'stok_min', label: 'Batas minimal', tipe: 'angka', separuh: true },
    { kunci: 'harga_terakhir', label: 'Harga terakhir per satuan', tipe: 'rupiah' },
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
  ]
  return (
    <Lembar judul={p ? 'Ubah stok' : 'Tambah stok'} tutup={tutup}>
      <Formulir<V>
        awal={p ?? baru('produk', { stok: 1 })}
        kolom={kolom}
        simpan={(v) => {
          gudang.lakukan([{ tabel: 'produk', simpan: { ...v, stok: v.stok ?? 0, stok_min: v.stok_min ?? 0 } }])
          tutup()
        }}
        hapus={p ? () => {
          kabari(`${p.nama} dihapus`, gudang.lakukan([{ tabel: 'produk', hapus: p.id }]))
          tutup()
        } : undefined}
      />
    </Lembar>
  )
}
