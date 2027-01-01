import type { Barang, Belanja, Catatan, Kendaraan, Produk } from './model'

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
  /** Rata-rata pembelian per bulan. */
  perBulan: number
  dibeliBulanIni: number
  /** Jumlah yang masih perlu dibeli bulan ini; nol bila kebutuhan sudah terpenuhi. */
  saran: number
}

const BULAN_RIWAYAT = 3

/**
 * Kebutuhan bulanan tiap barang dari pembelian sampai tiga bulan sebelum `bulan`.
 * Bulan tanpa pembelian setelah pembelian pertama ikut dihitung, supaya barang yang
 * dibeli dua bulan sekali tidak disarankan penuh setiap bulan.
 */
export function kebiasaan(belanja: Belanja[], produk: Produk[], bulan: string): Kebiasaan[] {
  const awal = geserBulan(bulan, -BULAN_RIWAYAT)
  const perNama = new Map(produk.map((p) => [kunciNama(p.nama), p]))
  const perId = new Map(produk.map((p) => [p.id, p]))
  const kelompok = new Map<string, { produk?: Produk; isi: Belanja[] }>()
  for (const b of belanja) {
    if (!b.dibeli_pada || b.dibeli_pada.slice(0, 7) > bulan) continue
    const p = perId.get(b.produk_id ?? '') ?? perNama.get(kunciNama(b.nama))
    const kunci = p?.id ?? kunciNama(b.nama)
    const k = kelompok.get(kunci) ?? { produk: p, isi: [] }
    k.isi.push(b)
    kelompok.set(kunci, k)
  }

  const hasil: Kebiasaan[] = []
  for (const { produk: p, isi } of kelompok.values()) {
    const terbaru = isi.reduce((a, b) => (b.dibeli_pada! > a.dibeli_pada! ? b : a))
    // Jumlah dengan satuan berbeda tidak bisa dijumlahkan, jadi hanya satuan terakhir yang dipakai.
    const sejenis = isi.filter((b) => kunciNama(b.satuan) === kunciNama(terbaru.satuan))
    const lampau = sejenis.filter((b) => b.dibeli_pada!.slice(0, 7) < bulan)
    const riwayat = lampau.filter((b) => b.dibeli_pada!.slice(0, 7) >= awal)
    if (!riwayat.length) continue
    const pertama = lampau.reduce((a, b) => (b.dibeli_pada! < a ? b.dibeli_pada! : a), bulan).slice(0, 7)
    let banyakBulan = 1
    while (banyakBulan < BULAN_RIWAYAT && geserBulan(bulan, -banyakBulan) > pertama) banyakBulan++

    // Barang yang selalu dibeli utuh tidak disarankan pecahan.
    const utuh = sejenis.every((b) => Number.isInteger(b.jumlah))
    const bulatkan = (n: number) => (utuh ? Math.ceil(n - 1e-9) : Math.round(n * 10) / 10)
    const perBulan = bulatkan(jumlahkan(riwayat, (b) => b.jumlah) / banyakBulan)
    const dibeliBulanIni = jumlahkan(dibeliBulan(sejenis, bulan), (b) => b.jumlah)
    hasil.push({
      nama: p?.nama ?? terbaru.nama,
      produk_id: p?.id ?? null,
      satuan: terbaru.satuan,
      harga: terbaru.harga ?? p?.harga_terakhir ?? null,
      foto: p ? [] : ([...isi].sort((a, b) => b.dibeli_pada!.localeCompare(a.dibeli_pada!)).find((b) => b.foto.length)?.foto ?? []),
      perBulan,
      dibeliBulanIni,
      saran: Math.max(0, bulatkan(perBulan - dibeliBulanIni)),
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
