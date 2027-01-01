import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { gudang, useGudang } from '../data/pakai'
import { MENU_PILIHAN, type Menu, gantiPilihan, hapusPilihan, isiMenu, jumlahPemakai, tambahPilihan } from '../data/pilihan'
import { Kosong } from '../ui/bagian'
import { Formulir } from '../ui/Formulir'
import { kabari } from '../ui/Kabar'
import { Lembar } from '../ui/Lembar'

/** Mengubah isi menu kategori, satuan, dan lainnya. */
export function HalamanPilihan() {
  const { data } = useGudang()
  const [menu, setMenu] = useState<Menu>('kategori_stok')
  const [edit, setEdit] = useState<string | null>(null)
  const daftar = isiMenu(data, menu)
  const pakai = edit ? jumlahPemakai(data, menu, edit) : 0
  const kembar = (n: string) => daftar.some((d) => d.toLowerCase() === n.toLowerCase() && d !== edit)

  return (
    <div className="sempit">
      <a href="#/pengaturan" className="kembali"><ArrowLeft aria-hidden /> Pengaturan</a>
      <h1>Menu pilihan</h1>
      <div className="kolom">
        <label htmlFor="menu">Menu yang diubah</label>
        <select id="menu" value={menu} onChange={(e) => setMenu(e.target.value as Menu)}>
          {Object.entries(MENU_PILIHAN).map(([k, m]) => <option key={k} value={k}>{m.judul}</option>)}
        </select>
        {menu === 'tipe_catatan' && <small>Servis, BBM, pajak, dan STNK selalu ada karena dipakai untuk pengingat.</small>}
      </div>
      {daftar.length ? (
        <ul className="daftar">
          {daftar.map((n) => (
            <li key={n} className="baris">
              <span className="isi">{n}</span>
              <button className="ikon" onClick={() => setEdit(n)} aria-label={`Ubah ${n}`}><Pencil /></button>
              <button
                className="ikon" aria-label={`Hapus ${n}`}
                onClick={() => {
                  const dipakai = jumlahPemakai(data, menu, n)
                  kabari(`${n} dihapus dari menu${dipakai ? `. ${dipakai} data tetap memakainya` : ''}`, gudang.lakukan(hapusPilihan(data, menu, n)))
                }}
              >
                <Trash2 />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Kosong judul="Menu ini kosong">Tambahkan pilihan pertama.</Kosong>
      )}
      <button className="tombol utama" onClick={() => setEdit('')}><Plus aria-hidden /> Tambah pilihan</button>
      {edit !== null && (
        <Lembar judul={edit ? `Ubah ${edit}` : 'Tambah pilihan'} tutup={() => setEdit(null)}>
          <Formulir
            awal={{ nama: edit }}
            kolom={[{ kunci: 'nama', label: 'Nama', wajib: true }]}
            anak={(v) =>
              kembar(v.nama.trim()) ? <p className="redup">{v.nama.trim()} sudah ada di menu{edit ? ', jadi keduanya akan digabung' : ''}.</p>
              : pakai ? <p className="redup">{pakai} data yang memakai {edit} ikut berganti nama.</p> : null
            }
            simpan={({ nama }) => {
              if (nama !== edit)
                kabari(`${nama} disimpan`, gudang.lakukan(edit ? gantiPilihan(data, menu, edit, nama) : tambahPilihan(data, menu, nama)))
              setEdit(null)
            }}
          />
        </Lembar>
      )}
    </div>
  )
}
