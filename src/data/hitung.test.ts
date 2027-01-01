import { describe, expect, it } from 'vitest'
import { angka, cocok, geserBulan, keIso, kebiasaan, saranBelanja, pengingat, ringkasBarang, rupiah, tambahTahun, totalBelanja } from './hitung'
import { type Belanja, type Produk, baru } from './model'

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
  it('menjumlah harga kali banyaknya', () => {
    expect(totalBelanja([baru('belanja', { jumlah: 2.5, harga: 10000 }), baru('belanja', { jumlah: 3 })])).toBe(25000)
  })
})

describe('saran jumlah beli', () => {
  const beli = (nama: string, dibeli_pada: string, jumlah: number, lain = {}) =>
    baru('belanja', { nama, dibeli_pada, jumlah, satuan: 'kg', ...lain })
  const hitung = (...isi: ReturnType<typeof beli>[]) => kebiasaan({ belanja: isi, produk: [], opname: [] }, '2027-04')

  it('merata-ratakan tiga bulan terakhir dan mengurangi yang sudah dibeli bulan ini', () => {
    const [k] = hitung(
      beli('Beras', '2026-12-30', 99), beli('Beras', '2027-01-05', 10), beli('beras ', '2027-02-05', 5),
      beli('Beras', '2027-02-20', 5), beli('Beras', '2027-03-05', 10), beli('Beras', '2027-04-02', 4),
    )
    expect(k).toMatchObject({ perBulan: 10, sudahAda: 4, saran: 6 })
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
    const k = kebiasaan({ belanja: lama, produk: [p], opname: [] }, '2027-04')
    expect(saranBelanja(k, lama).map((x) => x.nama)).toEqual(['Beras Pandan'])
    expect(saranBelanja(k, [...lama, baru('belanja', { nama: 'x', produk_id: p.id })])).toEqual([])
  })
})

describe('kebutuhan dari stock opname', () => {
  const p = baru('produk', { nama: 'Beras', satuan: 'kg', stok: 3 })
  const hitung = (tanggal: string, fisik: number, beli_hari_itu = 0) =>
    baru('opname', { tanggal, hasil: [{ produk_id: p.id, nama: 'Beras', satuan: 'kg', tercatat: 0, fisik, beli_hari_itu, koreksi: 0, dasar: null }] })
  const beli = (dibeli_pada: string, jumlah: number) => baru('belanja', { nama: 'Beras', produk_id: p.id, satuan: 'kg', dibeli_pada, jumlah })
  const jalan = (opname: ReturnType<typeof hitung>[], belanja: ReturnType<typeof beli>[], produk = [p]) =>
    kebiasaan({ produk, opname, belanja }, '2027-04')[0]

  it('sisa 2, beli 10, tinggal 3: butuh 9 per bulan, ditambah stok aman 3', () => {
    expect(jalan([hitung('2027-04-02', 3), hitung('2027-03-03', 2)], [beli('2027-03-05', 10)]))
      .toMatchObject({ sumber: 'opname', perBulan: 9, sudahAda: 3, aman: 3, menipis: true, saran: 9 })
  })
  it('menyesuaikan jarak hari', () => {
    expect(jalan([hitung('2027-02-01', 2), hitung('2027-04-02', 2)], [beli('2027-03-05', 10)]).perBulan).toBe(5)
  })
  it('tidak menghitung dua kali belanja di hari opname', () => {
    // Hari pertama: 4 kg dibeli sebelum dihitung, 6 kg sesudahnya. Hari terakhir: 5 kg sebelum, 7 kg sesudah.
    const belanja = [beli('2027-03-03', 4), beli('2027-03-03', 6), beli('2027-04-02', 5), beli('2027-04-02', 7)]
    expect(jalan([hitung('2027-03-03', 4, 4), hitung('2027-04-02', 6, 5)], belanja).perBulan).toBe(9)
  })
  it('kembali ke rata-rata pembelian bila opname belum cukup atau tidak masuk akal', () => {
    const belanja = [beli('2027-03-05', 10)]
    for (const o of [
      [hitung('2027-03-03', 2)],
      [hitung('2027-03-25', 2), hitung('2027-04-02', 3)],
      [hitung('2026-12-31', 2), hitung('2027-04-02', 3)],
      [hitung('2027-03-03', 2), hitung('2027-04-02', 50)],
    ]) expect(jalan(o, belanja)).toMatchObject({ sumber: 'belanja', perBulan: 10 })
  })
  it('tidak menyarankan bila stok masih cukup', () => {
    expect(jalan([hitung('2027-03-03', 20), hitung('2027-04-02', 15)], [], [{ ...p, stok: 15 }])).toMatchObject({ perBulan: 5, menipis: false, saran: 0 })
  })
})

describe('stok aman', () => {
  const jalan = (isi: Partial<Produk>, belanja: Belanja[] = []) =>
    kebiasaan({ produk: [{ ...baru('produk', { nama: 'Gula', satuan: 'kg' }), ...isi }], belanja, opname: [] }, '2027-04')[0]
  const lalu = baru('belanja', { nama: 'Gula', satuan: 'kg', jumlah: 8, dibeli_pada: '2027-03-05' })

  it('memakai angka yang diisi, atau seperempat kebutuhan bulanan', () => {
    expect(jalan({ stok: 5, stok_min: 5 }, [lalu])).toMatchObject({ aman: 5, menipis: true, saran: 8 })
    expect(jalan({ stok: 2, stok_min: null }, [lalu])).toMatchObject({ aman: 2, menipis: true, saran: 8 })
    expect(jalan({ stok: 3, stok_min: null }, [lalu])).toMatchObject({ aman: 2, menipis: false })
  })
  it('tetap memberi saran tanpa riwayat', () => {
    expect(jalan({ stok: 1, stok_min: 2 })).toMatchObject({ sumber: 'belum', menipis: true, saran: 3 })
    expect(jalan({ stok: 0, stok_min: null })).toMatchObject({ menipis: true, saran: 1 })
    expect(jalan({ stok: 4, stok_min: null })).toMatchObject({ menipis: false, saran: 0 })
  })
  it('tidak mengingatkan bila stok aman diisi nol', () => {
    expect(jalan({ stok: 0, stok_min: 0 })).toMatchObject({ menipis: false, saran: 0 })
  })
  it('menaruh yang menipis di urutan pertama', () => {
    const produk = [baru('produk', { nama: 'Zaitun', stok: 0 })]
    const k = kebiasaan({ produk, belanja: [{ ...lalu, nama: 'Apel' }], opname: [] }, '2027-04')
    expect(saranBelanja(k, []).map((x) => x.nama)).toEqual(['Zaitun', 'Apel'])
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
