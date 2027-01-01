import { expect, it } from 'vitest'
import { dataLama } from './bersih'
import { type Baris, type Tabel, baru, dataKosong } from './model'

it('hanya mengusulkan data yang benar-benar lama atau terjual, tanpa riwayat kendaraan', () => {
  const tua = <T extends Tabel>(b: Baris<T>) => ({ ...b, dibuat: '2025-01-01T00:00:00Z' })
  const habis = tua<'produk'>(baru('produk', { nama: 'Habis', stok: 0 }))
  const dibeli = tua<'produk'>(baru('produk', { nama: 'Masih dibeli', stok: 0 }))
  const ada = tua<'produk'>(baru('produk', { nama: 'Masih ada', stok: 2 }))
  const baruHabis = { ...baru('produk', { nama: 'Baru', stok: 0 }), dibuat: '2027-01-01T00:00:00Z' }
  const lama = baru('belanja', { nama: 'lama', dibeli_pada: '2026-09-30', produk_id: habis.id })
  const terjual = baru('barang', { status: 'terjual' })
  const nota = baru('catatan_kendaraan', { kendaraan_id: crypto.randomUUID(), tanggal: '2024-12-31', tipe: 'bbm' })
  const opnameLama = baru('opname', { tanggal: '2026-09-30' })
  const hasil = dataLama({
    ...dataKosong(),
    produk: [habis, dibeli, ada, baruHabis],
    belanja: [
      lama,
      baru('belanja', { nama: 'batas', dibeli_pada: '2026-10-01' }),
      baru('belanja', { nama: 'perlu' }),
      baru('belanja', { nama: 'x', dibeli_pada: '2026-11-01', produk_id: dibeli.id }),
    ],
    opname: [opnameLama, baru('opname', { tanggal: '2026-10-01' })],
    barang: [terjual, baru('barang', { status: 'dimiliki' })],
    catatan_kendaraan: [nota, { ...nota, id: crypto.randomUUID(), tanggal: '2025-01-01' }],
  }, '2027-01-01')
  expect(hasil.map((k) => [k.kunci, k.aksi.map((a) => 'hapus' in a && a.hapus)])).toEqual([
    ['terjual', [terjual.id]], ['stok', [habis.id]], ['belanja', [lama.id]], ['opname', [opnameLama.id]],
  ])
  expect(dataLama(dataKosong(), '2027-01-01')).toEqual([])
})
