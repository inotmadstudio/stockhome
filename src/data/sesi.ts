import type { SupabaseClient } from '@supabase/supabase-js'
import { buangDraf } from './opname'
import { gudang, rakFoto } from './pakai'
import { awanFotoSupabase, awanSupabase } from './supabase'

/**
 * Menghubungkan akun yang masuk dengan data rumahnya. Data milik sendiri dan data rumah bersama
 * disimpan terpisah di perangkat, supaya tidak pernah tercampur.
 */
const KUNCI_RUMAH = 'stockhome:v1:rumah:'
const JEDA_PERIKSA = 20_000

let akun = ''
let klien: SupabaseClient

export function masukAkun(k: SupabaseClient, id: string) {
  klien = k
  akun = id
  buka(localStorage.getItem(KUNCI_RUMAH + id) ?? id)
}

function buka(pemilik: string) {
  rakFoto.masuk(pemilik, awanFotoSupabase(klien))
  void gudang.masuk(pemilik, awanSupabase(klien))
}

gudang.saatPindah = (pemilik) => {
  const lama = gudang.pemilikData
  localStorage.setItem(KUNCI_RUMAH + akun, pemilik)
  buangDraf()
  if (lama === akun) return buka(pemilik)
  // Keluar dari rumah bersama: salinan data dan foto rumah itu tidak boleh tertinggal di sini.
  gudang.lupakan(lama)
  void rakFoto.keluar(true).then(() => buka(pemilik))
}

/** Dipanggil setelah sengaja keluar dari akun. */
export async function lupakanAkun(id: string, pemilik: string) {
  gudang.lupakan(id)
  gudang.lupakan(pemilik)
  localStorage.removeItem(KUNCI_RUMAH + id)
  buangDraf()
  await rakFoto.keluar(true)
}

export function keluarAkun() {
  akun = ''
  gudang.keluar()
  void rakFoto.keluar()
}

// Selama layar terbuka, isian anggota lain muncul tanpa perlu memuat ulang.
setInterval(() => {
  const bersama = gudang.anggota > 0 || gudang.pemilikData !== akun
  if (akun && bersama && document.visibilityState === 'visible') void gudang.sinkron(true)
}, JEDA_PERIKSA)
