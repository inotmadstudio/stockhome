-- Skema StockHome. Jalankan sekali di Supabase: SQL Editor > New query > Run.
-- Aman dijalankan ulang.
--
-- Tabel sengaja tanpa foreign key: aplikasi bisa dipakai tanpa internet, jadi
-- perubahan dari beberapa perangkat dapat tiba dengan urutan berbeda.

create table if not exists public.produk (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  nama text not null,
  kategori text not null default '',
  satuan text not null default '',
  stok numeric not null default 0,
  stok_min numeric not null default 0,
  harga_terakhir numeric
);

create table if not exists public.belanja (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  produk_id uuid,
  nama text not null,
  jumlah numeric not null default 1,
  satuan text not null default '',
  harga numeric,
  dibeli_pada date
);

create table if not exists public.kendaraan (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  nama text not null,
  jenis text not null default 'Motor',
  plat text not null default '',
  tahun numeric,
  km numeric,
  pajak_berikutnya date,
  stnk_berikutnya date,
  servis_berikutnya date,
  servis_km numeric
);

create table if not exists public.catatan_kendaraan (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  kendaraan_id uuid not null,
  tipe text not null,
  tanggal date not null,
  km numeric,
  liter numeric,
  biaya numeric,
  keterangan text not null default ''
);

create table if not exists public.barang (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  nama text not null,
  kategori text not null default '',
  lokasi text not null default '',
  tanggal_beli date,
  harga_beli numeric,
  harga_jual numeric,
  status text not null default 'dimiliki',
  tanggal_jual date,
  catatan text not null default ''
);

-- Setiap akun hanya bisa membaca dan mengubah datanya sendiri.
do $$
declare t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "milik sendiri" on public.%I', t);
    execute format(
      'create policy "milik sendiri" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_id', t);
    -- Tanpa login harus ditolak, bukan dibalas kosong: aplikasi menganggap balasan kosong
    -- sebagai "semua data sudah dihapus".
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
