import { describe, expect, it } from 'vitest'
import { angka, cocok, geserBulan, keIso, pengingat, perluDibeli, ringkasBarang, rupiah, tambahTahun, totalBelanja } from './hitung'
import { baru } from './model'

describe('tanggal dan angka', () => {
  it('memakai tanggal lokal dan menggeser bulan lewat tahun', () => {
    expect(keIso(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01')
    expect(geserBulan('2027-01', -1)).toBe('2026-12')
    expect(geserBulan('2026-12', 1)).toBe('2027-01')
  })
  it('menangani 29 Februari', () => {
    expect(tambahTahun('2028-02-29', 1)).toBe('2029-02-28')
    expect(tambahTahun('2027-03-15', 5)).toBe('2032-03-15')
  })
  it('menulis rupiah dan angka gaya Indonesia', () => {
    expect(rupiah(1250000)).toBe('Rp1.250.000')
    expect(rupiah(-5000)).toBe('-Rp5.000')
    expect(angka(1.5)).toBe('1,5')
  })
})

describe('belanja', () => {
  const beras = baru('produk', { nama: 'Beras', stok: 1, stok_min: 2 })
  const gula = baru('produk', { nama: 'Gula', stok: 5, stok_min: 1 })
  const garam = baru('produk', { nama: 'Garam', stok: 0, stok_min: 0 })
  it('hanya mengusulkan barang menipis yang belum ada di daftar', () => {
    expect(perluDibeli([beras, gula, garam], [])).toEqual([beras])
    const ada = baru('belanja', { nama: 'Beras', produk_id: beras.id })
    expect(perluDibeli([beras], [ada])).toEqual([])
    expect(perluDibeli([beras], [{ ...ada, dibeli_pada: '2027-01-01' }])).toEqual([beras])
  })
  it('menjumlah harga kali banyaknya', () => {
    expect(totalBelanja([baru('belanja', { jumlah: 2.5, harga: 10000 }), baru('belanja', { jumlah: 3 })])).toBe(25000)
  })
})

describe('pengingat kendaraan', () => {
  it('menampilkan yang dekat atau lewat, yang paling mendesak dulu', () => {
    const motor = baru('kendaraan', { nama: 'Motor', pajak_berikutnya: '2027-01-31', stnk_berikutnya: '2027-02-01', km: 9800, servis_km: 10000 })
    const mobil = baru('kendaraan', { nama: 'Mobil', pajak_berikutnya: '2026-12-30', servis_km: 5000 })
    const hasil = pengingat([motor, mobil], '2027-01-01')
    expect(hasil.map((p) => [p.kendaraan.nama, p.judul, p.lewat])).toEqual([
      ['Mobil', 'Pajak tahunan', true],
      ['Motor', 'Servis', false],
      ['Motor', 'Pajak tahunan', false],
    ])
    expect(hasil[1].ket).toBe('200 km lagi')
  })
})

describe('barang', () => {
  it('memisahkan yang dimiliki dan terjual, tanpa menebak harga kosong', () => {
    const r = ringkasBarang([
      baru('barang', { harga_beli: 3_000_000, harga_jual: 2_000_000, status: 'dimiliki' }),
      baru('barang', { harga_beli: 1_000_000, harga_jual: 700_000, status: 'terjual' }),
      baru('barang', { harga_jual: 50_000, status: 'terjual' }),
    ])
    expect(r).toMatchObject({ beli: 3_000_000, jual: 2_000_000, hasilJual: 750_000, selisih: -300_000 })
  })
  it('mencari per kata di semua kolom', () => {
    expect(cocok('tv tamu', 'TV LED', 'Ruang tamu')).toBe(true)
    expect(cocok('tv dapur', 'TV LED', 'Ruang tamu')).toBe(false)
    expect(cocok('', 'apa saja')).toBe(true)
  })
})
