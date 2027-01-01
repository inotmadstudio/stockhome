import type { Aksi } from './gudang'
import { awalRiwayat } from './hitung'
import type { Data } from './model'

export type Kelompok = { kunci: string; judul: string; ket: string; aksi: Aksi[] }

/**
 * Data yang kemungkinan sudah tidak dipakai. Tidak ada yang dihapus sebelum pengguna memilihnya.
 * Riwayat kendaraan tidak pernah ditawarkan: disimpan selama kendaraannya belum dihapus.
 */
export function dataLama(data: Data, kini: string): Kelompok[] {
  const riwayat = awalRiwayat(kini.slice(0, 7))
  const masihDipakai = new Set(
    data.belanja.filter((b) => !b.dibeli_pada || b.dibeli_pada >= riwayat).map((b) => b.produk_id),
  )
  return [
    {
      kunci: 'terjual', judul: 'Barang yang sudah terjual', ket: 'Hasil penjualannya ikut hilang dari ringkasan',
      aksi: data.barang.filter((b) => b.status === 'terjual').map((b): Aksi => ({ tabel: 'barang', hapus: b.id })),
    },
    {
      kunci: 'stok', judul: 'Stok kosong yang tidak dibeli lagi', ket: 'Tidak ada pembelian selama 3 bulan',
      aksi: data.produk
        .filter((p) => p.stok <= 0 && p.dibuat.slice(0, 10) < riwayat && !masihDipakai.has(p.id))
        .map((p): Aksi => ({ tabel: 'produk', hapus: p.id })),
    },
    {
      kunci: 'belanja', judul: 'Riwayat belanja lama', ket: 'Lebih dari 3 bulan, tidak lagi dipakai untuk saran. Total belanja bulannya ikut hilang',
      aksi: data.belanja
        .filter((b) => b.dibeli_pada && b.dibeli_pada < riwayat)
        .map((b): Aksi => ({ tabel: 'belanja', hapus: b.id })),
    },
    {
      kunci: 'opname', judul: 'Riwayat stock opname lama', ket: 'Lebih dari 3 bulan, tidak lagi dipakai untuk saran',
      aksi: data.opname.filter((o) => o.tanggal < riwayat).map((o): Aksi => ({ tabel: 'opname', hapus: o.id })),
    },
  ].filter((k) => k.aksi.length)
}
