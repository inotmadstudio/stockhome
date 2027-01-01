import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Aksi, type Awan, Gudang, bacaCadangan, buatCadangan } from './gudang'
import { terapkan } from './gabung'
import { aksiOpname, aksiPilih, bentrokOpname, hitung } from './opname'
import { baru, dataKosong, rapikan } from './model'

function memori() {
  const isi = new Map<string, string>()
  return {
    getItem: (k: string) => isi.get(k) ?? null,
    setItem: (k: string, v: string) => void isi.set(k, v),
    removeItem: (k: string) => void isi.delete(k),
  }
}

/** Server tiruan dengan aturan penggabungan yang sama seperti kirim_perubahan di skema.sql. */
function awanPalsu(pemilik = () => 'ani') {
  const server = { data: dataKosong(), putus: false, putusSetelahKirim: false }
  const sudah = new Set<string>()
  const ganti = new Map<string, string>()
  const cek = () => { if (server.putus) throw new Error('offline') }
  const awan: Awan = {
    async rumah() { cek(); return { pemilik: pemilik(), anggota: 0 } },
    async tarik(_, t) { cek(); return structuredClone(server.data[t]) },
    async kirim(_, kelompok) {
      cek()
      const dobel: string[] = []
      for (const k of structuredClone(kelompok)) {
        if (sudah.has(k.id)) continue
        sudah.add(k.id)
        const h = terapkan(server.data, k, ganti)
        server.data = h.data
        if (h.dobel) dobel.push(k.id)
      }
      if (server.putusSetelahKirim) throw new Error('jawaban hilang')
      return dobel
    },
  }
  return { awan, server, putuskan: (v: boolean) => { server.putus = v } }
}

const gula = () => baru('produk', { nama: 'Gula', stok: 1 })
beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))

describe('di perangkat', () => {
  it('menyimpan, membaca ulang, dan mengurungkan', () => {
    const m = memori()
    const g = new Gudang(m)
    const p = gula()
    g.lakukan([{ tabel: 'produk', simpan: p }])
    const ubah = g.lakukan([{ tabel: 'produk', simpan: { ...p, stok: 9 } }])
    const hapus = g.lakukan([{ tabel: 'produk', hapus: p.id }])
    expect(new Gudang(m).data.produk).toEqual([])
    g.urungkan(hapus!)
    g.urungkan(ubah!)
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
    expect(a.server.data.produk.map((p) => p.nama)).toEqual(['Gula'])
    expect(g.status).toBe('tersimpan')
    g.keluar()
    expect(g.data.produk).toEqual([])
    const b = awanPalsu(() => 'budi')
    await g.masuk('budi', b.awan)
    expect(b.server.data).toEqual(dataKosong())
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
    expect(a.server.data.produk[0].stok).toBe(7)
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
      async tarik(r, t) {
        const hasil = await a.awan.tarik(r, t)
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
    expect(a.server.data.produk[0].stok).toBe(3)
  })
})

describe('beberapa anggota serumah', () => {
  const beras = baru('produk', { nama: 'Beras', stok: 5, satuan: 'kg' })
  const daftar = baru('belanja', { nama: 'Beras', produk_id: beras.id, jumlah: 10, satuan: 'kg' })
  /** Dua HP dengan data yang sama, lalu keduanya kehilangan internet. */
  async function berdua() {
    const a = awanPalsu()
    a.server.data = { ...dataKosong(), produk: [beras], belanja: [daftar] }
    const ani = new Gudang(memori())
    const budi = new Gudang(memori())
    await ani.masuk('ani', a.awan)
    await budi.masuk('ani', a.awan)
    a.putuskan(true)
    const sambung = async () => {
      await vi.waitFor(() => expect([ani.status, budi.status]).not.toContain('mengirim'))
      a.putuskan(false)
      await ani.sinkron()
      await budi.sinkron()
      await ani.sinkron()
      expect(ani.data).toEqual(a.server.data)
      expect(budi.data).toEqual(a.server.data)
    }
    return { ani, budi, sambung, server: a.server, stok: () => a.server.data.produk[0].stok }
  }
  const beli = (jumlah: number): Aksi => ({ tabel: 'belanja', simpan: { ...daftar, jumlah, dibeli_pada: '2027-01-01' } })
  const opname = (g: Gudang, fisik: number, sebelum = g.data.produk[0]) =>
    g.lakukan(aksiOpname(g.data.produk, { [beras.id]: hitung(sebelum, fisik, [], '2027-01-01') }, '2027-01-01'))

  it('menjumlahkan perubahan stok dari dua orang', async () => {
    const r = await berdua()
    r.ani.lakukan([{ tabel: 'produk', simpan: { ...beras, stok: 7 } }])
    r.budi.lakukan([{ tabel: 'produk', simpan: { ...beras, stok: 4 } }])
    await r.sambung()
    expect(r.stok()).toBe(6)
  })

  it('mempertahankan isian di kolom yang berbeda', async () => {
    const r = await berdua()
    r.ani.lakukan([{ tabel: 'produk', dari: beras, simpan: { ...beras, harga_terakhir: 15000 } }])
    r.budi.lakukan([{ tabel: 'produk', dari: beras, simpan: { ...beras, stok_min: 3 } }])
    await r.sambung()
    expect(r.server.data.produk[0]).toMatchObject({ harga_terakhir: 15000, stok_min: 3, stok: 5 })
  })

  it('mencatat kedua pembelian bila barang yang sama dibeli dua orang, dan memberi tahu', async () => {
    const r = await berdua()
    const kabar = vi.fn()
    r.budi.saatGanda = kabar
    r.ani.lakukan([beli(10)])
    r.budi.lakukan([beli(4)])
    await r.sambung()
    expect(r.server.data.belanja.map((b) => b.jumlah)).toEqual([10, 4])
    expect(r.stok()).toBe(19)
    expect(kabar).toHaveBeenCalledWith('Beras')
  })

  it('mengurangi stok satu kali bila pembelian dibatalkan dua orang', async () => {
    const r = await berdua()
    r.server.putus = false
    r.ani.lakukan([beli(10)])
    await vi.waitFor(() => expect(r.ani.status).toBe('tersimpan'))
    await r.budi.sinkron()
    expect(r.budi.data.produk[0].stok).toBe(15)
    r.server.putus = true
    const batal: Aksi = { tabel: 'belanja', simpan: { ...r.ani.data.belanja[0], dibeli_pada: null } }
    r.ani.lakukan([batal])
    r.budi.lakukan([batal])
    await r.sambung()
    expect(r.stok()).toBe(5)
  })

  it('menyatukan stok baru yang dibuat dua orang dari belanjaan yang sama', async () => {
    const r = await berdua()
    const b = baru('belanja', { nama: 'Kopi', jumlah: 1 })
    r.server.data = { ...r.server.data, belanja: [b] }
    r.server.putus = false
    await r.ani.sinkron()
    await r.budi.sinkron()
    r.server.putus = true
    for (const [g, jumlah] of [[r.ani, 2], [r.budi, 3]] as const) {
      const p = baru('produk', { nama: 'Kopi' })
      g.lakukan([
        { tabel: 'produk', simpan: p },
        { tabel: 'belanja', dari: b, simpan: { ...b, produk_id: p.id, jumlah, dibeli_pada: '2027-01-01' } },
      ])
      // Dipakai satu setelah dibeli, masih tanpa internet.
      g.lakukan([{ tabel: 'produk', simpan: { ...g.data.produk.find((x) => x.nama === 'Kopi')!, stok: jumlah - 1 } }])
    }
    await r.sambung()
    expect(r.server.data.produk.filter((p) => p.nama === 'Kopi').map((p) => p.stok)).toEqual([3])
  })

  it('tetap menghitung pembelian yang masuk ketika opname berjalan', async () => {
    const r = await berdua()
    const sebelum = r.ani.data.produk[0]
    r.budi.lakukan([beli(10)])
    opname(r.ani, 3, sebelum)
    await r.sambung()
    expect(r.stok()).toBe(13)
    // Pembelian sudah terlihat di HP Ani sebelum hitungannya disimpan.
    const r2 = await berdua()
    r2.ani.lakukan([beli(10)])
    opname(r2.ani, 3, beras)
    await r2.sambung()
    expect(r2.stok()).toBe(13)
  })

  it('tidak mengoreksi dua kali bila dua orang menghitung sama, dan tidak bertanya', async () => {
    const r = await berdua()
    opname(r.ani, 3)
    opname(r.budi, 3)
    await r.sambung()
    expect(r.stok()).toBe(3)
    expect(bentrokOpname(r.ani.data.produk, r.ani.data.opname)).toEqual([])
  })

  it('meminta pilihan bila hitungan berbeda, dan pembelian sesudahnya tetap ikut', async () => {
    const r = await berdua()
    opname(r.ani, 3)
    opname(r.budi, 4)
    await r.sambung()
    const [b] = bentrokOpname(r.ani.data.produk, r.ani.data.opname)
    expect(b.pilihan.map((p) => p.hasil.fisik)).toEqual([3, 4])
    r.ani.lakukan([beli(10)])
    await vi.waitFor(() => expect(r.ani.status).toBe('tersimpan'))
    const [b2] = bentrokOpname(r.ani.data.produk, r.ani.data.opname)
    r.ani.lakukan(aksiPilih(b2, b.pilihan[0].opname.id))
    await r.sambung()
    expect(r.stok()).toBe(13)
    expect(bentrokOpname(r.budi.data.produk, r.budi.data.opname)).toEqual([])
  })

  it('tidak bertanya untuk opname yang berurutan', async () => {
    const r = await berdua()
    opname(r.ani, 3)
    await r.sambung()
    opname(r.budi, 2)
    await r.sambung()
    expect(r.stok()).toBe(2)
    expect(bentrokOpname(r.ani.data.produk, r.ani.data.opname)).toEqual([])
  })

  it('tidak menghitung dua kali bila jawaban server hilang di jalan', async () => {
    const r = await berdua()
    r.server.putus = false
    r.server.putusSetelahKirim = true
    r.ani.lakukan([{ tabel: 'produk', simpan: { ...beras, stok: 8 } }])
    await vi.waitFor(() => expect(r.ani.status).toBe('tertunda'))
    expect(r.stok()).toBe(8)
    r.server.putusSetelahKirim = false
    await r.sambung()
    expect(r.stok()).toBe(8)
  })

  it('tidak menghidupkan data yang sudah dihapus, kecuali ternyata dibeli', async () => {
    const r = await berdua()
    const hapus: Aksi[] = [{ tabel: 'belanja', hapus: daftar.id }]
    r.ani.lakukan(hapus)
    r.budi.lakukan([{ tabel: 'belanja', simpan: { ...daftar, jumlah: 3 } }])
    await r.sambung()
    expect(r.server.data.belanja).toEqual([])
    const r2 = await berdua()
    r2.ani.lakukan(hapus)
    r2.budi.lakukan([beli(3)])
    await r2.sambung()
    expect(r2.server.data.belanja).toHaveLength(1)
    expect(r2.stok()).toBe(8)
  })

  it('Urungkan hanya membalik isian sendiri', async () => {
    const r = await berdua()
    const balik = r.ani.lakukan([{ tabel: 'produk', simpan: { ...beras, stok: 7, harga_terakhir: 1 } }])
    r.budi.lakukan([{ tabel: 'produk', simpan: { ...beras, stok: 6, stok_min: 2 } }])
    await r.sambung()
    r.ani.urungkan(balik!)
    await r.sambung()
    expect(r.server.data.produk[0]).toMatchObject({ stok: 6, stok_min: 2, harga_terakhir: null })
  })

  it('pindah ke data rumah lain begitu keanggotaan berubah, tanpa menghapus apa pun', async () => {
    let pemilik = 'ani'
    const a = awanPalsu(() => pemilik)
    const g = new Gudang(memori())
    const pindah = vi.fn()
    g.saatPindah = pindah
    await g.masuk('ani', a.awan)
    g.lakukan([{ tabel: 'produk', simpan: beras }])
    await vi.waitFor(() => expect(g.status).toBe('tersimpan'))
    pemilik = 'citra'
    a.server.data = dataKosong()
    await g.sinkron()
    expect(pindah).toHaveBeenCalledWith('citra')
    expect(g.data.produk).toEqual([beras])
  })
})

it('mengirim antrean dari versi aplikasi sebelumnya', async () => {
  const m = memori()
  const p = baru('produk', { nama: 'Teh', stok: 4 })
  m.setItem('stockhome:v1:ani', JSON.stringify({
    data: { ...dataKosong(), produk: [p] }, antre: { [`produk/${p.id}`]: { tabel: 'produk', id: p.id, versi: 1 } },
  }))
  const a = awanPalsu()
  await new Gudang(m).masuk('ani', a.awan)
  expect(a.server.data.produk).toEqual([p])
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
