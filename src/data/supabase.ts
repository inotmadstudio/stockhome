import { type Session, type SupabaseClient, createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import type { AwanFoto } from './foto'
import type { Awan } from './gudang'

export const pakaiAwan = Boolean(SUPABASE_URL && SUPABASE_KEY)

const KUNCI_SESI = 'stockhome:sesi'

export const supabase: SupabaseClient | null = pakaiAwan
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce', storageKey: KUNCI_SESI } })
  : null

/**
 * Sesi terakhir di perangkat, walau tokennya sudah kedaluwarsa. Dipakai supaya aplikasi
 * langsung terbuka tanpa internet; akses ke database tetap memakai token yang diperiksa server.
 */
export function sesiTersimpan(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KUNCI_SESI) ?? 'null')
    return s?.user?.id ? s : null
  } catch {
    return null
  }
}

const HALAMAN = 1000
const KELOMPOK = 100

export function awanSupabase(klien: SupabaseClient): Awan {
  return {
    async tarik(tabel) {
      const semua: unknown[] = []
      for (;;) {
        const { data, error } = await klien
          .from(tabel).select('*').order('id').range(semua.length, semua.length + HALAMAN - 1)
        if (error) throw error
        semua.push(...data)
        // Batas baris di server bisa lebih kecil dari HALAMAN, jadi berhenti hanya saat kosong.
        if (!data.length) return semua
      }
    },
    async kirim(tabel, baris) {
      for (let i = 0; i < baris.length; i += KELOMPOK) {
        const { error } = await klien.from(tabel).upsert(baris.slice(i, i + KELOMPOK))
        if (error) throw error
      }
    },
    async hapus(tabel, id) {
      for (let i = 0; i < id.length; i += KELOMPOK) {
        const { error } = await klien.from(tabel).delete().in('id', id.slice(i, i + KELOMPOK))
        if (error) throw error
      }
    },
  }
}

/** Foto ada di bucket privat; aturan di skema.sql membatasi tiap akun ke foldernya sendiri. */
export function awanFotoSupabase(klien: SupabaseClient): AwanFoto {
  const bucket = klien.storage.from('foto')
  return {
    async unggah(alamat, blob) {
      // upsert, karena kiriman yang putus di tengah akan diulang dengan alamat yang sama.
      const { error } = await bucket.upload(alamat, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
    },
    async unduh(alamat) {
      const { data, error } = await bucket.download(alamat)
      if (error) throw error
      return data
    },
    async hapus(alamat) {
      const { error } = await bucket.remove(alamat)
      if (error) throw error
    },
  }
}
