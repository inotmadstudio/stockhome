import { describe, expect, it } from 'vitest'
import { angka, cocok, geserBulan, keIso, kebiasaan, saranBelanja, pengingat, perluDibeli, ringkasBarang, rupiah, tambahTahun, totalBelanja } from './hitung'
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

describe('saran jumlah beli', () => {
  const beli = (nama: string, dibeli_pada: string, jumlah: number, lain = {}) =>
    baru('belanja', { nama, dibeli_pada, jumlah, satuan: 'kg', ...lain })
  const hitung = (...isi: ReturnType<typeof beli>[]) => kebiasaan(isi, [], '2027-04')

  it('merata-ratakan tiga bulan terakhir dan mengurangi yang sudah dibeli bulan ini', () => {
    const [k] = hitung(
      beli('Beras', '2026-12-30', 99), beli('Beras', '2027-01-05', 10), beli('beras ', '2027-02-05', 5),
      beli('Beras', '2027-02-20', 5), beli('Beras', '2027-03-05', 10), beli('Beras', '2027-04-02', 4),
    )
    expect(k).toMatchObject({ perBulan: 10, dibeliBulanIni: 4, saran: 6 })
  })
  it('memakai bulan yang ada saja bila riwayat masih pendek', () => {
    expect(hitung(beli('Gula', '2027-03-10', 2))[0].perBulan).toBe(2)
    expect(hitung(beli('Gula', '2027-04-10', 2))).toEqual([])
  })
  it('menghitung bulan kosong dan membulatkan ke atas untuk barang utuh', () => {
    expect(hitung(beli('Sabun', '2027-01-10', 4))[0].perBulan).toBe(2)
    expect(hitung(beli('Sabun', '2027-02-10', 3))[0].perBulan).toBe(2)
    expect(hitung(beli('Daging', '2027-02-10', 1.5), beli('Daging', '2027-03-10', 1))[0].perBulan).toBe(1.3)
  })
  it('melupakan barang yang sudah lama tidak dibeli dan tidak mencampur satuan', () => {
    expect(hitung(beli('Popok', '2026-10-10', 4))).toEqual([])
    expect(hitung(beli('Gula', '2027-02-10', 500, { satuan: 'gram' }), beli('Gula', '2027-03-10', 1))[0].perBulan).toBe(1)
  })
  it('mengikuti nama baru barang dan melewatkan yang sudah ada di daftar atau terpenuhi', () => {
    const p = baru('produk', { nama: 'Beras Pandan', satuan: 'kg' })
    const lama = [beli('Beras', '2027-03-05', 10, { produk_id: p.id }), beli('Gula', '2027-03-05', 1), beli('Gula', '2027-04-05', 1)]
    const k = kebiasaan(lama, [p], '2027-04')
    expect(saranBelanja(k, lama).map((x) => x.nama)).toEqual(['Beras Pandan'])
    expect(saranBelanja(k, [...lama, baru('belanja', { nama: 'x', produk_id: p.id })])).toEqual([])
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
