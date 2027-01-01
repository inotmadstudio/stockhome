import writeXlsxFile from 'write-excel-file/browser'
import type { Data } from './model'

type Sel = string | number | null
const kepala = (...judul: string[]) => judul.map((value) => ({ value, fontWeight: 'bold' as const }))

/** Salinan yang mudah dibaca manusia, satu lembar untuk tiap jenis data. */
export function buatExcel(data: Data): Promise<Blob> {
  const kendaraan = new Map(data.kendaraan.map((k) => [k.id, k.nama]))
  const lembar = (sheet: string, judul: string[], isi: Sel[][]) => ({
    sheet,
    data: [kepala(...judul), ...isi.map((b) => b.map((s) => (s === '' ? null : s)))],
    columns: judul.map(() => ({ width: 20 })),
  })
  return writeXlsxFile([
    lembar('Belanja', ['Tanggal beli', 'Barang', 'Jumlah', 'Satuan', 'Harga satuan', 'Total'],
      data.belanja.map((b) => [b.dibeli_pada ?? 'Belum dibeli', b.nama, b.jumlah, b.satuan, b.harga, b.harga === null ? null : b.harga * b.jumlah])),
    lembar('Stok', ['Barang', 'Kategori', 'Stok', 'Satuan', 'Stok aman', 'Harga terakhir'],
      data.produk.map((p) => [p.nama, p.kategori, p.stok, p.satuan, p.stok_min ?? 'otomatis', p.harga_terakhir])),
    lembar('Stock opname', ['Tanggal', 'Barang', 'Tercatat', 'Hasil hitung', 'Selisih', 'Satuan'],
      data.opname.flatMap((o) => o.hasil.map((h) => [o.tanggal, h.nama, h.tercatat, h.fisik, h.fisik - h.tercatat, h.satuan]))),
    lembar('Kendaraan', ['Nama', 'Jenis', 'Nomor polisi', 'Tahun', 'Kilometer', 'Pajak berikutnya', 'STNK berikutnya', 'Servis berikutnya', 'Servis di km'],
      data.kendaraan.map((k) => [k.nama, k.jenis, k.plat, k.tahun, k.km, k.pajak_berikutnya, k.stnk_berikutnya, k.servis_berikutnya, k.servis_km])),
    lembar('Catatan kendaraan', ['Tanggal', 'Kendaraan', 'Jenis', 'Biaya', 'Kilometer', 'Liter', 'Keterangan'],
      data.catatan_kendaraan.map((c) => [c.tanggal, kendaraan.get(c.kendaraan_id) ?? null, c.tipe, c.biaya, c.km, c.liter, c.keterangan])),
    lembar('Barang rumah', ['Barang', 'Kategori', 'Lokasi', 'Tanggal beli', 'Harga beli', 'Harga jual', 'Status', 'Tanggal terjual', 'Catatan'],
      data.barang.map((b) => [b.nama, b.kategori, b.lokasi, b.tanggal_beli, b.harga_beli, b.harga_jual, b.status, b.tanggal_jual, b.catatan])),
  ]).toBlob()
}
