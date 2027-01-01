import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Awan, Gudang, bacaCadangan, buatCadangan } from './gudang'
import { type Tabel, baru, rapikan } from './model'

function memori() {
  const isi = new Map<string, string>()
  return {
    getItem: (k: string) => isi.get(k) ?? null,
    setItem: (k: string, v: string) => void isi.set(k, v),
    removeItem: (k: string) => void isi.delete(k),
  }
}

function awanPalsu() {
  const isi = new Map<string, Record<string, unknown>>()
  let putus = false
  const cek = () => { if (putus) throw new Error('offline') }
  const awan: Awan = {
    async tarik(t) { cek(); return [...isi].filter(([k]) => k.startsWith(t + '/')).map(([, v]) => v) },
    async kirim(t, baris) { cek(); for (const b of baris) isi.set(`${t}/${(b as { id: string }).id}`, { ...b }) },
    async hapus(t, id) { cek(); id.forEach((i) => isi.delete(`${t}/${i}`)) },
  }
  return { awan, isi, putuskan: (v: boolean) => { putus = v }, nama: (t: Tabel) => [...isi].filter(([k]) => k.startsWith(t + '/')).map(([, v]) => v.nama) }
}

const gula = () => baru('produk', { nama: 'Gula', stok: 1 })
beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))

describe('di perangkat', () => {
  it('menyimpan, membaca ulang, dan mengurungkan', () => {
    const m = memori()
    const g = new Gudang(m)
    const p = gula()
    g.lakukan([{ tabel: 'produk', simpan: p }])
    const balik = g.lakukan([{ tabel: 'produk', simpan: { ...p, stok: 9 } }, { tabel: 'produk', hapus: p.id }])
    expect(new Gudang(m).data.produk).toEqual([])
    g.lakukan(balik)
    expect(new Gudang(m).data.produk).toEqual([p])
  })
  it('memberi tahu bila penyimpanan penuh', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const g = new Gudang({ ...memori(), setItem: () => { throw new Error('penuh') } })
    g.lakukan([{ tabel: 'produk', simpan: gula() }])
    expect(g.gagalSimpan).toBe(true)
  })
})

describe('sinkronisasi', () => {
  it('memindahkan data sebelum login ke akun, sekali saja', async () => {
    const m = memori()
    const a = awanPalsu()
    const g = new Gudang(m)
    g.lakukan([{ tabel: 'produk', simpan: gula() }])
    await g.masuk('ani', a.awan)
    expect(a.nama('produk')).toEqual(['Gula'])
    expect(g.status).toBe('tersimpan')
    g.keluar()
    expect(g.data.produk).toEqual([])
    const b = awanPalsu()
    await g.masuk('budi', b.awan)
    expect(b.isi.size).toBe(0)
  })

  it('menahan perubahan saat offline lalu mengirimnya, termasuk setelah aplikasi dibuka ulang', async () => {
    const m = memori()
    const a = awanPalsu()
    const g = new Gudang(m)
    const p = gula()
    await g.masuk('ani', a.awan)
    g.lakukan([{ tabel: 'produk', simpan: p }])
    await vi.waitFor(() => expect(g.status).toBe('tersimpan'))
    a.putuskan(true)
    g.lakukan([{ tabel: 'produk', simpan: { ...p, stok: 7 } }])
    await vi.waitFor(() => expect(g.status).toBe('tertunda'))
    a.putuskan(false)
    const g2 = new Gudang(m)
    await g2.masuk('ani', a.awan)
    expect(a.isi.get(`produk/${p.id}`)?.stok).toBe(7)
    expect(g2.data.produk[0].stok).toBe(7)
    expect(g2.belumTerkirim).toBe(0)
  })

  it('menerima perubahan dan penghapusan dari perangkat lain', async () => {
    const a = awanPalsu()
    const hp = new Gudang(memori())
    const laptop = new Gudang(memori())
    await hp.masuk('ani', a.awan)
    await laptop.masuk('ani', a.awan)
    const p = gula()
    hp.lakukan([{ tabel: 'produk', simpan: p }])
    await vi.waitFor(() => expect(hp.status).toBe('tersimpan'))
    await laptop.sinkron()
    expect(laptop.data.produk).toEqual([p])
    laptop.lakukan([{ tabel: 'produk', hapus: p.id }])
    await vi.waitFor(() => expect(laptop.status).toBe('tersimpan'))
    await hp.sinkron()
    expect(hp.data.produk).toEqual([])
  })

  it('tidak kehilangan perubahan yang dibuat saat pengiriman berjalan', async () => {
    const a = awanPalsu()
    const g = new Gudang(memori())
    const p = gula()
    let sekali = true
    const awan: Awan = {
      ...a.awan,
      async tarik(t) {
        const hasil = await a.awan.tarik(t)
        if (sekali && t === 'barang') {
          sekali = false
          g.lakukan([{ tabel: 'produk', simpan: { ...p, stok: 3 } }])
        }
        return hasil
      },
    }
    await g.masuk('ani', awan)
    await vi.waitFor(() => expect(g.status).toBe('tersimpan'))
    expect(g.data.produk[0].stok).toBe(3)
    expect(a.isi.get(`produk/${p.id}`)?.stok).toBe(3)
  })
})

describe('cadangan', () => {
  it('bolak-balik tanpa berubah dan menolak berkas lain', () => {
    const g = new Gudang(memori())
    const p = gula()
    g.lakukan([{ tabel: 'produk', simpan: p }])
    expect(bacaCadangan(buatCadangan(g.data))).toEqual([{ tabel: 'produk', simpan: p }])
    expect(() => bacaCadangan('{"data":{}}')).toThrow()
  })
  it('membuang baris rusak dan merapikan nilai', () => {
    expect(rapikan('produk', { id: 'x' })).toBeNull()
    const p = gula()
    expect(rapikan('produk', { ...p, stok: '4', asing: 1 })).toEqual({ ...p, stok: 4 })
    expect(rapikan('barang', { ...p, tanggal_beli: '2027-02-31' })?.tanggal_beli).toBeNull()
  })
})
