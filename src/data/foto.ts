import { type Data, TABEL } from './model'

export type Rekam = { id: string; blob: Blob; terkirim: boolean; waktu: number }

/** Tempat foto di perangkat. */
export type Laci = {
  ambil(id: string): Promise<Rekam | undefined>
  taruh(r: Rekam): Promise<void>
  buang(id: string): Promise<void>
  semua(): Promise<Rekam[]>
}

/** Tempat foto di internet. */
export type AwanFoto = {
  unggah(alamat: string, blob: Blob): Promise<void>
  unduh(alamat: string): Promise<Blob>
  hapus(alamat: string[]): Promise<void>
}

/** Catatan id foto, tanpa gambarnya. Tetap ada setelah keluar supaya penghapusan yang tertunda bisa selesai. */
type Jejak = { acuan: string[]; lepas: Record<string, number> }

/** Versi kecil disimpan sebagai berkas tersendiri di samping gambar aslinya. */
const KECIL = '-kecil'
const idAsli = (id: string) => id.replace(KECIL, '')

const AWALAN = 'stockhome:v1:foto:'
/** Foto yang dilepas baru dihapus setelah jeda ini, supaya Urungkan tetap mengembalikannya. */
const JEDA_HAPUS = 10 * 60_000
const SEHARI = 24 * 60 * 60_000

/** Semua foto yang masih dipakai oleh data. */
export const fotoDipakai = (data: Data) =>
  new Set(TABEL.flatMap((t) => (data[t] as { foto: string[] }[]).flatMap((b) => b.foto)))

/** Menyimpan foto di perangkat lebih dulu, lalu mengirimnya ke awan. */
export class RakFoto {
  /** Jumlah foto yang dipakai tetapi belum sampai ke awan. */
  tertunda = 0
  gagal = false
  private awan: AwanFoto | null = null
  private pemilik = ''
  private berjalan = false
  private pendengar = new Set<() => void>()
  private laci: Laci
  private penyimpan: Pick<Storage, 'getItem' | 'setItem'>
  private kini: () => number

  constructor(laci: Laci, penyimpan: Pick<Storage, 'getItem' | 'setItem'>, kini = Date.now) {
    this.laci = laci
    this.penyimpan = penyimpan
    this.kini = kini
  }

  langganan = (f: () => void) => {
    this.pendengar.add(f)
    return () => void this.pendengar.delete(f)
  }
  potret = () => `${this.tertunda}/${this.gagal}`
  private kabari() {
    this.pendengar.forEach((f) => f())
  }

  masuk(pengguna: string, awan: AwanFoto) {
    this.pemilik = pengguna
    this.awan = awan
  }

  /** Foto yang belum terkirim ditahan, kecuali pengguna memilih membuang semuanya. */
  async keluar(buangSemua = false) {
    this.awan = null
    this.pemilik = ''
    this.tertunda = 0
    this.gagal = false
    for (const r of await this.laci.semua()) if (r.terkirim || buangSemua) await this.laci.buang(r.id)
    this.kabari()
  }

  async simpan({ besar, kecil }: { besar: Blob; kecil: Blob }): Promise<string> {
    const id = crypto.randomUUID()
    const waktu = this.kini()
    await this.laci.taruh({ id: id + KECIL, blob: kecil, terkirim: false, waktu })
    await this.laci.taruh({ id, blob: besar, terkirim: false, waktu })
    return id
  }

  /** Versi kecil untuk daftar. Gambar yang belum punya versi kecil memakai aslinya. */
  async ambilKecil(id: string): Promise<Blob | null> {
    const asli = async () => (await this.laci.ambil(id))?.blob
    return (await this.ambil(id + KECIL).catch(asli)) ?? this.ambil(id)
  }

  /** Mengambil dari perangkat, atau mengunduh sekali lalu menyimpannya. */
  async ambil(id: string): Promise<Blob | null> {
    const ada = await this.laci.ambil(id)
    if (ada) return ada.blob
    if (!this.awan) return null
    const { pemilik } = this
    const blob = await this.awan.unduh(`${pemilik}/${id}.jpg`)
    if (pemilik === this.pemilik) await this.laci.taruh({ id, blob, terkirim: true, waktu: this.kini() })
    return blob
  }

  /** Dipanggil setelah data berhasil disamakan, jadi `data` sudah memuat perubahan dari perangkat lain. */
  async sinkron(data: Data) {
    const { awan, pemilik } = this
    if (!awan || this.berjalan) return
    this.berjalan = true
    try {
      const dipakai = fotoDipakai(data)
      const antre: Rekam[] = []
      for (const r of await this.laci.semua()) {
        if (r.terkirim) continue
        if (dipakai.has(idAsli(r.id))) antre.push(r)
        // Foto yang dipilih lalu formulirnya dibatalkan.
        else if (this.kini() - r.waktu > SEHARI) await this.laci.buang(r.id)
      }
      const asli = (r: Rekam) => r.id === idAsli(r.id)
      this.tertunda = antre.filter(asli).length
      this.kabari()
      for (const r of antre) {
        await awan.unggah(`${pemilik}/${r.id}.jpg`, r.blob)
        if (this.pemilik !== pemilik) return
        await this.laci.taruh({ ...r, terkirim: true })
        if (asli(r)) this.tertunda--
        this.kabari()
      }
      await this.buangYangLepas(awan, pemilik, dipakai)
      this.gagal = false
    } catch (e) {
      console.warn('Foto belum terkirim, akan dicoba lagi.', e)
      this.gagal = true
    } finally {
      this.berjalan = false
      this.kabari()
    }
  }

  private async buangYangLepas(awan: AwanFoto, pemilik: string, dipakai: Set<string>) {
    const kunci = AWALAN + pemilik
    const jejak: Jejak = JSON.parse(this.penyimpan.getItem(kunci) ?? '{"acuan":[],"lepas":{}}')
    const lepas: Record<string, number> = {}
    for (const id of [...Object.keys(jejak.lepas), ...jejak.acuan])
      if (!dipakai.has(id)) lepas[id] = jejak.lepas[id] ?? this.kini()
    const habis = Object.keys(lepas).filter((id) => this.kini() - lepas[id] >= JEDA_HAPUS)
    if (habis.length) {
      await awan.hapus(habis.flatMap((id) => [`${pemilik}/${id}.jpg`, `${pemilik}/${id}${KECIL}.jpg`]))
      for (const id of habis) {
        await this.laci.buang(id)
        await this.laci.buang(id + KECIL)
        delete lepas[id]
      }
    }
    if (this.pemilik === pemilik) this.penyimpan.setItem(kunci, JSON.stringify({ acuan: [...dipakai], lepas }))
  }
}

/** Laci foto di IndexedDB, karena localStorage terlalu kecil untuk gambar. */
export function laciIndexedDB(): Laci {
  let db: Promise<IDBDatabase> | undefined
  const janji = <T,>(r: IDBRequest<T>) =>
    new Promise<T>((ya, tidak) => {
      r.onsuccess = () => ya(r.result)
      r.onerror = () => tidak(r.error)
    })
  const buka = () => {
    db ??= new Promise<IDBDatabase>((ya, tidak) => {
      const r = indexedDB.open('stockhome', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('foto', { keyPath: 'id' })
      r.onsuccess = () => ya(r.result)
      r.onerror = () => tidak(r.error)
    }).catch((e) => {
      db = undefined
      throw e
    })
    return db
  }
  const rak = async (mode: IDBTransactionMode) => (await buka()).transaction('foto', mode).objectStore('foto')
  return {
    ambil: async (id) => janji((await rak('readonly')).get(id)),
    semua: async () => janji((await rak('readonly')).getAll()),
    taruh: async (r) => void (await janji((await rak('readwrite')).put(r))),
    buang: async (id) => void (await janji((await rak('readwrite')).delete(id))),
  }
}

/** Cukup tajam untuk membaca tulisan di kemasan saat diperbesar. */
const SISI_BESAR = 1280
/** Tiga kali ukuran tampil di daftar, supaya tetap tajam di layar HP. */
const SISI_KECIL = 240

/**
 * Membuat dua versi JPEG: besar untuk dilihat, kecil untuk daftar. Lokasi GPS dan data kamera
 * ikut hilang karena gambar ditulis ulang.
 */
export async function kecilkan(berkas: Blob): Promise<{ besar: Blob; kecil: Blob }> {
  const gambar = await createImageBitmap(berkas, { imageOrientation: 'from-image' })
  const besar = gambarUlang(gambar, SISI_BESAR)
  gambar.close()
  return { besar: await keJpeg(besar, 0.75), kecil: await keJpeg(gambarUlang(besar, SISI_KECIL), 0.7) }
}

function gambarUlang(sumber: ImageBitmap | HTMLCanvasElement, sisi: number) {
  const skala = Math.min(1, sisi / Math.max(sumber.width, sumber.height))
  const kanvas = document.createElement('canvas')
  kanvas.width = Math.max(1, Math.round(sumber.width * skala))
  kanvas.height = Math.max(1, Math.round(sumber.height * skala))
  const k = kanvas.getContext('2d')!
  k.imageSmoothingQuality = 'high'
  // JPEG tidak mengenal transparan; tanpa ini latarnya menjadi hitam.
  k.fillStyle = '#fff'
  k.fillRect(0, 0, kanvas.width, kanvas.height)
  k.drawImage(sumber, 0, 0, kanvas.width, kanvas.height)
  return kanvas
}

const keJpeg = (kanvas: HTMLCanvasElement, mutu: number) =>
  new Promise<Blob>((ya, tidak) =>
    kanvas.toBlob((b) => (b ? ya(b) : tidak(new Error('Gambar gagal dikecilkan'))), 'image/jpeg', mutu),
  )
