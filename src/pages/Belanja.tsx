import { ClipboardList, Lightbulb, Minus, Plus } from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import type { Aksi } from '../data/gudang'
import {
  type Kebiasaan, angka, cocok, dibeliBulan, fotoBelanja, hariIni, kebiasaan, kebiasaanUntuk, namaBulan, produkUntuk, rupiah, saranBelanja, tanggal, tanpaHarga, totalBelanja,
} from '../data/hitung'
import { type Belanja, type Produk, baru } from '../data/model'
import { gudang, useGudang } from '../data/pakai'
import { Cari, GantiBulan, Kosong, Pilihan } from '../ui/bagian'
import { FotoBaris } from '../ui/Foto'
import { Formulir, InputAngka, type Kolom, unik } from '../ui/Formulir'
import { SUDAH_DICENTANG, kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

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
const ketBiasa = (k: Kebiasaan) => {
  const jumlah = (n: number) => `${angka(n)} ${k.satuan}`.trim()
  return [
    k.sumber === 'opname' && `Terpakai sekitar ${jumlah(k.perBulan)} per bulan`,
    k.sumber === 'belanja' && `Biasanya beli ${jumlah(k.perBulan)} per bulan`,
    (k.menipis || k.sumber === 'opname') && `sisa stok ${angka(k.stok)}`,
    k.aman > 0 && `stok aman ${angka(k.aman)}`,
    k.sumber === 'belanja' && !k.menipis && k.sudahAda > 0 && `bulan ini sudah beli ${angka(k.sudahAda)}`,
  ].filter(Boolean).join(', ').replace(/^./, (h) => h.toUpperCase())
}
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
  const tipis = saran.filter((k) => k.menipis).length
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

  const batalBeli = (b: Belanja) => {
    kabari(`${b.nama} kembali ke daftar`, gudang.lakukan([{ tabel: 'belanja', simpan: { ...b, dibeli_pada: null } }]))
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
        {saran.length > 0 && (
          <button className="tombol lembut lebar" onClick={() => setBukaSaran(true)}>
            <Lightbulb aria-hidden /> Lihat saran belanja ({saran.length}){tipis > 0 && <mark>{tipis} menipis</mark>}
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
        <p className="redup">Kebutuhan sebulan ditambah stok aman, dikurangi stok sekarang. Kebutuhan dihitung dari stock opname, atau dari rata-rata pembelian bila opname belum cukup.</p>
        <ul className="daftar">
          {isi.map(({ k, pilih, jumlah }, i) => (
            <li key={k.produk_id ?? k.nama} className="baris saran">
              <input type="checkbox" className="cek" checked={pilih} onChange={(e) => ubah(i, { pilih: e.target.checked })} aria-label={`Pilih ${k.nama}`} />
              <span className="isi"><b>{k.nama}</b><small>{k.menipis && <mark>{k.stok ? 'Menipis' : 'Habis'}</mark>}{ketBiasa(k)}</small></span>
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
  type V = { jumlah: number | null; satuan: string; harga: number | null; tanggal: string; catat: boolean; kategori: string; foto: string[] }
  const kolom: Kolom<V>[] = [
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
    { kunci: 'jumlah', label: 'Jumlah', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'satuan', label: 'Satuan', menu: 'satuan', separuh: true },
    { kunci: 'harga', label: (v) => `Harga per ${v.satuan || 'satuan'}`, tipe: 'rupiah', bantu: 'Boleh diisi nanti' },
    { kunci: 'tanggal', label: 'Tanggal beli', tipe: 'tanggal', wajib: true },
    { kunci: 'catat', label: produk ? 'Tambahkan ke stok di rumah' : 'Catat juga sebagai stok di rumah', tipe: 'centang' },
    { kunci: 'kategori', label: 'Kategori stok', menu: 'kategori_stok', tampil: (v) => v.catat && !produk },
  ]
  return (
    <Lembar judul={`Beli ${b.nama}`} tutup={tutup}>
      <Formulir
        awal={{ jumlah: b.jumlah, satuan: b.satuan, harga: b.harga, tanggal: hariIni(), catat: true, kategori: '', foto: fotoBelanja(b, produk) }}
        kolom={kolom}
        anak={(v) => <>{biasa && biasa.sumber !== 'belum' && <p className="redup">{ketBiasa(biasa)}.</p>}{totalHarga(v)}</>}
        tombol="Sudah dibeli"
        simpan={(v) => {
          const jumlah = v.jumlah ?? 0
          const aksi: Aksi[] = []
          let produk_id: string | null = null
          if (v.catat) {
            const p = produk ?? baru('produk', { nama: b.nama, satuan: v.satuan, kategori: v.kategori })
            produk_id = p.id
            // Stoknya ditambah oleh gudang ketika belanjaan berubah menjadi sudah dibeli.
            aksi.push({ tabel: 'produk', dari: produk, simpan: { ...p, foto: v.foto, harga_terakhir: v.harga ?? p.harga_terakhir } })
          } else if (produk) aksi.push({ tabel: 'produk', dari: produk, simpan: { ...produk, foto: v.foto } })
          aksi.push({ tabel: 'belanja', dari: b, simpan: { ...b, produk_id, foto: v.catat || produk ? [] : v.foto, jumlah, satuan: v.satuan, harga: v.harga, dibeli_pada: v.tanggal } })
          const balik = gudang.lakukan(aksi)
          if (balik) kabari(`${b.nama} sudah dibeli`, balik)
          else kabari(SUDAH_DICENTANG(b.nama))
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
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
    { kunci: 'nama', label: 'Nama barang', wajib: true },
    { kunci: 'jumlah', label: 'Jumlah', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'satuan', label: 'Satuan', menu: 'satuan', separuh: true },
    { kunci: 'harga', label: (v) => `Harga per ${v.satuan || 'satuan'}`, tipe: 'rupiah', bantu: 'Boleh diisi nanti' },
    { kunci: 'dibeli_pada', label: 'Tanggal beli', tipe: 'tanggal', wajib: true, tampil: () => b.dibeli_pada !== null },
  ]
  return (
    <Lembar judul="Ubah belanjaan" tutup={tutup}>
      <Formulir<V>
        awal={{ ...b, foto: fotoBelanja(b, produk) }}
        kolom={kolom}
        anak={(v) => <>{biasa && biasa.sumber !== 'belum' && !b.dibeli_pada && <p className="redup">{ketBiasa(biasa)}.</p>}{totalHarga(v)}</>}
        simpan={(v) => {
          // Gambar disimpan di stoknya bila ada, supaya muncul lagi pada belanja berikutnya.
          const isi: Belanja = { ...v, foto: produk ? [] : v.foto, jumlah: v.jumlah ?? 0 }
          const aksi: Aksi[] = [{ tabel: 'belanja', dari: b, simpan: isi }]
          if (produk) {
            const terbaru = b.dibeli_pada && !data.belanja.some((x) => x.produk_id === produk.id && (x.dibeli_pada ?? '') > b.dibeli_pada!)
            aksi.push({
              tabel: 'produk',
              dari: produk,
              simpan: {
                ...produk,
                foto: v.foto,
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
  const biasa = useKebiasaan()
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
          StockHome mengingatkan dan menyarankan belanja saat stok menyentuh stok aman.
        </Kosong>
      )}
      {data.produk.length > 0 && !tampil.length && <Kosong judul={`Tidak ada stok bernama "${cari}"`} />}
      <div className="lajur-kartu">
        {kelompok.map((judul) => (
          <section key={judul}>
            <h2>{judul}</h2>
            <ul className="daftar">
              {tampil.filter((p) => (p.kategori || 'Lainnya') === judul).map((p) => {
                const k = biasa.find((x) => x.produk_id === p.id)
                return (
                <li key={p.id} className="baris">
                  <FotoBaris foto={p.foto} nama={p.nama} tambah={(id) => gudang.lakukan([{ tabel: 'produk', simpan: { ...p, foto: [id] } }])} />
                  <button className="isi" onClick={() => setEdit(p)}>
                    <b>{p.nama}</b>
                    <small>
                      {k?.menipis && <mark>{p.stok === 0 ? 'Habis' : 'Menipis'}</mark>}
                      {p.harga_terakhir !== null ? `${rupiah(p.harga_terakhir)}${p.satuan && ` / ${p.satuan}`}` : 'Belum ada harga'}
                      {k && k.aman > 0 && ` · stok aman ${angka(k.aman)}`}
                    </small>
                  </button>
                  <div className="langkah">
                    <button className="ikon" aria-label={`Kurangi ${p.nama}`} disabled={p.stok <= 0} onClick={() => ubahStok(p, -1)}><Minus /></button>
                    <output>{angka(p.stok)}<small>{p.satuan}</small></output>
                    <button className="ikon" aria-label={`Tambah ${p.nama}`} onClick={() => ubahStok(p, 1)}><Plus /></button>
                  </div>
                </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      {edit && <FormStok p={edit === 'baru' ? null : edit} tutup={() => setEdit(null)} />}
    </>
  )
}

function FormStok({ p, tutup }: { p: Produk | null; tutup: () => void }) {
  const biasa = useKebiasaan()
  const otomatis = p && p.stok_min === null ? biasa.find((k) => k.produk_id === p.id && k.aman > 0) : undefined
  type V = Omit<Produk, 'stok'> & { stok: number | null }
  const kolom: Kolom<V>[] = [
    { kunci: 'foto', label: 'Gambar barang', tipe: 'foto' },
    { kunci: 'nama', label: 'Nama barang', wajib: true },
    { kunci: 'kategori', label: 'Kategori', menu: 'kategori_stok', separuh: true },
    { kunci: 'satuan', label: 'Satuan', menu: 'satuan', separuh: true },
    { kunci: 'stok', label: 'Stok sekarang', tipe: 'angka', wajib: true, separuh: true },
    { kunci: 'stok_min', label: 'Stok aman', tipe: 'angka', separuh: true, bantu: (v) => (v.stok_min !== null ? 'Diingatkan saat stok menyentuh angka ini' : otomatis ? `Otomatis, sekarang ${angka(otomatis.aman)}` : 'Kosongkan untuk dihitung otomatis') },
    { kunci: 'harga_terakhir', label: (v) => `Harga terakhir per ${v.satuan || 'satuan'}`, tipe: 'rupiah', bantu: 'Boleh diisi nanti' },
  ]
  return (
    <Lembar judul={p ? 'Ubah stok' : 'Tambah stok'} tutup={tutup}>
      <Formulir<V>
        awal={p ?? baru('produk', { stok: 1 })}
        kolom={kolom}
        simpan={(v) => {
          const stok = v.stok ?? 0
          // Mengetik jumlah stok berarti menghitung ulang, jadi dicatat sebagai koreksi.
          const koreksi = p ? p.koreksi + stok - p.stok : 0
          gudang.lakukan([{ tabel: 'produk', dari: p ?? undefined, simpan: { ...v, stok, koreksi, stok_min: v.stok_min } }])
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
