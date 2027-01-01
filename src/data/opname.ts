import type { Aksi } from './gudang'
import { jumlahkan } from './hitung'
import { type Belanja, type HasilOpname, type Produk, baru } from './model'

/** Hasil hitung fisik per id stok. Stok yang belum dihitung tidak ada di sini. */
export type Draf = Record<string, number>

const KUNCI = 'stockhome:v1:opname-draf'

/** Hitungan yang belum selesai disimpan di perangkat, supaya bisa dilanjutkan nanti. */
export function bacaDraf(): Draf {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) ?? '{}') ?? {}
  } catch {
    return {}
  }
}
export const simpanDraf = (d: Draf) => localStorage.setItem(KUNCI, JSON.stringify(d))
export const buangDraf = () => localStorage.removeItem(KUNCI)

/** Pengurangan tanpa sisa pecahan biner, misalnya 0,3 - 0,1. */
export const selisih = (h: { tercatat: number; fisik: number }) => Math.round((h.fisik - h.tercatat) * 1000) / 1000

export const hasilOpname = (produk: Produk[], draf: Draf, belanja: Belanja[], tanggal: string): HasilOpname[] =>
  produk
    .filter((p) => draf[p.id] !== undefined)
    .map((p) => ({
      produk_id: p.id, nama: p.nama, satuan: p.satuan, tercatat: p.stok, fisik: draf[p.id],
      beli_hari_itu: jumlahkan(belanja.filter((b) => b.produk_id === p.id && b.dibeli_pada === tanggal), (b) => b.jumlah),
    }))

/** Menyesuaikan stok yang berbeda dan mencatat riwayatnya. Stok yang tidak dihitung tidak berubah. */
export function aksiOpname(produk: Produk[], draf: Draf, belanja: Belanja[], tanggal: string): Aksi[] {
  const hasil = hasilOpname(produk, draf, belanja, tanggal)
  const berubah = produk.filter((p) => draf[p.id] !== undefined && draf[p.id] !== p.stok)
  return [
    ...berubah.map((p): Aksi => ({ tabel: 'produk', simpan: { ...p, stok: draf[p.id] } })),
    { tabel: 'opname', simpan: baru('opname', { tanggal, hasil }) },
  ]
}
