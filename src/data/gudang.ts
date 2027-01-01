import { type Baris, type Data, type Tabel, TABEL, dataKosong, rapikan } from './model'

/** Satu perubahan: simpan baris utuh, atau hapus berdasarkan id. */
export type Aksi = { [T in Tabel]: { tabel: T; simpan: Baris<T> } | { tabel: T; hapus: string } }[Tabel]

/** Tempat data di internet. Ganti penyedia database cukup dengan membuat versi lain dari ini. */
export type Awan = {
  tarik(tabel: Tabel): Promise<unknown[]>
  kirim(tabel: Tabel, baris: object[]): Promise<void>
  hapus(tabel: Tabel, id: string[]): Promise<void>
}

export type Penyimpan = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type Antre = Record<string, { tabel: Tabel; id: string; versi: number }>
export type Status = 'lokal' | 'tersimpan' | 'mengirim' | 'tertunda'

const AWALAN = 'stockhome:v1:'
const LOKAL = 'perangkat'

/**
 * Menyimpan data di perangkat lebih dulu, lalu menyamakannya dengan awan.
 * Perubahan yang belum terkirim dicatat di `antre` dan selalu menang atas data dari awan.
 */
export class Gudang {
  data: Data = dataKosong()
  status: Status = 'lokal'
  /** Benar bila penyimpanan perangkat menolak (penuh atau diblokir). */
  gagalSimpan = false
  /** Kode galat terakhir dari awan. */
  galat = ''
  private antre: Antre = {}
  private versi = 0
  private pemilik = LOKAL
  private awan: Awan | null = null
  private berjalan: Promise<void> | null = null
  private ulangi = false
  private pendengar = new Set<() => void>()
  private penyimpan: Penyimpan

  constructor(penyimpan: Penyimpan) {
    this.penyimpan = penyimpan
    this.muat(LOKAL)
  }

  langganan = (f: () => void) => {
    this.pendengar.add(f)
    return () => void this.pendengar.delete(f)
  }
  /** Angka yang berubah setiap ada pembaruan, untuk useSyncExternalStore. */
  potret = () => this.detak
  private detak = 0

  get belumTerkirim() {
    return Object.keys(this.antre).length
  }

  /** Menjalankan perubahan dan mengembalikan kebalikannya, untuk tombol Urungkan. */
  lakukan(aksi: Aksi[]): Aksi[] {
    const balik: Aksi[] = []
    const data = { ...this.data }
    for (const a of aksi) {
      const id = 'simpan' in a ? a.simpan.id : a.hapus
      const daftar = data[a.tabel] as Baris<Tabel>[]
      const lama = daftar.find((b) => b.id === id)
      if (lama) balik.unshift({ tabel: a.tabel, simpan: lama } as Aksi)
      else if ('simpan' in a) balik.unshift({ tabel: a.tabel, hapus: id } as Aksi)
      const sisa = daftar.filter((b) => b.id !== id)
      ;(data[a.tabel] as Baris<Tabel>[]) = 'simpan' in a ? [...sisa, a.simpan] : sisa
      if (this.pemilik !== LOKAL) this.antre[`${a.tabel}/${id}`] = { tabel: a.tabel, id, versi: ++this.versi }
    }
    this.data = data
    if (this.awan) this.status = 'tertunda'
    this.catat()
    void this.sinkron()
    return balik
  }

  /** Masuk ke akun. Data yang dibuat sebelum login ikut dipindahkan ke akun ini. */
  async masuk(pengguna: string, awan: Awan) {
    if (this.pemilik === pengguna) {
      this.awan = awan
      return this.sinkron()
    }
    this.muat(LOKAL)
    const bawaan = this.data
    this.muat(pengguna)
    this.awan = awan
    const pindahan = TABEL.flatMap((tabel) => bawaan[tabel].map((simpan) => ({ tabel, simpan }) as Aksi))
    if (pindahan.length) {
      this.lakukan(pindahan)
      if (!this.gagalSimpan) this.penyimpan.removeItem(AWALAN + LOKAL)
    } else {
      this.status = 'tertunda'
      this.kabari()
    }
    await this.sinkron()
  }

  /**
   * Keluar dan menghapus salinan data akun dari perangkat ini. Salinan dipertahankan bila
   * masih ada perubahan yang belum terkirim, misalnya saat sesi berakhir sendiri.
   */
  keluar() {
    if (this.pemilik !== LOKAL && !this.belumTerkirim) this.penyimpan.removeItem(AWALAN + this.pemilik)
    this.awan = null
    this.muat(LOKAL)
    this.kabari()
  }

  /** Membuang salinan data akun, termasuk perubahan yang belum terkirim. */
  lupakan(pengguna: string) {
    this.penyimpan.removeItem(AWALAN + pengguna)
  }

  sinkron(): Promise<void> {
    if (!this.awan) return Promise.resolve()
    if (this.berjalan) {
      this.ulangi = true
      return this.berjalan
    }
    this.berjalan = this.jalankan().finally(() => {
      this.berjalan = null
      // Perubahan yang datang saat pengiriman berjalan dikirim pada putaran berikutnya.
      if (this.ulangi) {
        this.ulangi = false
        void this.sinkron()
      }
    })
    return this.berjalan
  }

  private async jalankan() {
    const awan = this.awan!
    const pemilik = this.pemilik
    const masihSama = () => this.awan === awan && this.pemilik === pemilik
    this.status = 'mengirim'
    this.kabari()
    try {
      for (const tabel of TABEL) {
        const giliran = Object.entries(this.antre).filter(([, a]) => a.tabel === tabel)
        if (!giliran.length) continue
        const perId = new Map<string, Baris<Tabel>>(this.data[tabel].map((b) => [b.id, b]))
        const simpan = giliran.flatMap(([, a]) => perId.get(a.id) ?? [])
        const hapus = giliran.flatMap(([, a]) => (perId.has(a.id) ? [] : a.id))
        if (simpan.length) await awan.kirim(tabel, simpan)
        if (hapus.length) await awan.hapus(tabel, hapus)
        if (!masihSama()) return
        for (const [kunci, a] of giliran) if (this.antre[kunci]?.versi === a.versi) delete this.antre[kunci]
        this.catat()
      }
      const hasil = await Promise.all(TABEL.map((t) => awan.tarik(t)))
      if (!masihSama()) return
      const data = dataKosong()
      TABEL.forEach((tabel, i) => {
        const tertahan = (id: string) => `${tabel}/${id}` in this.antre
        const dariAwan = hasil[i].flatMap((b) => rapikan(tabel, b) ?? []).filter((b) => !tertahan(b.id))
        const dariSini = (this.data[tabel] as Baris<Tabel>[]).filter((b) => tertahan(b.id))
        ;(data[tabel] as Baris<Tabel>[]) = [...dariAwan, ...dariSini]
      })
      this.data = data
      this.galat = ''
      this.status = this.belumTerkirim ? 'tertunda' : 'tersimpan'
      this.catat()
    } catch (e) {
      console.warn('Sinkronisasi gagal, akan dicoba lagi.', e)
      if (!masihSama()) return
      this.galat = String((e as { code?: unknown })?.code ?? '')
      this.status = 'tertunda'
      this.kabari()
    }
  }

  private muat(pemilik: string) {
    this.pemilik = pemilik
    this.data = dataKosong()
    this.antre = {}
    this.status = 'lokal'
    try {
      const isi = JSON.parse(this.penyimpan.getItem(AWALAN + pemilik) ?? 'null')
      if (!isi) return
      this.data = bacaData(isi.data)
      this.antre = isi.antre ?? {}
      this.versi = Math.max(this.versi, 0, ...Object.values(this.antre).map((a) => a.versi))
    } catch (e) {
      console.error('Data di perangkat tidak terbaca.', e)
    }
  }

  private catat() {
    try {
      this.penyimpan.setItem(AWALAN + this.pemilik, JSON.stringify({ data: this.data, antre: this.antre }))
      this.gagalSimpan = false
    } catch (e) {
      console.error('Penyimpanan perangkat menolak.', e)
      this.gagalSimpan = true
    }
    this.kabari()
  }

  /** Membaca ulang setelah tab lain di perangkat yang sama menyimpan perubahan. */
  dariTabLain(kunci: string | null) {
    if (kunci !== AWALAN + this.pemilik) return
    const { status } = this
    this.muat(this.pemilik)
    this.status = status
    this.kabari()
  }

  private kabari() {
    this.detak++
    this.pendengar.forEach((f) => f())
  }
}

export function bacaData(mentah: unknown): Data {
  const data = dataKosong()
  const m = (mentah ?? {}) as Record<string, unknown>
  for (const tabel of TABEL) {
    const daftar = Array.isArray(m[tabel]) ? m[tabel] : []
    ;(data[tabel] as Baris<Tabel>[]) = daftar.flatMap((b) => rapikan(tabel, b) ?? [])
  }
  return data
}

export const buatCadangan = (data: Data) =>
  JSON.stringify({ aplikasi: 'StockHome', versi: 1, dibuat: new Date().toISOString(), data }, null, 2)

/** Isi berkas cadangan sebagai daftar perubahan. Baris dengan id sama akan ditimpa. */
export function bacaCadangan(teks: string): Aksi[] {
  const isi = JSON.parse(teks)
  if (isi?.aplikasi !== 'StockHome') throw new Error('Bukan berkas cadangan StockHome')
  const data = bacaData(isi.data)
  return TABEL.flatMap((tabel) => data[tabel].map((simpan) => ({ tabel, simpan }) as Aksi))
}
