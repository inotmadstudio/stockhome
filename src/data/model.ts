type Dasar = {
  id: string
  dibuat: string
  /** Id foto; berkasnya diurus oleh data/foto.ts. */
  foto: string[]
}

export type Produk = Dasar & {
  nama: string
  kategori: string
  satuan: string
  stok: number
  /** Stok aman. Kosong berarti dihitung otomatis dari pemakaian; nol berarti tidak diingatkan. */
  stok_min: number | null
  /** Bagian stok yang berasal dari hitungan fisik; lihat gabung.ts. */
  koreksi: number
  /** Stock opname terakhir yang menghitung stok ini. */
  hitung_id: string | null
  harga_terakhir: number | null
}
export type Belanja = Dasar & {
  produk_id: string | null
  nama: string
  jumlah: number
  satuan: string
  /** Harga per satuan. */
  harga: number | null
  /** Kosong berarti masih perlu dibeli. */
  dibeli_pada: string | null
}
export type Kendaraan = Dasar & {
  nama: string
  jenis: string
  plat: string
  tahun: number | null
  km: number | null
  pajak_berikutnya: string | null
  stnk_berikutnya: string | null
  servis_berikutnya: string | null
  servis_km: number | null
}
export type Catatan = Dasar & {
  kendaraan_id: string
  tipe: string
  tanggal: string
  km: number | null
  liter: number | null
  biaya: number | null
  keterangan: string
}
export type Barang = Dasar & {
  nama: string
  kategori: string
  lokasi: string
  tanggal_beli: string | null
  harga_beli: number | null
  /** Perkiraan selama masih dimiliki, harga sebenarnya setelah terjual. */
  harga_jual: number | null
  status: string
  tanggal_jual: string | null
  catatan: string
}

export type HasilOpname = {
  produk_id: string
  nama: string
  satuan: string
  tercatat: number
  fisik: number
  /** Pembelian bertanggal sama yang sudah ikut terhitung, supaya tidak dihitung dua kali. */
  beli_hari_itu: number
  /** Koreksi dan opname terakhir barang ini ketika dihitung. */
  koreksi: number
  dasar: string | null
  /** Tidak dipilih ketika dua orang menghitung berbeda. */
  batal?: boolean
}
export type Opname = Dasar & { tanggal: string; oleh: string; hasil: HasilOpname[] }

/** Perubahan pengguna atas isi sebuah menu; lihat pilihan.ts. */
export type Pilihan = Dasar & { menu: string; nama: string; dihapus: boolean }

export type Data = {
  produk: Produk[]
  belanja: Belanja[]
  kendaraan: Kendaraan[]
  catatan_kendaraan: Catatan[]
  barang: Barang[]
  opname: Opname[]
  pilihan: Pilihan[]
}
export type Tabel = keyof Data
export type Baris<T extends Tabel> = Data[T][number]

type Jenis = 'teks' | 'teks?' | 'angka' | 'angka?' | 'tanggal' | 'tanggal?' | 'hasil' | 'ya'

const KOLOM: { [T in Tabel]: Record<Exclude<keyof Baris<T>, keyof Dasar>, Jenis> } = {
  produk: { nama: 'teks', kategori: 'teks', satuan: 'teks', stok: 'angka', stok_min: 'angka?', koreksi: 'angka', hitung_id: 'teks?', harga_terakhir: 'angka?' },
  belanja: { produk_id: 'teks?', nama: 'teks', jumlah: 'angka', satuan: 'teks', harga: 'angka?', dibeli_pada: 'tanggal?' },
  kendaraan: {
    nama: 'teks', jenis: 'teks', plat: 'teks', tahun: 'angka?', km: 'angka?',
    pajak_berikutnya: 'tanggal?', stnk_berikutnya: 'tanggal?', servis_berikutnya: 'tanggal?', servis_km: 'angka?',
  },
  catatan_kendaraan: {
    kendaraan_id: 'teks', tipe: 'teks', tanggal: 'tanggal', km: 'angka?', liter: 'angka?', biaya: 'angka?', keterangan: 'teks',
  },
  barang: {
    nama: 'teks', kategori: 'teks', lokasi: 'teks', tanggal_beli: 'tanggal?', harga_beli: 'angka?', harga_jual: 'angka?',
    status: 'teks', tanggal_jual: 'tanggal?', catatan: 'teks',
  },
  opname: { tanggal: 'tanggal', oleh: 'teks', hasil: 'hasil' },
  pilihan: { menu: 'teks', nama: 'teks', dihapus: 'ya' },
}

export const TABEL = Object.keys(KOLOM) as Tabel[]

export const dataKosong = (): Data => ({ produk: [], belanja: [], kendaraan: [], catatan_kendaraan: [], barang: [], opname: [], pilihan: [] })

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Tanggal kalender yang benar-benar ada, dalam bentuk YYYY-MM-DD. */
function tanggalSah(nilai: unknown): string | null {
  if (typeof nilai !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(nilai)) return null
  const d = new Date(nilai + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(nilai) ? nilai : null
}

const rapikanHasil = (nilai: unknown): HasilOpname[] =>
  (Array.isArray(nilai) ? nilai : []).flatMap((h) =>
    h && typeof h.nama === 'string' && Number.isFinite(h.tercatat) && Number.isFinite(h.fisik)
      ? {
          produk_id: String(h.produk_id ?? ''), nama: h.nama, satuan: String(h.satuan ?? ''),
          tercatat: h.tercatat, fisik: h.fisik, beli_hari_itu: Number(h.beli_hari_itu) || 0,
          koreksi: Number(h.koreksi) || 0, dasar: typeof h.dasar === 'string' ? h.dasar : null,
          ...(h.batal === true && { batal: true }),
        }
      : [],
  )

/**
 * Merapikan baris dari database atau berkas cadangan ke bentuk yang dikenal aplikasi.
 * Mengembalikan null bila baris tidak bisa dipakai.
 */
export function rapikan<T extends Tabel>(tabel: T, mentah: unknown): Baris<T> | null {
  if (typeof mentah !== 'object' || mentah === null) return null
  const m = mentah as Record<string, unknown>
  if (typeof m.id !== 'string' || !UUID.test(m.id)) return null
  const dibuat = typeof m.dibuat === 'string' && !Number.isNaN(Date.parse(m.dibuat)) ? m.dibuat : new Date(0).toISOString()
  const foto = Array.isArray(m.foto) ? m.foto.filter((f) => typeof f === 'string' && UUID.test(f)) : []
  const hasil: Record<string, unknown> = { id: m.id, dibuat, foto }
  for (const [kolom, jenis] of Object.entries(KOLOM[tabel]) as [string, Jenis][]) {
    const nilai = m[kolom]
    if (jenis === 'ya') {
      hasil[kolom] = nilai === true
    } else if (jenis === 'hasil') {
      hasil[kolom] = rapikanHasil(nilai)
    } else if (jenis.startsWith('teks')) {
      hasil[kolom] = typeof nilai === 'string' ? nilai : jenis === 'teks' ? '' : null
    } else if (jenis.startsWith('tanggal')) {
      hasil[kolom] = tanggalSah(nilai)
      if (jenis === 'tanggal' && hasil[kolom] === null) return null
    } else {
      const angka = nilai === null || nilai === undefined || nilai === '' ? NaN : Number(nilai)
      hasil[kolom] = Number.isFinite(angka) ? angka : jenis === 'angka' ? 0 : null
    }
  }
  for (const acuan of ['produk_id', 'kendaraan_id', 'hitung_id']) {
    if (acuan in hasil && !UUID.test(String(hasil[acuan]))) {
      if (acuan === 'kendaraan_id') return null
      hasil[acuan] = null
    }
  }
  return hasil as Baris<T>
}

/** Baris baru dengan nilai awal; kolom yang tidak disebut diisi kosong. */
export function baru<T extends Tabel>(tabel: T, isi: Partial<Baris<T>>): Baris<T> {
  const baris = rapikan(tabel, { ...isi, id: crypto.randomUUID(), dibuat: new Date().toISOString() })
  if (!baris) throw new Error(`Data ${tabel} tidak lengkap`)
  return baris
}
