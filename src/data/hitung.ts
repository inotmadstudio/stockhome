import type { Barang, Belanja, Catatan, Data, Kendaraan, Opname, Produk } from './model'

const dua = (n: number) => String(n).padStart(2, '0')
/** Tanggal menurut jam perangkat, bukan UTC. */
export const keIso = (d: Date) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`
export const hariIni = () => keIso(new Date())

const keLokal = (iso: string) => {
  const [t, b, h] = iso.split('-').map(Number)
  return new Date(t, b - 1, h)
}

export const rupiah = (n: number) => `${n < 0 ? '-' : ''}Rp${Math.abs(Math.round(n)).toLocaleString('id-ID')}`
export const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
export const tanggal = (iso: string) =>
  keLokal(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
export const namaBulan = (bulan: string) =>
  keLokal(bulan + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })

export function geserBulan(bulan: string, n: number): string {
  const d = keLokal(bulan + '-01')
  d.setMonth(d.getMonth() + n)
  return keIso(d).slice(0, 7)
}

export function tambahTahun(iso: string, n: number): string {
  const d = keLokal(iso)
  const bulan = d.getMonth()
  d.setFullYear(d.getFullYear() + n)
  // 29 Februari di tahun biasa menjadi 28 Februari.
  if (d.getMonth() !== bulan) d.setDate(0)
  return keIso(d)
}

export const selisihHari = (dari: string, ke: string) =>
  Math.round((Date.parse(ke + 'T00:00:00Z') - Date.parse(dari + 'T00:00:00Z')) / 86_400_000)

const kunciNama = (nama: string) => nama.trim().toLowerCase()

export const menipis = (p: Produk) => p.stok_min > 0 && p.stok <= p.stok_min

export const jumlahkan = <T,>(daftar: T[], nilai: (x: T) => number) => daftar.reduce((a, x) => a + nilai(x), 0)
/** Barang yang harganya belum diisi; Rp0 dianggap sudah diisi. */
export const tanpaHarga = (daftar: Belanja[]) => daftar.filter((b) => b.harga === null).length
export const totalBelanja = (daftar: Belanja[]) => jumlahkan(daftar, (b) => b.jumlah * (b.harga ?? 0))
export const dibeliBulan = (daftar: Belanja[], bulan: string) => daftar.filter((b) => b.dibeli_pada?.startsWith(bulan))

export const produkUntuk = (produk: Produk[], b: { produk_id: string | null; nama: string }) =>
  produk.find((p) => p.id === b.produk_id) ?? produk.find((p) => kunciNama(p.nama) === kunciNama(b.nama))

/** Gambar milik stok dipakai bersama oleh semua belanjaan barang itu. */
export const fotoBelanja = (b: Belanja, p: Produk | undefined) => (p?.foto.length ? p.foto : b.foto)

/** Barang menipis yang belum ada di daftar belanja. */
export function perluDibeli(produk: Produk[], belanja: Belanja[]): Produk[] {
  const sudah = new Set(belanja.filter((b) => !b.dibeli_pada).map((b) => b.produk_id))
  return produk.filter((p) => menipis(p) && !sudah.has(p.id))
}

export type Pengingat = { kendaraan: Kendaraan; judul: string; ket: string; lewat: boolean; urut: number }

const sisaHari = (n: number) => (n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`)

export const BATAS_HARI = 30
export const BATAS_KM = 500

/** Pajak, STNK, dan servis yang sudah lewat atau dekat. */
export function pengingat(daftar: Kendaraan[], kini: string): Pengingat[] {
  const hasil: Pengingat[] = []
  for (const k of daftar) {
    const jadwal: [string, string | null][] = [
      ['Pajak tahunan', k.pajak_berikutnya],
      ['STNK 5 tahunan', k.stnk_berikutnya],
      ['Servis', k.servis_berikutnya],
    ]
    for (const [judul, tgl] of jadwal) {
      if (!tgl) continue
      const sisa = selisihHari(kini, tgl)
      if (sisa <= BATAS_HARI)
        hasil.push({ kendaraan: k, judul, ket: `${tanggal(tgl)}, ${sisaHari(sisa)}`, lewat: sisa < 0, urut: sisa })
    }
    if (k.servis_km !== null && k.km !== null) {
      const sisa = k.servis_km - k.km
      if (sisa <= BATAS_KM)
        hasil.push({
          kendaraan: k,
          judul: 'Servis',
          ket: sisa < 0 ? `lewat ${angka(-sisa)} km` : sisa === 0 ? 'sudah waktunya' : `${angka(sisa)} km lagi`,
          lewat: sisa < 0,
          urut: sisa < 0 ? -1 : 0,
        })
    }
  }
  return hasil.sort((a, b) => a.urut - b.urut)
}

export const biayaTahun = (catatan: Catatan[], tahun: string) =>
  jumlahkan(catatan.filter((c) => c.tanggal.startsWith(tahun)), (c) => c.biaya ?? 0)

export function ringkasBarang(daftar: Barang[]) {
  const dimiliki = daftar.filter((b) => b.status !== 'terjual')
  const terjual = daftar.filter((b) => b.status === 'terjual')
  // Selisih hanya dihitung bila kedua harga diketahui, supaya angkanya tidak menyesatkan.
  const lengkap = terjual.filter((b) => b.harga_beli !== null && b.harga_jual !== null)
  return {
    beli: jumlahkan(dimiliki, (b) => b.harga_beli ?? 0),
    jual: jumlahkan(dimiliki, (b) => b.harga_jual ?? 0),
    hasilJual: jumlahkan(terjual, (b) => b.harga_jual ?? 0),
    selisih: jumlahkan(lengkap, (b) => b.harga_jual! - b.harga_beli!),
    jumlahDimiliki: dimiliki.length,
    jumlahTerjual: terjual.length,
  }
}

export const cocok = (cari: string, ...teks: string[]) =>
  cari.trim().toLowerCase().split(/\s+/).every((kata) => teks.some((t) => t.toLowerCase().includes(kata)))

export type Kebiasaan = {
  nama: string
  produk_id: string | null
  satuan: string
  harga: number | null
  /** Gambar terakhir, untuk barang yang tidak dicatat sebagai stok. */
  foto: string[]
  /** `opname`: pemakaian nyata. `belanja`: rata-rata pembelian, selama opname belum cukup. */
  sumber: 'opname' | 'belanja'
  /** Perkiraan kebutuhan per bulan. */
  perBulan: number
  /** Yang sudah tersedia: sisa stok (opname) atau pembelian bulan ini (belanja). */
  sudahAda: number
  /** Jumlah yang masih perlu dibeli; nol bila kebutuhan sudah terpenuhi. */
  saran: number
}

const BULAN_RIWAYAT = 3
/** Jarak dua opname yang lebih pendek terlalu kasar untuk dijadikan angka bulanan. */
export const JARAK_OPNAME = 14
const HARI_SEBULAN = 30

/** Awal data yang dipakai untuk memperkirakan kebutuhan. Riwayat sebelum ini boleh dihapus. */
export const awalRiwayat = (bulan: string) => geserBulan(bulan, -BULAN_RIWAYAT) + '-01'

/** Barang yang selalu berjumlah utuh tidak disarankan pecahan. */
const pembulat = (angka: number[]) => {
  const utuh = angka.every(Number.isInteger)
  return (n: number) => (utuh ? Math.ceil(n - 1e-9) : Math.round(n * 10) / 10)
}

/**
 * Pemakaian nyata per bulan: stok opname pertama + pembelian - stok opname terakhir.
 * Null bila opname belum cukup, atau hasilnya minus karena ada pembelian yang tidak dicatat.
 */
function pemakaian(p: Produk, belanja: Belanja[], opname: Opname[]): number | null {
  const hitungan = opname.flatMap((o) => o.hasil.filter((h) => h.produk_id === p.id).map((h) => ({ ...h, tanggal: o.tanggal })))
  if (hitungan.length < 2) return null
  const [awal, akhir] = [hitungan[0], hitungan[hitungan.length - 1]]
  const hari = selisihHari(awal.tanggal, akhir.tanggal)
  if (hari < JARAK_OPNAME) return null
  const beli = belanja.filter((b) => b.produk_id === p.id && b.dibeli_pada)
  const masuk =
    jumlahkan(beli.filter((b) => b.dibeli_pada! >= awal.tanggal && b.dibeli_pada! < akhir.tanggal), (b) => b.jumlah) -
    awal.beli_hari_itu + akhir.beli_hari_itu
  const terpakai = awal.fisik + masuk - akhir.fisik
  if (terpakai < 0) return null
  return pembulat([awal.fisik, akhir.fisik, p.stok, ...beli.map((b) => b.jumlah)])((terpakai / hari) * HARI_SEBULAN)
}

/**
 * Perkiraan kebutuhan bulanan tiap barang, hanya dari data paling lama tiga bulan sebelum `bulan`.
 * Untuk rata-rata pembelian, bulan kosong setelah pembelian pertama ikut dihitung, supaya barang
 * yang dibeli dua bulan sekali tidak disarankan penuh setiap bulan.
 */
export function kebiasaan({ belanja: semuaBelanja, produk, opname: semuaOpname }: Pick<Data, 'belanja' | 'produk' | 'opname'>, bulan: string): Kebiasaan[] {
  const awal = awalRiwayat(bulan)
  const belanja = semuaBelanja.filter((b) => b.dibeli_pada && b.dibeli_pada >= awal && b.dibeli_pada.slice(0, 7) <= bulan)
  const opname = semuaOpname
    .filter((o) => o.tanggal >= awal)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.dibuat.localeCompare(b.dibuat))

  const kelompok = new Map<string, { p?: Produk; isi: Belanja[] }>(produk.map((p) => [p.id, { p, isi: [] }]))
  const perNama = new Map(produk.map((p) => [kunciNama(p.nama), p.id]))
  for (const b of belanja) {
    const kunci = b.produk_id && kelompok.has(b.produk_id) ? b.produk_id : (perNama.get(kunciNama(b.nama)) ?? kunciNama(b.nama))
    const k = kelompok.get(kunci) ?? { isi: [] }
    k.isi.push(b)
    kelompok.set(kunci, k)
  }

  const hasil: Kebiasaan[] = []
  for (const { p, isi } of kelompok.values()) {
    isi.sort((a, b) => b.dibeli_pada!.localeCompare(a.dibeli_pada!))
    const terbaru: Belanja | undefined = isi[0]
    const dasar = {
      nama: p?.nama ?? terbaru.nama,
      produk_id: p?.id ?? null,
      harga: terbaru?.harga ?? p?.harga_terakhir ?? null,
      foto: p ? [] : (isi.find((b) => b.foto.length)?.foto ?? []),
    }
    const nyata = p ? pemakaian(p, belanja, opname) : null
    if (p && nyata !== null) {
      const sisa = pembulat([p.stok, nyata])(nyata - p.stok)
      hasil.push({ ...dasar, satuan: p.satuan, sumber: 'opname', perBulan: nyata, sudahAda: p.stok, saran: Math.max(0, sisa) })
      continue
    }

    // Jumlah dengan satuan berbeda tidak bisa dijumlahkan, jadi hanya satuan terakhir yang dipakai.
    const sejenis = isi.filter((b) => kunciNama(b.satuan) === kunciNama(terbaru!.satuan))
    const lampau = sejenis.filter((b) => b.dibeli_pada!.slice(0, 7) < bulan)
    if (!lampau.length) continue
    const pertama = lampau[lampau.length - 1].dibeli_pada!.slice(0, 7)
    let banyakBulan = 1
    while (geserBulan(bulan, -banyakBulan) > pertama) banyakBulan++
    const bulatkan = pembulat(sejenis.map((b) => b.jumlah))
    const perBulan = bulatkan(jumlahkan(lampau, (b) => b.jumlah) / banyakBulan)
    const sudahAda = jumlahkan(dibeliBulan(sejenis, bulan), (b) => b.jumlah)
    hasil.push({
      ...dasar, satuan: terbaru!.satuan, sumber: 'belanja', perBulan, sudahAda, saran: Math.max(0, bulatkan(perBulan - sudahAda)),
    })
  }
  return hasil.sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
}

export const kebiasaanUntuk = (daftar: Kebiasaan[], b: { produk_id: string | null; nama: string }) =>
  daftar.find((k) => (b.produk_id !== null && k.produk_id === b.produk_id) || kunciNama(k.nama) === kunciNama(b.nama))

/** Saran yang belum ada di daftar belanja. */
export function saranBelanja(daftar: Kebiasaan[], belanja: Belanja[]): Kebiasaan[] {
  const perlu = belanja.filter((b) => !b.dibeli_pada)
  return daftar.filter((k) => k.saran > 0 && !perlu.some((b) => kebiasaanUntuk([k], b)))
}
