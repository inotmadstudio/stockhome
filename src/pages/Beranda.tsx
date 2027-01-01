import { ArrowRight, CalendarClock, PackageOpen } from 'lucide-react'
import { biayaTahun, dibeliBulan, hariIni, namaBulan, pengingat, perluDibeli, ringkasBarang, rupiah, totalBelanja } from '../data/hitung'
import { useGudang } from '../data/pakai'
import { Kosong } from '../ui/bagian'

export function Beranda() {
  const { data } = useGudang()
  const kini = hariIni()
  const bulan = kini.slice(0, 7)
  const sisa = data.belanja.filter((b) => !b.dibeli_pada).length
  const ingat = pengingat(data.kendaraan, kini)
  const tipis = perluDibeli(data.produk, data.belanja)
  const barang = ringkasBarang(data.barang)

  return (
    <div className="beranda">
      <h1 className="tersembunyi">Beranda</h1>
      <div className="rumah">
        <a href="#/belanja" className="laci-atap">
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
            <path d="M0 40.5V37Q0 31 5 28L42 3.5Q50-1.5 58 3.5L95 28Q100 31 100 37V40.5Z" />
          </svg>
          <div>
            <i className="pegangan" aria-hidden />
            <span>Belanja {namaBulan(bulan)}</span>
            <strong>{rupiah(totalBelanja(dibeliBulan(data.belanja, bulan)))}</strong>
            <span>{sisa ? `${sisa} barang masih perlu dibeli` : 'Daftar belanja sedang kosong'}</span>
          </div>
        </a>
        <div className="laci-bawah">
          <i className="pegangan" aria-hidden />
          <a href="#/kendaraan">
            <span>Biaya kendaraan {kini.slice(0, 4)}</span>
            <strong>{rupiah(biayaTahun(data.catatan_kendaraan, kini.slice(0, 4)))}</strong>
          </a>
          <a href="#/barang">
            <span>Nilai beli {barang.jumlahDimiliki} barang</span>
            <strong>{rupiah(barang.beli)}</strong>
          </a>
        </div>
      </div>

      <section>
        <h2>Perlu diperhatikan</h2>
        {!ingat.length && !tipis.length ? (
          <Kosong judul="Semua aman">
            Stok yang menipis serta jadwal pajak dan servis akan muncul di sini.
          </Kosong>
        ) : (
          <ul className="daftar">
            {ingat.map((p) => (
              <li key={p.kendaraan.id + p.judul + p.ket}>
                <a href={`#/kendaraan/${p.kendaraan.id}`} className="baris">
                  <CalendarClock className={p.lewat ? 'merah' : 'kuning'} aria-hidden />
                  <span className="isi">
                    <b>{p.judul} {p.kendaraan.nama}</b>
                    <small className={p.lewat ? 'merah' : undefined}>{p.ket}</small>
                  </span>
                  <ArrowRight aria-hidden />
                </a>
              </li>
            ))}
            {tipis.length > 0 && (
              <li>
                <a href="#/belanja" className="baris">
                  <PackageOpen className="kuning" aria-hidden />
                  <span className="isi">
                    <b>{tipis.length} stok menipis</b>
                    <small>{tipis.slice(0, 4).map((p) => p.nama).join(', ')}{tipis.length > 4 && ', dan lainnya'}</small>
                  </span>
                  <ArrowRight aria-hidden />
                </a>
              </li>
            )}
          </ul>
        )}
      </section>
    </div>
  )
}
