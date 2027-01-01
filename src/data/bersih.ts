import type { Aksi } from './gudang'
import { geserBulan } from './hitung'
import type { Data } from './model'

export type Kelompok = { kunci: string; judul: string; ket: string; aksi: Aksi[] }

/** Data yang kemungkinan sudah tidak dipakai. Tidak ada yang dihapus sebelum pengguna memilihnya. */
export function dataLama(data: Data, kini: string): Kelompok[] {
  const sejak = (bulan: number) => geserBulan(kini.slice(0, 7), -bulan) + kini.slice(7)
  const setengahTahun = sejak(6)
  const setahun = sejak(12)
  const duaTahun = sejak(24)
  const masihDipakai = new Set(
    data.belanja.filter((b) => !b.dibeli_pada || b.dibeli_pada >= setengahTahun).map((b) => b.produk_id),
  )
  return [
    {
      kunci: 'terjual', judul: 'Barang yang sudah terjual', ket: 'Hasil penjualannya ikut hilang dari ringkasan',
      aksi: data.barang.filter((b) => b.status === 'terjual').map((b): Aksi => ({ tabel: 'barang', hapus: b.id })),
    },
    {
      kunci: 'stok', judul: 'Stok kosong yang tidak dibeli lagi', ket: 'Tidak ada pembelian selama 6 bulan',
      aksi: data.produk
        .filter((p) => p.stok <= 0 && p.dibuat.slice(0, 10) < setengahTahun && !masihDipakai.has(p.id))
        .map((p): Aksi => ({ tabel: 'produk', hapus: p.id })),
    },
    {
      kunci: 'belanja', judul: 'Riwayat belanja lama', ket: 'Dibeli lebih dari 1 tahun lalu',
      aksi: data.belanja
        .filter((b) => b.dibeli_pada && b.dibeli_pada < setahun)
        .map((b): Aksi => ({ tabel: 'belanja', hapus: b.id })),
    },
    {
      kunci: 'catatan', judul: 'Catatan kendaraan lama', ket: 'Lebih dari 2 tahun lalu',
      aksi: data.catatan_kendaraan
        .filter((c) => c.tanggal < duaTahun)
        .map((c): Aksi => ({ tabel: 'catatan_kendaraan', hapus: c.id })),
    },
    {
      kunci: 'opname', judul: 'Riwayat stock opname lama', ket: 'Lebih dari 2 tahun lalu',
      aksi: data.opname.filter((o) => o.tanggal < duaTahun).map((o): Aksi => ({ tabel: 'opname', hapus: o.id })),
    },
  ].filter((k) => k.aksi.length)
}
