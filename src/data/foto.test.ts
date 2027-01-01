import { beforeEach, expect, it, vi } from 'vitest'
import { type AwanFoto, type Laci, RakFoto, type Rekam } from './foto'
import { baru, dataKosong } from './model'

function siapkan() {
  const isi = new Map<string, Rekam>()
  const laci: Laci = {
    ambil: async (id) => isi.get(id),
    semua: async () => [...isi.values()],
    taruh: async (r) => void isi.set(r.id, r),
    buang: async (id) => void isi.delete(id),
  }
  const catatan = new Map<string, string>()
  const penyimpan = {
    getItem: (k: string) => catatan.get(k) ?? null,
    setItem: (k: string, v: string) => void catatan.set(k, v),
  }
  const server = new Map<string, Blob>()
  const keadaan = { putus: false, jam: 0 }
  const awan: AwanFoto = {
    async unggah(a, b) { if (keadaan.putus) throw new Error('offline'); server.set(a, b) },
    async unduh(a) { const b = server.get(a); if (!b) throw new Error('tidak ada'); return b },
    async hapus(a) { a.forEach((x) => server.delete(x)) },
  }
  return { isi, server, keadaan, awan, rak: new RakFoto(laci, penyimpan, () => keadaan.jam) }
}
const dengan = (...foto: string[]) => ({ ...dataKosong(), barang: [baru('barang', { nama: 'TV', foto })] })
const gambar = new Blob(['x'])
const mini = new Blob(['y'])
const MENIT = 60_000
beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))

it('menahan foto saat offline dan mengirimnya ke folder pemilik', async () => {
  const s = siapkan()
  const id = await s.rak.simpan({ besar: gambar, kecil: mini })
  s.rak.masuk('ani', s.awan)
  s.keadaan.putus = true
  await s.rak.sinkron(dengan(id))
  expect([s.rak.tertunda, s.rak.gagal, s.server.size]).toEqual([1, true, 0])
  s.keadaan.putus = false
  await s.rak.sinkron(dengan(id))
  expect([s.rak.tertunda, s.rak.gagal, [...s.server.keys()]]).toEqual([0, false, [`ani/${id}-kecil.jpg`, `ani/${id}.jpg`]])
})

it('mengunduh foto dari perangkat lain sekali lalu menyimpannya', async () => {
  const s = siapkan()
  const id = crypto.randomUUID()
  s.server.set(`ani/${id}.jpg`, gambar)
  s.rak.masuk('ani', s.awan)
  expect(await s.rak.ambil(id)).toBe(gambar)
  s.server.clear()
  expect(await s.rak.ambil(id)).toBe(gambar)
})

it('menghapus foto yang dilepas setelah jeda, kecuali dipakai lagi', async () => {
  const s = siapkan()
  const a = await s.rak.simpan({ besar: gambar, kecil: mini })
  const b = await s.rak.simpan({ besar: gambar, kecil: mini })
  s.rak.masuk('ani', s.awan)
  await s.rak.sinkron(dengan(a, b))
  await s.rak.sinkron(dengan())
  expect(s.server.size).toBe(4)
  s.keadaan.jam = 5 * MENIT
  await s.rak.sinkron(dengan(a))
  s.keadaan.jam = 11 * MENIT
  await s.rak.sinkron(dengan(a))
  expect([...s.server.keys()]).toEqual([`ani/${a}-kecil.jpg`, `ani/${a}.jpg`])
  expect([...s.isi.keys()]).toEqual([`${a}-kecil`, a])
})

it('tidak mengirim foto dari formulir yang dibatalkan dan membuangnya setelah sehari', async () => {
  const s = siapkan()
  await s.rak.simpan({ besar: gambar, kecil: mini })
  s.rak.masuk('ani', s.awan)
  await s.rak.sinkron(dengan())
  expect([s.server.size, s.isi.size]).toEqual([0, 2])
  s.keadaan.jam = 25 * 60 * MENIT
  await s.rak.sinkron(dengan())
  expect(s.isi.size).toBe(0)
})

it('keluar tidak menghapus foto di server dan hanya menahan yang belum terkirim', async () => {
  const s = siapkan()
  const a = await s.rak.simpan({ besar: gambar, kecil: mini })
  s.rak.masuk('ani', s.awan)
  await s.rak.sinkron(dengan(a))
  const b = await s.rak.simpan({ besar: gambar, kecil: mini })
  await s.rak.keluar()
  await s.rak.sinkron(dataKosong())
  expect([s.server.size, [...s.isi.keys()]]).toEqual([2, [`${b}-kecil`, b]])
  await s.rak.keluar(true)
  expect(s.isi.size).toBe(0)
})

it('memakai versi kecil untuk daftar, dan aslinya bila versi kecil tidak ada', async () => {
  const s = siapkan()
  const [a, b] = [crypto.randomUUID(), crypto.randomUUID()]
  s.server.set(`ani/${a}-kecil.jpg`, mini)
  s.server.set(`ani/${b}.jpg`, gambar)
  s.rak.masuk('ani', s.awan)
  expect(await s.rak.ambilKecil(a)).toBe(mini)
  expect(await s.rak.ambilKecil(b)).toBe(gambar)
})
