import { type Kelompok, type Ubah, bandingkan, terapkan } from './gabung'
import { type Baris, type Data, type Tabel, TABEL, dataKosong, rapikan } from './model'

/**
 * Satu perubahan: simpan baris utuh, atau hapus berdasarkan id. `dari` adalah isi baris ketika
 * formulir dibuka, supaya hanya kolom yang diubah pengguna yang ditulis.
 */
export type Aksi = {
  [T in Tabel]: { tabel: T; simpan: Baris<T>; dari?: Baris<T> } | { tabel: T; hapus: string }
}[Tabel]
/** Kebalikan dari satu tindakan, untuk tombol Urungkan. */
export type Balik = { aksi: Aksi[]; mentah: boolean }

/** Tempat data di internet. Ganti penyedia database cukup dengan membuat versi lain dari ini. */
export type Awan = {
  /** Akun pemilik data yang sedang dipakai, dan jumlah anggota lain di rumah itu. */
  rumah(): Promise<{ pemilik: string; anggota: number }>
  tarik(pemilik: string, tabel: Tabel): Promise<unknown[]>
  /** Mengembalikan id kelompok yang pembeliannya ternyata juga dicatat orang lain. */
  kirim(pemilik: string, kelompok: Kelompok[]): Promise<string[]>
}

export type Penyimpan = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type Status = 'lokal' | 'tersimpan' | 'mengirim' | 'tertunda'

const AWALAN = 'stockhome:v1:'
const LOKAL = 'perangkat'
const SEKALI_KIRIM = 100

/**
 * Menyimpan data di perangkat lebih dulu, lalu menggabungkannya dengan awan. Tindakan yang belum
 * terkirim dicatat di `antre`, dan diterapkan ulang di atas data terbaru setiap kali data ditarik.
 */
export class Gudang {
  data: Data = dataKosong()
  status: Status = 'lokal'
  /** Benar bila penyimpanan perangkat menolak (penuh atau diblokir). */
  gagalSimpan = false
  /** Kode galat terakhir dari awan. */
  galat = ''
  /** Jumlah anggota lain di rumah ini. */
  anggota = 0
  /** Dipanggil ketika akun ini ternyata sudah masuk atau keluar dari sebuah rumah. */
  saatPindah: (pemilik: string) => void = () => {}
  /** Dipanggil ketika pembelian dari perangkat ini ternyata juga dicatat orang lain. */
  saatGanda: (nama: string) => void = () => {}
  private antre: Kelompok[] = []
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
    return this.antre.length
  }
  /** Akun yang datanya sedang dibuka. */
  get pemilikData() {
    return this.pemilik
  }

  /**
   * Menjalankan perubahan dan mengembalikan kebalikannya. Null bila belanjaannya sudah lebih dulu
   * dicentang orang lain; pembelian ini tetap dicatat sebagai pembelian kedua.
   */
  lakukan(aksi: Aksi[], mentah = false): Balik | null {
    const ubah: Ubah[] = []
    const balik: Aksi[] = []
    for (const a of aksi) {
      const id = 'simpan' in a ? a.simpan.id : a.hapus
      const kini = (this.data[a.tabel] as Baris<Tabel>[]).find((b) => b.id === id)
      if (!('simpan' in a)) {
        ubah.push({ jenis: 'hapus', tabel: a.tabel, id })
        if (kini) balik.unshift({ tabel: a.tabel, simpan: kini } as Aksi)
        continue
      }
      const dari = a.dari ?? kini
      if (!dari) {
        ubah.push({ jenis: 'sisip', tabel: a.tabel, id, baris: a.simpan })
        balik.unshift({ tabel: a.tabel, hapus: id } as Aksi)
        continue
      }
      const beda = bandingkan(a.tabel, dari, a.simpan)
      if (!beda) continue
      ubah.push(beda)
      balik.unshift({ tabel: a.tabel, dari: a.simpan, simpan: dari } as Aksi)
    }
    if (!ubah.length) return { aksi: [], mentah }
    const kelompok: Kelompok = { id: crypto.randomUUID(), ubah, mentah }
    const hasil = terapkan(this.data, kelompok)
    this.data = hasil.data
    if (this.pemilik !== LOKAL) this.antre = [...this.antre, kelompok]
    if (this.awan) this.status = 'tertunda'
    this.catat()
    void this.sinkron()
    return hasil.dobel ? null : { aksi: balik, mentah }
  }

  urungkan(balik: Balik) {
    this.lakukan(balik.aksi, balik.mentah)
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
      this.lakukan(pindahan, true)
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
    this.anggota = 0
    this.muat(LOKAL)
    this.kabari()
  }

  /** Membuang salinan data akun, termasuk perubahan yang belum terkirim. */
  lupakan(pengguna: string) {
    this.penyimpan.removeItem(AWALAN + pengguna)
  }

  /** `diam`: memeriksa perubahan anggota lain tanpa mengubah status di layar. */
  sinkron(diam = false): Promise<void> {
    if (!this.awan) return Promise.resolve()
    if (this.berjalan) {
      if (!diam) this.ulangi = true
      return this.berjalan
    }
    this.berjalan = this.jalankan(diam && !this.antre.length).finally(() => {
      this.berjalan = null
      // Perubahan yang datang saat pengiriman berjalan dikirim pada putaran berikutnya.
      if (this.ulangi) {
        this.ulangi = false
        void this.sinkron()
      }
    })
    return this.berjalan
  }

  private async jalankan(diam: boolean) {
    const awan = this.awan!
    const pemilik = this.pemilik
    const masihSama = () => this.awan === awan && this.pemilik === pemilik
    if (!diam) {
      this.status = 'mengirim'
      this.kabari()
    }
    try {
      // Diperiksa dulu: bila akun ini sudah dikeluarkan dari rumah, datanya akan tampak kosong.
      const rumah = await awan.rumah()
      if (!masihSama()) return
      this.anggota = rumah.anggota
      if (rumah.pemilik !== pemilik) return this.saatPindah(rumah.pemilik)

      while (this.antre.length) {
        const giliran = this.antre.slice(0, SEKALI_KIRIM)
        const dobel = await awan.kirim(pemilik, giliran)
        if (!masihSama()) return
        const terkirim = new Set(giliran.map((k) => k.id))
        this.antre = this.antre.filter((k) => !terkirim.has(k.id))
        this.catat()
        for (const k of giliran) if (dobel.includes(k.id)) this.laporGanda(k)
      }
      const hasil = await Promise.all(TABEL.map((t) => awan.tarik(pemilik, t)))
      if (!masihSama()) return
      let data = dataKosong()
      TABEL.forEach((tabel, i) => {
        ;(data[tabel] as Baris<Tabel>[]) = hasil[i].flatMap((b) => rapikan(tabel, b) ?? [])
      })
      const ganti = new Map<string, string>()
      for (const k of this.antre) data = terapkan(data, k, ganti).data
      this.data = data
      this.galat = ''
      this.status = this.belumTerkirim ? 'tertunda' : 'tersimpan'
      this.catat()
    } catch (e) {
      console.warn('Sinkronisasi gagal, akan dicoba lagi.', e)
      if (!masihSama()) return
      this.galat = String((e as { code?: unknown })?.code ?? '')
      if (!diam || this.belumTerkirim) this.status = 'tertunda'
      this.kabari()
    }
  }

  private laporGanda(k: Kelompok) {
    const u = k.ubah.find((x) => x.jenis === 'ubah' && x.tabel === 'belanja')
    if (u?.jenis === 'ubah') this.saatGanda((u.baru as Baris<'belanja'>).nama)
  }

  private muat(pemilik: string) {
    this.pemilik = pemilik
    this.data = dataKosong()
    this.antre = []
    this.status = 'lokal'
    try {
      const isi = JSON.parse(this.penyimpan.getItem(AWALAN + pemilik) ?? 'null')
      if (!isi) return
      this.data = bacaData(isi.data)
      this.antre = Array.isArray(isi.antre) ? isi.antre : antreLama(isi.antre ?? {}, this.data)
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

/** Antrean dari versi aplikasi sebelum fitur berbagi rumah, yang hanya mencatat baris mana yang berubah. */
function antreLama(antre: Record<string, { tabel: Tabel; id: string }>, data: Data): Kelompok[] {
  const ubah = Object.values(antre).flatMap(({ tabel, id }): Ubah[] => {
    const baris = (data[tabel] as Baris<Tabel>[]).find((b) => b.id === id)
    if (!baris) return [{ jenis: 'hapus', tabel, id }]
    const { stok: _, ...kolom } = baris as Baris<'produk'>
    return [{ jenis: 'sisip', tabel, id, baris }, { jenis: 'ubah', tabel, id, kolom, gerak: 0, lama: baris, baru: baris }]
  })
  return ubah.length ? [{ id: crypto.randomUUID(), ubah, mentah: true }] : []
}
