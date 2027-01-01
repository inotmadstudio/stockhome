import type { Aksi } from './gudang'
import { jumlahkan } from './hitung'
import { type Belanja, type HasilOpname, type Opname, type Produk, baru } from './model'

/**
 * Hasil hitung satu barang beserta keadaan catatan pada saat dihitung. Pembelian atau opname orang
 * lain yang masuk sesudahnya tidak ikut dianggap selisih.
 */
export type Hitungan = { fisik: number; tercatat: number; koreksi: number; dasar: string | null; beli: number }
/** Per id stok. Stok yang belum dihitung tidak ada di sini. */
export type Draf = Record<string, Hitungan>

const KUNCI = 'stockhome:v1:opname-draf'

/** Hitungan yang belum selesai disimpan di perangkat, supaya bisa dilanjutkan nanti. */
export function bacaDraf(): Draf {
  try {
    const isi: Draf = JSON.parse(localStorage.getItem(KUNCI) ?? '{}') ?? {}
    return Object.fromEntries(Object.entries(isi).filter(([, h]) => Number.isFinite(h?.fisik) && h.dasar !== undefined))
  } catch {
    return {}
  }
}
export const simpanDraf = (d: Draf) => localStorage.setItem(KUNCI, JSON.stringify(d))
export const buangDraf = () => localStorage.removeItem(KUNCI)

export const hitung = (p: Produk, fisik: number, belanja: Belanja[], tanggal: string): Hitungan => ({
  fisik,
  tercatat: p.stok,
  koreksi: p.koreksi,
  dasar: p.hitung_id,
  beli: jumlahkan(belanja.filter((b) => b.produk_id === p.id && b.dibeli_pada === tanggal), (b) => b.jumlah),
})

/** Pengurangan tanpa sisa pecahan biner, misalnya 0,3 - 0,1. */
export const selisih = (h: { tercatat: number; fisik: number }) => Math.round((h.fisik - h.tercatat) * 1000) / 1000

export const hasilOpname = (produk: Produk[], draf: Draf): HasilOpname[] =>
  produk.flatMap((p) => {
    const h = draf[p.id]
    if (!h) return []
    return [{
      produk_id: p.id, nama: p.nama, satuan: p.satuan, tercatat: h.tercatat, fisik: h.fisik,
      beli_hari_itu: h.beli, koreksi: h.koreksi, dasar: h.dasar,
    }]
  })

/** Stok setelah memakai hasil hitung `h` dari opname `id`. Pembelian sesudah dihitung tetap ikut. */
function pakai(p: Produk, h: { fisik: number; tercatat: number; koreksi: number }, id: string): Aksi {
  const koreksi = h.koreksi + selisih(h)
  return { tabel: 'produk', simpan: { ...p, koreksi, stok: Math.max(0, p.stok + koreksi - p.koreksi), hitung_id: id } }
}

/** Menyesuaikan stok yang dihitung dan mencatat riwayatnya. Stok yang tidak dihitung tidak berubah. */
export function aksiOpname(produk: Produk[], draf: Draf, tanggal: string, oleh = ''): Aksi[] {
  const opname = baru('opname', { tanggal, oleh, hasil: hasilOpname(produk, draf) })
  return [
    ...produk.flatMap((p) => (draf[p.id] ? pakai(p, draf[p.id], opname.id) : [])),
    { tabel: 'opname', simpan: opname },
  ]
}

export type Bentrok = { produk: Produk; pilihan: { opname: Opname; hasil: HasilOpname }[] }

/**
 * Barang yang dihitung berbeda oleh dua orang tanpa saling mengetahui. Tidak perlu ditanyakan lagi
 * bila barangnya sudah dihitung ulang sesudah itu.
 */
export function bentrokOpname(produk: Produk[], opname: Opname[]): Bentrok[] {
  const hitungan = (p: Produk) =>
    opname.flatMap((o) => o.hasil.filter((h) => h.produk_id === p.id && !h.batal).map((hasil) => ({ opname: o, hasil })))
  return produk.flatMap((p) => {
    if (!p.hitung_id) return []
    const semua = hitungan(p)
    const terakhir = semua.find((x) => x.opname.id === p.hitung_id)
    if (!terakhir) return []
    const pilihan = semua
      .filter((x) => x.hasil.dasar === terakhir.hasil.dasar)
      .sort((a, b) => a.opname.dibuat.localeCompare(b.opname.dibuat))
    return pilihan.some((x) => selisih(x.hasil) !== selisih(terakhir.hasil)) ? [{ produk: p, pilihan }] : []
  })
}

/** Memakai hitungan yang dipilih dan menandai yang lain sebagai batal. */
export const aksiPilih = ({ produk, pilihan }: Bentrok, id: string): Aksi[] =>
  pilihan.map(({ opname, hasil }) =>
    opname.id === id
      ? pakai(produk, hasil, id)
      : {
          tabel: 'opname',
          simpan: { ...opname, hasil: opname.hasil.map((h) => (h.produk_id === produk.id ? { ...h, batal: true } : h)) },
        },
  )
