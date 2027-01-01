import { type FormEvent, useState } from 'react'
import { supabase } from '../data/supabase'
import logo from '../logo.png'

const PESAN: Record<string, string> = {
  invalid_credentials: 'Email atau kata sandi salah.',
  email_not_confirmed: 'Email belum dikonfirmasi. Buka tautan di email dari Supabase.',
  user_already_exists: 'Email ini sudah terdaftar. Silakan masuk.',
  weak_password: 'Kata sandi terlalu lemah. Pakai minimal 8 karakter dengan huruf dan angka.',
  signup_disabled: 'Pendaftaran akun baru sedang ditutup.',
  same_password: 'Kata sandi baru harus berbeda dari yang lama.',
  over_email_send_rate_limit: 'Terlalu banyak email dikirim. Coba lagi satu jam lagi.',
}
const artikan = (e: { code?: string }) =>
  PESAN[e.code ?? ''] ?? 'Tidak bisa terhubung ke server. Periksa internet, lalu coba lagi.'

type Mode = 'masuk' | 'daftar' | 'lupa'
const TEKS: Record<Mode, { judul: string; tombol: string }> = {
  masuk: { judul: 'Masuk', tombol: 'Masuk' },
  daftar: { judul: 'Buat akun', tombol: 'Buat akun' },
  lupa: { judul: 'Atur ulang kata sandi', tombol: 'Kirim tautan' },
}

export function Masuk() {
  const [mode, setMode] = useState<Mode>('masuk')
  const [sibuk, setSibuk] = useState(false)
  const [pesan, setPesan] = useState<{ teks: string; salah: boolean } | null>(null)
  const pindah = (m: Mode) => {
    setMode(m)
    setPesan(null)
  }

  const kirim = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const isi = new FormData(e.currentTarget)
    const email = String(isi.get('email')).trim()
    const password = String(isi.get('sandi') ?? '')
    const alamat = location.origin + location.pathname
    const auth = supabase!.auth
    setSibuk(true)
    setPesan(null)
    const { data, error } =
      mode === 'masuk' ? await auth.signInWithPassword({ email, password })
      : mode === 'daftar' ? await auth.signUp({ email, password, options: { emailRedirectTo: alamat } })
      : await auth.resetPasswordForEmail(email, { redirectTo: alamat })
    setSibuk(false)
    if (error) setPesan({ teks: artikan(error), salah: true })
    else if (mode === 'lupa') setPesan({ teks: `Bila ${email} terdaftar, tautan sudah dikirim. Buka tautannya di perangkat ini.`, salah: false })
    else if (mode === 'daftar' && data && !('session' in data && data.session))
      setPesan({ teks: `Buka email di ${email} dan ketuk tautan konfirmasi, lalu masuk di sini.`, salah: false })
  }

  return (
    <main className="masuk">
      <img src={logo} alt="StockHome" />
      <form onSubmit={(e) => void kirim(e)} className="formulir" key={mode}>
        <h1>{TEKS[mode].judul}</h1>
        <div className="kolom">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        {mode !== 'lupa' && (
          <div className="kolom">
            <label htmlFor="sandi">Kata sandi</label>
            <input id="sandi" name="sandi" type="password" required minLength={mode === 'daftar' ? 8 : undefined}
              autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'} aria-describedby={mode === 'daftar' ? 'sandi-b' : undefined} />
            {mode === 'daftar' && <small id="sandi-b">Minimal 8 karakter</small>}
          </div>
        )}
        {pesan && <p role="alert" className={pesan.salah ? 'peringatan' : 'peringatan hijau'}>{pesan.teks}</p>}
        <button className="tombol utama lebar" disabled={sibuk}>{sibuk ? 'Tunggu sebentar' : TEKS[mode].tombol}</button>
        <div className="tautan">
          {mode === 'masuk' ? (
            <>
              <button type="button" onClick={() => pindah('daftar')}>Buat akun</button>
              <button type="button" onClick={() => pindah('lupa')}>Lupa kata sandi</button>
            </>
          ) : (
            <button type="button" onClick={() => pindah('masuk')}>Kembali ke Masuk</button>
          )}
        </div>
      </form>
    </main>
  )
}

export function SandiBaru({ selesai }: { selesai: () => void }) {
  const [salah, setSalah] = useState('')
  const kirim = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get('sandi'))
    const { error } = await supabase!.auth.updateUser({ password })
    if (error) setSalah(artikan(error))
    else selesai()
  }
  return (
    <main className="masuk">
      <img src={logo} alt="StockHome" />
      <form onSubmit={(e) => void kirim(e)} className="formulir">
        <h1>Kata sandi baru</h1>
        <div className="kolom">
          <label htmlFor="sandi">Kata sandi baru</label>
          <input id="sandi" name="sandi" type="password" autoComplete="new-password" minLength={8} required />
          <small>Minimal 8 karakter</small>
        </div>
        {salah && <p role="alert" className="peringatan">{salah}</p>}
        <button className="tombol utama lebar">Simpan kata sandi</button>
      </form>
    </main>
  )
}
