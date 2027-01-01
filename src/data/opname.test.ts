import { expect, it } from 'vitest'
import { type Opname, baru, rapikan } from './model'
import { aksiOpname, hasilOpname, hitung, selisih } from './opname'

const beras = baru('produk', { nama: 'Beras', stok: 5, satuan: 'kg' })
const gula = baru('produk', { nama: 'Gula', stok: 2 })
const garam = baru('produk', { nama: 'Garam', stok: 3 })
const catat = (p: typeof beras, fisik: number) => hitung(p, fisik, [], '2027-01-01')
const draf = { [beras.id]: catat(beras, 3.5), [gula.id]: catat(gula, 2), sudahDihapus: catat(garam, 9) }

it('hanya mengubah stok yang dihitung dan berbeda, lalu mencatat riwayat', () => {
  const aksi = aksiOpname([beras, gula, garam], draf, '2027-01-01')
  const catatan = (aksi.at(-1) as { simpan: Opname }).simpan
  expect(aksi.slice(0, -1)).toEqual([
    { tabel: 'produk', simpan: { ...beras, stok: 3.5, koreksi: -1.5, hitung_id: catatan.id } },
    { tabel: 'produk', simpan: { ...gula, hitung_id: catatan.id } },
  ])
  expect(catatan.hasil.map((h) => [h.nama, h.tercatat, h.fisik])).toEqual([['Beras', 5, 3.5], ['Gula', 2, 2]])
  expect(rapikan('opname', JSON.parse(JSON.stringify(catatan)))).toEqual(catatan)
})
it('menerima hitungan nol dan menghitung selisih tanpa pecahan aneh', () => {
  expect(hasilOpname([gula], { [gula.id]: catat(gula, 0) })[0].fisik).toBe(0)
  expect(selisih({ tercatat: 0.3, fisik: 0.1 })).toBe(-0.2)
})
