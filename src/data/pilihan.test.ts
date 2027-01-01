import { expect, it } from 'vitest'
import { Gudang } from './gudang'
import { baru } from './model'
import { gantiPilihan, hapusPilihan, isiMenu, jumlahPemakai, tambahPilihan } from './pilihan'

const gudang = () => {
  const g = new Gudang({ getItem: () => null, setItem: () => {}, removeItem: () => {} })
  g.lakukan([
    { tabel: 'produk', simpan: baru('produk', { nama: 'Beras', satuan: 'kg' }) },
    { tabel: 'belanja', simpan: baru('belanja', { nama: 'Beras', satuan: 'kg' }) },
  ])
  return g
}

it('menambah tanpa kembar, dan menghapus tanpa mengubah data', () => {
  const g = gudang()
  g.lakukan(tambahPilihan(g.data, 'satuan', ' Karung '))
  g.lakukan(tambahPilihan(g.data, 'satuan', 'karung'))
  expect(isiMenu(g.data, 'satuan').filter((s) => s.toLowerCase() === 'karung')).toEqual(['karung'])
  g.lakukan(hapusPilihan(g.data, 'satuan', 'kg'))
  expect(isiMenu(g.data, 'satuan')).not.toContain('kg')
  expect(g.data.produk[0].satuan).toBe('kg')
  g.lakukan(tambahPilihan(g.data, 'satuan', 'kg'))
  expect(isiMenu(g.data, 'satuan')).toContain('kg')
})

it('mengganti nama bersama semua data yang memakainya, dan bisa diurungkan', () => {
  const g = gudang()
  expect(jumlahPemakai(g.data, 'satuan', 'kg')).toBe(2)
  const balik = g.lakukan(gantiPilihan(g.data, 'satuan', 'kg', 'kilogram'))
  expect(isiMenu(g.data, 'satuan')).toContain('kilogram')
  expect(isiMenu(g.data, 'satuan')).not.toContain('kg')
  expect([g.data.produk[0].satuan, g.data.belanja[0].satuan]).toEqual(['kilogram', 'kilogram'])
  g.urungkan(balik!)
  expect([g.data.produk[0].satuan, isiMenu(g.data, 'satuan').includes('kg')]).toEqual(['kg', true])
  g.lakukan(gantiPilihan(g.data, 'satuan', 'kg', 'KG'))
  expect(isiMenu(g.data, 'satuan').filter((s) => s.toLowerCase() === 'kg')).toEqual(['KG'])
})
