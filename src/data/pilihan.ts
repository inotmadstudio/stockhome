import type { Aksi } from './gudang'
import { type Baris, type Data, type Tabel, baru } from './model'

/** Isi menu yang bisa diubah pengguna. `kolom` adalah tempat nilainya dipakai. */
export const MENU_PILIHAN = {
  kategori_stok: {
    judul: 'Kategori stok',
    kolom: [['produk', 'kategori']],
    bawaan: ['Bahan pokok', 'Bumbu dapur', 'Sayur dan buah', 'Lauk', 'Minuman', 'Camilan', 'Kebersihan', 'Perawatan diri', 'Kebutuhan bayi', 'Obat'],
  },
  satuan: {
    judul: 'Satuan',
    kolom: [['produk', 'satuan'], ['belanja', 'satuan']],
    bawaan: ['kg', 'gram', 'liter', 'botol', 'bungkus', 'dus', 'butir', 'buah', 'sachet', 'tabung'],
  },
  kategori_barang: {
    judul: 'Kategori barang rumah',
    kolom: [['barang', 'kategori']],
    bawaan: ['Elektronik', 'Perabot', 'Peralatan dapur', 'Perkakas', 'Hobi', 'Mainan', 'Pakaian', 'Perhiasan'],
  },
  lokasi: {
    judul: 'Lokasi barang',
    kolom: [['barang', 'lokasi']],
    bawaan: ['Ruang tamu', 'Ruang keluarga', 'Kamar utama', 'Kamar anak', 'Dapur', 'Garasi', 'Gudang'],
  },
  jenis_kendaraan: { judul: 'Jenis kendaraan', kolom: [['kendaraan', 'jenis']], bawaan: ['Motor', 'Mobil', 'Lainnya'] },
  /** Servis, BBM, pajak, dan STNK tidak ada di sini karena dipakai oleh pengingat. */
  tipe_catatan: { judul: 'Jenis catatan kendaraan', kolom: [['catatan_kendaraan', 'tipe']], bawaan: ['Parkir dan tol', 'Cuci', 'Aksesori'] },
} as const satisfies Record<string, { judul: string; kolom: readonly (readonly [Tabel, string])[]; bawaan: readonly string[] }>

export type Menu = keyof typeof MENU_PILIHAN

const kunci = (s: string) => s.trim().toLowerCase()
const catatan = (data: Data, menu: Menu, nama: string) =>
  data.pilihan.filter((p) => p.menu === menu && kunci(p.nama) === kunci(nama))

/** Pilihan yang tampil di menu: bawaan dan tambahan, tanpa yang dihapus. */
export function isiMenu(data: Data, menu: Menu): string[] {
  const nama = new Map<string, string>()
  for (const p of data.pilihan) if (p.menu === menu && !p.dihapus) nama.set(kunci(p.nama), p.nama)
  for (const n of MENU_PILIHAN[menu].bawaan) if (!catatan(data, menu, n).length) nama.set(kunci(n), n)
  return [...nama.values()].sort((a, b) => a.localeCompare(b, 'id'))
}

const atur = (data: Data, menu: Menu, nama: string, dihapus: boolean): Aksi[] => {
  const ada = catatan(data, menu, nama)
  return ada.length
    ? ada.map((p): Aksi => ({ tabel: 'pilihan', simpan: { ...p, nama: nama.trim(), dihapus } }))
    : [{ tabel: 'pilihan', simpan: baru('pilihan', { menu, nama: nama.trim(), dihapus }) }]
}

const pemakai = (data: Data, menu: Menu, nama: string) =>
  MENU_PILIHAN[menu].kolom.flatMap(([tabel, kolom]) =>
    (data[tabel] as Baris<Tabel>[])
      .filter((b) => kunci((b as unknown as Record<string, string>)[kolom]) === kunci(nama))
      .map((baris) => ({ tabel, kolom, baris })),
  )

export const jumlahPemakai = (data: Data, menu: Menu, nama: string) => pemakai(data, menu, nama).length

export const tambahPilihan = (data: Data, menu: Menu, nama: string) => atur(data, menu, nama, false)

/** Data yang sudah memakai pilihan ini tidak berubah. */
export const hapusPilihan = (data: Data, menu: Menu, nama: string) => atur(data, menu, nama, true)

/** Mengganti nama di menu dan di semua data yang memakainya. */
export function gantiPilihan(data: Data, menu: Menu, lama: string, namaBaru: string): Aksi[] {
  const hasil = namaBaru.trim()
  return [
    ...(kunci(lama) === kunci(hasil) ? [] : atur(data, menu, lama, true)),
    ...atur(data, menu, hasil, false),
    ...pemakai(data, menu, lama).map(({ tabel, kolom, baris }) => ({ tabel, simpan: { ...baris, [kolom]: hasil } }) as Aksi),
  ]
}
