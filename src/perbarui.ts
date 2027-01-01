/**
 * Versi baru diunduh oleh service worker di belakang layar, tetapi halaman yang terbuka tetap
 * memakai versi lama. Di HP aplikasi jarang benar-benar ditutup, jadi halaman dimuat ulang sendiri
 * begitu tidak ada formulir yang sedang diisi.
 */
const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined
const JEDA = 60 * 60 * 1000
let siap = false
let terakhir = Date.now()

const sedangMengisi = () =>
  document.querySelector('dialog[open]') !== null || (document.activeElement?.matches('input, textarea, select') ?? false)

function muatUlang() {
  if (siap && !sedangMengisi()) location.reload()
}

function periksa() {
  if (document.visibilityState !== 'visible') return
  muatUlang()
  if (Date.now() - terakhir < JEDA) return
  terakhir = Date.now()
  void sw!.getRegistration().then((r) => r?.update()).catch(() => {})
}

// Tanpa versi sebelumnya berarti ini kunjungan pertama, jadi tidak ada yang perlu diganti.
if (sw?.controller) {
  sw.addEventListener('controllerchange', () => {
    siap = true
    muatUlang()
  })
  document.addEventListener('visibilitychange', periksa)
  window.addEventListener('hashchange', muatUlang)
}
