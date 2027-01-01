<img src="assets/logo-asli.png" alt="StockHome" width="420">

Aplikasi web untuk mencatat belanja bulanan, stok di rumah, kendaraan, dan barang rumah beserta harga beli dan harga jualnya. Bisa dipasang di layar utama HP dan tetap terbuka tanpa internet.

## Isi aplikasi

- **Belanja:** daftar belanja, harga, total per bulan, dan stok di rumah. Barang yang ditandai sudah dibeli menambah stok. Jumlah beli yang disarankan adalah kebutuhan sebulan ditambah stok aman, dikurangi stok sekarang. Kebutuhan dihitung dari pemakaian nyata menurut stock opname tiga bulan terakhir, atau dari rata-rata pembelian bila opname belum cukup.
- **Stok aman:** cadangan yang sebaiknya selalu ada. Bisa diisi per barang; bila kosong, dihitung seperempat kebutuhan sebulan. Stok yang menyentuh angka ini ditandai menipis dan muncul di saran belanja.
- **Kendaraan:** catatan servis, BBM, dan pajak, dengan pengingat 30 hari atau 500 km sebelum jatuh tempo.
- **Barang rumah:** lokasi, harga beli, perkiraan harga jual, dan selisihnya setelah terjual.
- **Stock opname:** hitung stok fisik, lihat selisihnya, sesuaikan stok, dan simpan riwayatnya.
- **Gambar:** tampil di daftar belanja supaya produk mudah dicocokkan di toko. Sampai empat gambar untuk tiap stok, barang rumah, dan kendaraan. Gambar dikecilkan di HP, lokasi GPS-nya dibuang, dan disimpan di tempat privat.
- **Rumah bersama:** undang anggota keluarga lewat alamat email. Tiap orang memakai akunnya sendiri dan mengisi data yang sama.
- **Menu pilihan:** tambah, ganti nama, atau hapus isi menu kategori, satuan, lokasi, jenis kendaraan, dan jenis catatan.
- **Pengaturan:** unduh Excel, unduh dan pulihkan cadangan, serta hapus data lama sekaligus.

Rencana dan pekerjaan dicatat di [Issues](../../issues).

## Menyiapkan Supabase

1. Buka **SQL Editor**, tempel isi [`supabase/skema.sql`](supabase/skema.sql), lalu tekan **Run**. Skrip ini membuat tabel, tempat foto, dan aturan agar setiap akun hanya melihat data rumahnya sendiri. Jalankan lagi setiap kali berkas ini berubah; data yang ada tetap aman.
2. Buka **Authentication > URL Configuration**, lalu isi **Site URL** dengan alamat aplikasi. Tautan konfirmasi email dan atur ulang kata sandi memakai alamat ini.
3. Buka aplikasi dan buat akun. Setelah semua akun keluarga dibuat, pendaftaran baru bisa ditutup di **Authentication > Sign In / Providers**.

Alamat proyek dan publishable key ada di [`src/config.ts`](src/config.ts). Keduanya memang dirancang untuk terlihat di browser. Secret key dan `service_role` key tidak boleh masuk ke repo ini.

Proyek Supabase paket gratis dijeda setelah seminggu tanpa aktivitas dan tidak punya cadangan otomatis, jadi unduh cadangan secara berkala.

## Isian dari beberapa orang

- Hanya kolom yang diubah yang dikirim, jadi dua orang bisa mengubah bagian berbeda dari barang yang sama. Untuk kolom yang sama, yang terakhir terkirim yang dipakai.
- Stok ditambah dan dikurangi, bukan ditimpa. Ini berlaku juga untuk isian tanpa internet yang baru terkirim belakangan.
- Belanjaan yang dicentang dua orang dicatat sebagai dua pembelian.
- Pembelian yang masuk saat stock opname tetap dihitung. Bila dua orang menghitung jumlah yang berbeda, aplikasi meminta pengguna memilih yang benar.

## Menjalankan di komputer

```sh
npm install
npm run dev     # jalankan aplikasi
npm test        # uji perhitungan dan sinkronisasi
npm run build   # hasil siap terbit di dist/
```

Untuk mencoba tanpa login, jalankan `VITE_SUPABASE_URL= npm run dev`.

Setiap perubahan di `main` diuji lalu diterbitkan ke GitHub Pages.

## Susunan kode

- `src/data/gudang.ts` menyimpan data di perangkat dan menyamakannya dengan database.
- `src/data/gabung.ts` berisi aturan menggabungkan isian beberapa orang. Aturan yang sama ada di fungsi `kirim_perubahan` di `supabase/skema.sql`; ubah keduanya bersamaan.
- `src/data/foto.ts` melakukan hal yang sama untuk foto. Foto yang tidak dipakai lagi dihapus dari server setelah 10 menit.
- `src/data/supabase.ts` adalah satu-satunya penghubung data ke Supabase.
- `src/data/hitung.ts` berisi semua perhitungan dan pengingat.
- `src/pages/` berisi halaman, `src/ui/` berisi bagian tampilan yang dipakai bersama.
