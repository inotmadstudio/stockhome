import { ArrowLeft, Check } from 'lucide-react'
import { useState } from 'react'
import { JARAK_OPNAME, angka, hariIni, tanggal } from '../data/hitung'
import type { HasilOpname, Opname } from '../data/model'
import { type Draf, aksiOpname, aksiPilih, bentrokOpname, bacaDraf, buangDraf, hasilOpname, hitung, selisih, simpanDraf } from '../data/opname'
import { gudang, useGudang } from '../data/pakai'
import { sesiTersimpan } from '../data/supabase'
import { Kosong } from '../ui/bagian'
import { FotoBaris } from '../ui/Foto'
import { InputAngka, unik } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'
import { useKebiasaan } from './Belanja'

function Selisih({ h }: { h: HasilOpname }) {
  const n = selisih(h)
  if (!n) return <span className="selisih">Sesuai</span>
  return <span className={`selisih ${n < 0 ? 'kurang' : 'lebih'}`}>{n < 0 ? 'Kurang' : 'Lebih'} {angka(Math.abs(n))} {h.satuan}</span>
}

/** Siapa dan kapan, misalnya "ani, 1 Jan 2027 10.05". */
const oleh = (o: Opname) =>
  [o.oleh.split('@')[0], `${tanggal(o.tanggal)} ${new Date(o.dibuat).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`]
    .filter(Boolean).join(', ')

export function HalamanOpname() {
  const { data } = useGudang()
  const [draf, setDraf] = useState<Draf>(bacaDraf)
  // Dinaikkan saat nilai diisi lewat tombol, supaya kotak angka menampilkan nilai barunya.
  const [isiUlang, setIsiUlang] = useState(0)
  const [periksa, setPeriksa] = useState(false)
  const [lihat, setLihat] = useState<Opname | null>(null)

  const ubah = (d: Draf) => {
    setDraf(d)
    simpanDraf(d)
  }
  const produk = [...data.produk].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  const hasil = hasilOpname(produk, draf)
  const kebutuhan = useKebiasaan().filter((k) => k.sumber === 'opname')
  const beda = hasil.filter((h) => selisih(h) !== 0)
  const bentrok = bentrokOpname(produk, data.opname)
  const riwayat = [...data.opname].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.dibuat.localeCompare(a.dibuat))

  const simpan = () => {
    const balik = gudang.lakukan(aksiOpname(produk, draf, hariIni(), sesiTersimpan()?.user.email))
    setDraf({})
    buangDraf()
    setPeriksa(false)
    window.scrollTo(0, 0)
    kabari(beda.length ? `Stock opname disimpan, ${beda.length} stok disesuaikan` : 'Stock opname disimpan', balik)
  }

  return (
    <div className="opname formulir">
      <a href="#/belanja/stok" className="kembali"><ArrowLeft aria-hidden /> Stok di rumah</a>
      <div>
        <h1>Stock opname</h1>
        <p className="redup">Hitung barang yang benar-benar ada di rumah. Hitungan tersimpan di perangkat ini, jadi bisa dilanjutkan nanti.</p>
      </div>
      {bentrok.map((b) => (
        <section key={b.produk.id} className="peringatan kuning bentrok">
          <b>{b.produk.nama} dihitung berbeda</b>
          <p>Pilih jumlah yang benar. Stok akan mengikuti pilihan ini.</p>
          <div className="tombol-tombol">
            {b.pilihan.map(({ opname: o, hasil: h }) => (
              <button
                key={o.id} className="tombol"
                onClick={() => kabari(`Stok ${b.produk.nama} memakai hitungan ${angka(h.fisik)} ${h.satuan}`.trim(), gudang.lakukan(aksiPilih(b, o.id)))}
              >
                <span>{angka(h.fisik)} {h.satuan}<small>{oleh(o)}</small></span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {!produk.length && <Kosong judul="Belum ada stok untuk dihitung">Tambahkan stok lebih dulu di halaman Stok di rumah.</Kosong>}
      {unik(...produk.map((p) => p.kategori || 'Lainnya')).map((k) => (
        <section key={k} className="kolom">
          <h2>{k}</h2>
          <ul className="daftar">
            {produk.filter((p) => (p.kategori || 'Lainnya') === k).map((p) => {
              const h = hasil.find((x) => x.produk_id === p.id)
              return (
                <li key={p.id} className="baris">
                  <FotoBaris foto={p.foto} nama={p.nama} tambah={(id) => gudang.lakukan([{ tabel: 'produk', simpan: { ...p, foto: [id] } }])} />
                  <span className="isi">
                    <b>{p.nama}</b>
                    <small>Tercatat {angka(h?.tercatat ?? p.stok)} {p.satuan}</small>
                    {h && <Selisih h={h} />}
                  </span>
                  <span className="hitung">
                    <label>
                      <span className="tersembunyi">Jumlah fisik {p.nama}</span>
                      <InputAngka
                        key={isiUlang} tipe="angka" nilai={draf[p.id]?.fisik ?? null}
                        ubah={(n) => {
                          const { [p.id]: _, ...sisa } = draf
                          ubah(n === null ? sisa : { ...sisa, [p.id]: hitung(p, n, data.belanja, hariIni()) })
                        }}
                      />
                    </label>
                    <button
                      className="tombol lembut" aria-label={`${p.nama} sesuai catatan`}
                      onClick={() => { ubah({ ...draf, [p.id]: hitung(p, p.stok, data.belanja, hariIni()) }); setIsiUlang(isiUlang + 1) }}
                    >
                      <Check aria-hidden />
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {produk.length > 0 && (
        <div className="bilah">
          <span>{hasil.length} dari {produk.length} dihitung</span>
          <button className="tombol utama" disabled={!hasil.length} onClick={() => setPeriksa(true)}>Periksa hasil</button>
        </div>
      )}
      {riwayat.length > 0 && (
        <section className="kolom">
          <h2>Perkiraan kebutuhan bulanan</h2>
          {kebutuhan.length ? (
            <ul className="daftar">
              {kebutuhan.map((k) => (
                <li key={k.produk_id} className="baris">
                  <span className="isi"><b>{k.nama}</b><small>{k.saran ? `Beli ${angka(k.saran)} ${k.satuan} lagi` : 'Stok masih cukup'}, sisa {angka(k.sudahAda)}</small></span>
                  <span className="nilai">{angka(k.perBulan)} {k.satuan}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="redup">Muncul setelah barang yang sama dihitung dua kali dengan jarak minimal {JARAK_OPNAME} hari.</p>
          )}
        </section>
      )}
      {riwayat.length > 0 && (
        <section className="kolom">
          <h2>Riwayat</h2>
          <ul className="daftar">
            {riwayat.map((o) => (
              <li key={o.id}>
                <button className="baris" onClick={() => setLihat(o)}>
                  <span className="isi"><b>{tanggal(o.tanggal)}</b><small>{o.hasil.length} barang dihitung{o.oleh && ` oleh ${o.oleh.split('@')[0]}`}</small></span>
                  <span className="nilai">{o.hasil.filter((h) => !h.batal && selisih(h)).length} selisih</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {periksa && (
        <Lembar judul="Hasil stock opname" tutup={() => setPeriksa(false)}>
          <div className="formulir">
            <p>
              {beda.length ? `${beda.length} dari ${hasil.length} barang berbeda dengan catatan. Stoknya akan disesuaikan.` : `Semua ${hasil.length} barang sesuai dengan catatan.`}
              {hasil.length < produk.length && ` ${produk.length - hasil.length} barang yang belum dihitung tidak berubah.`}
            </p>
            {beda.length > 0 && <DaftarHasil hasil={beda} />}
            <div className="aksi-form"><button className="tombol utama" onClick={simpan}>{beda.length ? 'Sesuaikan stok' : 'Simpan hasil'}</button></div>
          </div>
        </Lembar>
      )}
      {lihat && (
        <Lembar judul={`Stock opname ${tanggal(lihat.tanggal)}`} tutup={() => setLihat(null)}>
          <div className="formulir">
            <DaftarHasil hasil={lihat.hasil} />
            <div className="aksi-form">
              <button
                className="tombol bahaya lebar"
                onClick={() => {
                  kabari('Riwayat dihapus, stok tidak berubah', gudang.lakukan([{ tabel: 'opname', hapus: lihat.id }]))
                  setLihat(null)
                }}
              >
                Hapus riwayat ini
              </button>
            </div>
          </div>
        </Lembar>
      )}
    </div>
  )
}

const DaftarHasil = ({ hasil }: { hasil: HasilOpname[] }) => (
  <ul className="daftar">
    {hasil.map((h) => (
      <li key={h.produk_id + h.nama} className="baris">
        <span className="isi"><b>{h.nama}</b><small>Tercatat {angka(h.tercatat)}, dihitung {angka(h.fisik)} {h.satuan}</small></span>
        {h.batal ? <span className="redup">Tidak dipakai</span> : <Selisih h={h} />}
      </li>
    ))}
  </ul>
)
