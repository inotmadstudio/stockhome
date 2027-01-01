import { type Baris, type Belanja, type Data, type Produk, type Tabel } from './model'

/**
 * Cara menggabungkan isian dari beberapa orang. Aturan yang sama dijalankan di server oleh fungsi
 * `kirim_perubahan` di supabase/skema.sql; ubah keduanya bersamaan.
 */
export type Ubah =
  | { jenis: 'hapus'; tabel: Tabel; id: string }
  | { jenis: 'sisip'; tabel: Tabel; id: string; baris: Baris<Tabel> }
  | {
      jenis: 'ubah'
      tabel: Tabel
      id: string
      /** Hanya kolom yang benar-benar diubah. */
      kolom: Record<string, unknown>
      /** Stok yang keluar atau masuk, di luar hitungan fisik. */
      gerak: number
      lama: Baris<Tabel>
      baru: Baris<Tabel>
    }

/** Semua perubahan dari satu tindakan. `mentah`: salin apa adanya, tanpa menghitung stok dari belanjaan. */
export type Kelompok = { id: string; ubah: Ubah[]; mentah?: boolean }

const bulat = (n: number) => Math.round(n * 1000) / 1000
const sama = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Membandingkan dua baris. Null bila tidak ada yang berubah. */
export function bandingkan(tabel: Tabel, lama: Baris<Tabel>, baru: Baris<Tabel>): Ubah | null {
  const kolom: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(baru))
    if (k !== 'stok' && !sama(v, (lama as Record<string, unknown>)[k])) kolom[k] = v
  let gerak = 0
  if (tabel === 'produk') {
    const [l, b] = [lama as Produk, baru as Produk]
    gerak = bulat(b.stok - l.stok - (b.koreksi - l.koreksi))
  }
  return Object.keys(kolom).length || gerak ? { jenis: 'ubah', tabel, id: baru.id, kolom, gerak, lama, baru } : null
}

const dibeli = (b: Baris<Tabel>) => (b as Belanja).dibeli_pada !== null

const nama = (b: Baris<Tabel>) => (b as Produk).nama.trim().toLowerCase()

/** Centang atau pembatalan yang sudah lebih dulu dilakukan orang lain pada belanjaan yang sama. */
function bersamaan(data: Data, k: Kelompok): 'beli' | 'batal' | null {
  if (k.mentah) return null
  for (const u of k.ubah) {
    if (u.jenis !== 'ubah' || u.tabel !== 'belanja' || dibeli(u.lama) === dibeli(u.baru)) continue
    const kini = data.belanja.find((b) => b.id === u.id)
    if (kini && dibeli(kini) === dibeli(u.baru)) return dibeli(kini) ? 'beli' : 'batal'
  }
  return null
}

export type Hasil = {
  data: Data
  /** Pembelian ini dicatat di samping pembelian orang lain untuk belanjaan yang sama. */
  dobel: boolean
}

/** Menerapkan satu tindakan di atas data terbaru. `ganti` menampung stok kembar yang disatukan. */
export function terapkan(data: Data, k: Kelompok, ganti = new Map<string, string>()): Hasil {
  const bentrok = bersamaan(data, k)
  // Sudah dibatalkan orang lain, jadi stok tidak dikurangi lagi.
  if (bentrok === 'batal') return { data, dobel: false }
  const dobel = bentrok === 'beli'
  const adaBelanja = !k.mentah && k.ubah.some((u) => u.tabel === 'belanja' && u.jenis === 'ubah')
  const hasil = { ...data }
  const isi = (tabel: Tabel) => hasil[tabel] as Baris<Tabel>[]
  const tulis = (tabel: Tabel, daftar: Baris<Tabel>[]) => {
    ;(hasil[tabel] as Baris<Tabel>[]) = daftar
  }

  for (const u of k.ubah) {
    if (u.jenis === 'sisip' && u.tabel === 'produk' && adaBelanja) {
      // Dua orang membeli barang baru yang sama: pakai stok yang lebih dulu ada.
      const kembar = hasil.produk.find((p) => p.id !== u.id && nama(p) === nama(u.baris))
      if (kembar) {
        ganti.set(u.id, kembar.id)
        continue
      }
    }
    const id = (u.tabel === 'produk' && ganti.get(u.id)) || u.id
    const kini = isi(u.tabel).find((b) => b.id === id)
    if (u.jenis === 'hapus') {
      tulis(u.tabel, isi(u.tabel).filter((b) => b.id !== id))
      continue
    }
    if (u.jenis === 'sisip') {
      if (kini) continue
      const tujuan = u.tabel === 'belanja' && ganti.get((u.baris as Belanja).produk_id ?? '')
      tulis(u.tabel, [...isi(u.tabel), tujuan ? ({ ...u.baris, produk_id: tujuan } as Belanja) : u.baris])
      continue
    }
    if (u.tabel !== 'belanja') {
      if (!kini) continue
      const sesudah = { ...kini, ...u.kolom, id } as Baris<Tabel>
      if (u.tabel === 'produk') {
        const [l, s] = [kini as Produk, sesudah as Produk]
        s.stok = Math.max(0, bulat(l.stok + u.gerak + s.koreksi - l.koreksi))
      }
      tulis(u.tabel, isi(u.tabel).map((b) => (b.id === id ? sesudah : b)))
      continue
    }

    const arah = (b: Belanja): Belanja => ({ ...b, produk_id: ganti.get(b.produk_id ?? '') ?? b.produk_id })
    let lama: Belanja | null
    let sesudah: Belanja
    if (dobel) {
      lama = null
      sesudah = arah({ ...(u.baru as Belanja), id: k.id })
      tulis('belanja', [...hasil.belanja, sesudah])
    } else if (kini) {
      lama = kini as Belanja
      sesudah = arah({ ...lama, ...u.kolom })
      tulis('belanja', hasil.belanja.map((b) => (b.id === id ? sesudah : b)))
    } else if (!dibeli(u.lama) && dibeli(u.baru)) {
      // Sudah dihapus dari daftar, tetapi ternyata dibeli: pembeliannya tetap dicatat.
      lama = null
      sesudah = arah(u.baru as Belanja)
      tulis('belanja', [...hasil.belanja, sesudah])
    } else continue
    if (k.mentah) continue
    const masuk = (b: Belanja | null, p: Produk) => (b?.dibeli_pada && b.produk_id === p.id ? b.jumlah : 0)
    hasil.produk = hasil.produk.map((p) => {
      const selisih = masuk(sesudah, p) - masuk(lama, p)
      return selisih ? { ...p, stok: Math.max(0, bulat(p.stok + selisih)) } : p
    })
  }
  return { data: hasil, dobel }
}
