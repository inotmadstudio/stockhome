import type { Session } from '@supabase/supabase-js'
import { Motorbike, CloudOff, House, Settings, ShoppingBasket, Sofa } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useGudang, useRakFoto } from './data/pakai'
import { keluarAkun, masukAkun } from './data/sesi'
import { sesiTersimpan, supabase } from './data/supabase'
import logo from './logo.png'
import { HalamanBarang } from './pages/Barang'
import { Beranda } from './pages/Beranda'
import { HalamanBelanja } from './pages/Belanja'
import { DetailKendaraan, HalamanKendaraan } from './pages/Kendaraan'
import { Masuk, SandiBaru } from './pages/Masuk'
import { HalamanPilihan } from './pages/MenuPilihan'
import { HalamanOpname } from './pages/Opname'
import { Pengaturan } from './pages/Pengaturan'
import { Kabar } from './ui/Kabar'

const MENU = [
  { ke: '', teks: 'Beranda', Ikon: House },
  { ke: 'belanja', teks: 'Belanja', Ikon: ShoppingBasket },
  { ke: 'kendaraan', teks: 'Kendaraan', Ikon: Motorbike },
  { ke: 'barang', teks: 'Barang', Ikon: Sofa },
]

const useAlamat = () =>
  useSyncExternalStore(
    (f) => {
      window.addEventListener('hashchange', f)
      return () => window.removeEventListener('hashchange', f)
    },
    () => location.hash.replace(/^#\/?/, ''),
  )

export function App() {
  const [sesi, setSesi] = useState<Session | null | undefined>(() => (supabase ? (sesiTersimpan() ?? undefined) : null))
  const [gantiSandi, setGantiSandi] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const klien = supabase
    const awal = sesiTersimpan()
    if (awal) masukAkun(klien, awal.user.id)
    const { data } = klien.auth.onAuthStateChange((kejadian, s) => {
      if (kejadian === 'PASSWORD_RECOVERY') setGantiSandi(true)
      // Supabase melarang memanggil fungsinya langsung di sini, jadi ditunda sesaat.
      setTimeout(() => {
        if (s) masukAkun(klien, s.user.id)
        else if (kejadian === 'SIGNED_OUT') keluarAkun()
        // Token belum bisa diperbarui karena tidak ada internet: tetap pakai sesi yang tersimpan.
        else if (sesiTersimpan()) return
        setSesi(s)
      })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <>
      {sesi === undefined ? (
        <div className="memuat"><img src={logo} alt="StockHome" /></div>
      ) : supabase && !sesi ? (
        <Masuk />
      ) : gantiSandi ? (
        <SandiBaru selesai={() => setGantiSandi(false)} />
      ) : (
        <Kerangka akun={sesi ? { id: sesi.user.id, email: sesi.user.email ?? '' } : undefined} />
      )}
      <Kabar />
    </>
  )
}

function Kerangka({ akun }: { akun?: { id: string; email: string } }) {
  const alamat = useAlamat()
  const [bagian, id] = alamat.split('/')
  const g = useGudang()
  const foto = useRakFoto()

  useEffect(() => {
    window.scrollTo(0, 0)
    const nama = MENU.find((m) => m.ke === bagian)?.teks ?? 'Pengaturan'
    document.title = bagian ? `${nama} · StockHome` : 'StockHome'
  }, [alamat, bagian])

  return (
    <div className="kerangka">
      <header className="atas">
        <a href="#/" className="logo"><img src={logo} alt="StockHome" /></a>
        {(g.status === 'tertunda' || foto.gagal) && (
          <span className="tertunda" title="Perubahan aman di perangkat ini dan dikirim saat tersambung">
            <CloudOff aria-hidden /> Belum terkirim
          </span>
        )}
        <a href="#/pengaturan" className="ikon" aria-label="Pengaturan" aria-current={bagian === 'pengaturan' ? 'page' : undefined}>
          <Settings />
        </a>
      </header>
      <nav aria-label="Menu utama">
        {MENU.map(({ ke, teks, Ikon }) => (
          <a key={ke} href={`#/${ke}`} aria-current={bagian === ke ? 'page' : undefined}>
            <span><Ikon aria-hidden /></span>
            {teks}
          </a>
        ))}
      </nav>
      <main>
        {g.gagalSimpan && (
          <p className="peringatan" role="alert">
            Perangkat ini menolak menyimpan data. Kosongkan ruang penyimpanan atau keluar dari mode penyamaran, lalu unduh cadangan di Pengaturan.
          </p>
        )}
        {bagian === 'belanja' && id === 'opname' ? <HalamanOpname />
          : bagian === 'belanja' ? <HalamanBelanja awalStok={id === 'stok'} key={id} />
          : bagian === 'kendaraan' ? (id ? <DetailKendaraan id={id} key={id} /> : <HalamanKendaraan />)
          : bagian === 'barang' ? <HalamanBarang />
          : bagian === 'pengaturan' && id === 'pilihan' ? <HalamanPilihan />
          : bagian === 'pengaturan' ? <Pengaturan akun={akun} />
          : <Beranda />}
      </main>
    </div>
  )
}
