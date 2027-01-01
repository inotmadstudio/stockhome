-- Skema StockHome. Jalankan di Supabase: SQL Editor > New query > Run.
-- Aman dijalankan ulang; data yang sudah ada tidak berubah.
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

-- `hasil` berisi salinan nama dan jumlah saat dihitung, supaya riwayat tidak berubah
-- ketika stok diganti nama atau dihapus.
create table if not exists public.opname (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  tanggal date not null,
  hasil jsonb not null default '[]'
);

-- Perubahan isi menu (kategori, satuan, dan lainnya). Pilihan bawaan ada di aplikasi.
create table if not exists public.pilihan (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  menu text not null,
  nama text not null,
  dihapus boolean not null default false
);

-- Stok aman yang kosong berarti dihitung otomatis. Nol dari versi lama berarti belum diisi.
do $$
begin
  if exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'produk' and column_name = 'stok_min' and is_nullable = 'NO') then
    alter table public.produk alter column stok_min drop not null, alter column stok_min drop default;
    update public.produk set stok_min = null where stok_min = 0;
  end if;
end $$;

-- Bagian stok yang berasal dari hitungan fisik. Dipisahkan dari keluar-masuk barang, supaya dua
-- orang yang menghitung barang yang sama tidak mengoreksi dua kali.
alter table public.produk add column if not exists koreksi numeric not null default 0;
-- Stock opname terakhir yang menghitung stok ini, untuk mengenali dua hitungan yang bersamaan.
alter table public.produk add column if not exists hitung_id uuid;
alter table public.opname add column if not exists oleh text not null default '';

-- Berbagi rumah. Data satu rumah tetap tercatat atas nama pemiliknya (user_id); anggota
-- mendapat akses lewat tabel ini. Satu akun hanya bisa berada di satu rumah.
-- Kedua tabel hanya bisa disentuh lewat fungsi di bawah.
create table if not exists public.anggota_rumah (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pemilik_id uuid not null references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  check (user_id <> pemilik_id)
);
create index if not exists anggota_rumah_pemilik on public.anggota_rumah (pemilik_id);

-- Undangan berlaku untuk satu alamat email, sampai diterima, ditolak, atau dibatalkan.
create table if not exists public.undangan_rumah (
  pemilik_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  dibuat timestamptz not null default now(),
  primary key (pemilik_id, email)
);

alter table public.anggota_rumah enable row level security;
alter table public.undangan_rumah enable row level security;
revoke all on public.anggota_rumah, public.undangan_rumah from anon, authenticated;

-- Akun yang datanya sedang dipakai: pemilik rumah bila bergabung, selain itu diri sendiri.
create or replace function public.pemilik_data() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.pemilik_id from public.anggota_rumah a where a.user_id = auth.uid()), auth.uid())
$$;

create or replace function public.rumah_saya() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'pemilik', public.pemilik_data(),
    'anggota', (select count(*) from public.anggota_rumah a where a.pemilik_id = public.pemilik_data())
  )
$$;

create or replace function public.daftar_anggota() returns table (id uuid, email text, pemilik boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, u.id = public.pemilik_data()
  from auth.users u
  where u.id = public.pemilik_data()
     or u.id in (select a.user_id from public.anggota_rumah a where a.pemilik_id = public.pemilik_data())
  order by 3 desc, 2
$$;

-- Email akun ini. Kosong bila belum dikonfirmasi, supaya undangan tidak bisa diambil orang
-- yang mendaftar dengan email milik orang lain.
create or replace function public.email_saya() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.undang_anggota(email_anggota text) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(email_anggota));
begin
  if auth.uid() is null then raise exception 'BELUM_MASUK'; end if;
  if public.pemilik_data() <> auth.uid() then raise exception 'BUKAN_PEMILIK'; end if;
  if e is null or e !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(e) > 254 then raise exception 'EMAIL_SALAH'; end if;
  if exists (select 1 from public.daftar_anggota() d where lower(d.email) = e) then raise exception 'SUDAH_ANGGOTA'; end if;
  if (select count(*) from public.undangan_rumah u where u.pemilik_id = auth.uid()) >= 20 then raise exception 'TERLALU_BANYAK'; end if;
  insert into public.undangan_rumah (pemilik_id, email) values (auth.uid(), e) on conflict do nothing;
end $$;

create or replace function public.batal_undangan(email_anggota text) returns void
language sql security definer set search_path = '' as $$
  delete from public.undangan_rumah u where u.pemilik_id = auth.uid() and u.email = lower(trim(email_anggota))
$$;

-- Undangan yang dikirim akun ini dan belum dijawab.
create or replace function public.daftar_undangan() returns table (email text)
language sql stable security definer set search_path = '' as $$
  select u.email from public.undangan_rumah u where u.pemilik_id = auth.uid() order by u.dibuat
$$;

-- Undangan dari orang lain untuk akun ini.
create or replace function public.undangan_masuk() returns table (pemilik uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.pemilik_id, a.email::text from public.undangan_rumah u join auth.users a on a.id = u.pemilik_id
  where u.email = public.email_saya() order by u.dibuat
$$;

create or replace function public.terima_undangan(dari uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.undangan_rumah u where u.pemilik_id = dari and u.email = public.email_saya()) then
    raise exception 'UNDANGAN_TIDAK_ADA';
  end if;
  if public.pemilik_data() <> auth.uid() then raise exception 'SUDAH_BERGABUNG'; end if;
  if exists (select 1 from public.anggota_rumah a where a.pemilik_id = auth.uid()) then raise exception 'PUNYA_ANGGOTA'; end if;
  -- Pengundang sendiri sudah pindah ke rumah lain.
  if exists (select 1 from public.anggota_rumah a where a.user_id = dari) then raise exception 'UNDANGAN_TIDAK_ADA'; end if;
  insert into public.anggota_rumah (user_id, pemilik_id) values (auth.uid(), dari);
  delete from public.undangan_rumah u where u.pemilik_id = auth.uid() or (u.pemilik_id = dari and u.email = public.email_saya());
end $$;

create or replace function public.tolak_undangan(dari uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.undangan_rumah u where u.pemilik_id = dari and u.email = public.email_saya()
$$;

-- Anggota mengeluarkan dirinya sendiri, atau pemilik mengeluarkan anggotanya.
create or replace function public.keluarkan_anggota(anggota uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.anggota_rumah a
    where a.user_id = anggota and (a.user_id = auth.uid() or a.pemilik_id = auth.uid())
$$;

revoke execute on function public.email_saya(), public.pemilik_data(), public.rumah_saya(), public.daftar_anggota(), public.undang_anggota(text), public.batal_undangan(text),
  public.daftar_undangan(), public.undangan_masuk(), public.terima_undangan(uuid), public.tolak_undangan(uuid), public.keluarkan_anggota(uuid) from public, anon;
revoke execute on function public.email_saya() from authenticated;
grant execute on function public.pemilik_data(), public.rumah_saya(), public.daftar_anggota(), public.undang_anggota(text), public.batal_undangan(text),
  public.daftar_undangan(), public.undangan_masuk(), public.terima_undangan(uuid), public.tolak_undangan(uuid), public.keluarkan_anggota(uuid) to authenticated;

-- Kiriman yang sudah diproses. Kiriman yang diulang karena sinyal putus tidak dihitung dua kali.
create table if not exists public.aksi_terkirim (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dibuat timestamptz not null default now(),
  -- Untuk stok yang dibuat dua orang bersamaan: id stok yang dipakai sebagai gantinya.
  jadi uuid
);

-- Setiap akun hanya bisa membaca dan mengubah data rumahnya sendiri.
do $$
declare t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang', 'opname', 'pilihan', 'aksi_terkirim'] loop
    if t <> 'aksi_terkirim' then
      execute format('alter table public.%I add column if not exists foto text[] not null default ''{}''', t);
    end if;
    execute format('alter table public.%I alter column user_id set default public.pemilik_data()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "milik sendiri" on public.%I', t);
    execute format(
      'create policy "milik sendiri" on public.%I for all to authenticated
         using (user_id = (select public.pemilik_data())) with check (user_id = (select public.pemilik_data()))', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_id', t);
    -- Tanpa login harus ditolak, bukan dibalas kosong: aplikasi menganggap balasan kosong
    -- sebagai "semua data sudah dihapus".
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Menggabungkan perubahan dari beberapa perangkat. Tiap kelompok berasal dari satu tindakan dan
-- diproses utuh. Aturannya sama dengan src/data/gabung.ts:
--   * hanya kolom yang diubah yang ditulis, jadi isian orang lain di kolom lain tetap ada;
--   * stok ditambah atau dikurangi, bukan ditimpa;
--   * barang yang dicentang dua orang dicatat sebagai dua pembelian, dan stoknya dijumlahkan;
--   * pembatalan oleh dua orang hanya mengurangi stok satu kali;
--   * data yang sudah dihapus tidak hidup lagi karena suntingan lama.
-- Mengembalikan id kelompok yang pembeliannya ternyata juga dicatat orang lain.
create or replace function public.kirim_perubahan(rumah uuid, kelompok jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  g jsonb; u jsonb; t text; kol text; brs uuid; mentah boolean; ganda jsonb := '[]';
  lama public.belanja; kini public.belanja; dobel boolean; asli uuid;
begin
  if rumah is distinct from public.pemilik_data() then raise exception 'PINDAH_RUMAH'; end if;
  -- Kiriman dalam satu rumah diproses bergantian.
  perform pg_advisory_xact_lock(hashtextextended(rumah::text, 0));
  delete from public.aksi_terkirim a where a.user_id = rumah and a.dibuat < now() - interval '90 days';

  for g in select * from jsonb_array_elements(kelompok) loop
    insert into public.aksi_terkirim (id, user_id) values ((g ->> 'id')::uuid, rumah) on conflict do nothing;
    if not found then continue; end if;
    mentah := coalesce((g ->> 'mentah')::boolean, false);

    dobel := null;
    select e -> 'baru' ->> 'dibeli_pada' is not null into dobel
      from jsonb_array_elements(g -> 'ubah') e
      join public.belanja b on b.id = (e ->> 'id')::uuid and b.user_id = rumah
      where not mentah and e ->> 'tabel' = 'belanja' and e ->> 'jenis' = 'ubah'
        and (e -> 'lama' ->> 'dibeli_pada' is null) <> (e -> 'baru' ->> 'dibeli_pada' is null)
        and (b.dibeli_pada is null) = (e -> 'baru' ->> 'dibeli_pada' is null)
      limit 1;
    if not dobel then continue; end if;
    dobel := coalesce(dobel, false);
    if dobel then ganda := ganda || jsonb_build_array(g ->> 'id'); end if;

    for u in select * from jsonb_array_elements(g -> 'ubah') loop
      t := u ->> 'tabel';
      brs := (u ->> 'id')::uuid;
      if t is null or t <> all (array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang', 'opname', 'pilihan']) then
        raise exception 'TABEL_ASING';
      end if;

      -- Dua orang membeli barang baru yang sama: pakai stok yang lebih dulu ada.
      if t = 'produk' then
        if u ->> 'jenis' = 'sisip' and not mentah and exists (
          select 1 from jsonb_array_elements(g -> 'ubah') e where e ->> 'tabel' = 'belanja' and e ->> 'jenis' = 'ubah'
        ) then
          select p.id into asli from public.produk p
            where p.user_id = rumah and lower(trim(p.nama)) = lower(trim(u -> 'baris' ->> 'nama')) and p.id <> brs limit 1;
          if found then
            insert into public.aksi_terkirim (id, user_id, jadi) values (brs, rumah, asli) on conflict do nothing;
            continue;
          end if;
        end if;
        select a.jadi into asli from public.aksi_terkirim a where a.id = brs and a.user_id = rumah and a.jadi is not null;
        if found then brs := asli; end if;
      elsif t = 'belanja' and u ->> 'jenis' = 'ubah' then
        select a.jadi into asli from public.aksi_terkirim a
          where a.id = (u -> 'baru' ->> 'produk_id')::uuid and a.user_id = rumah and a.jadi is not null;
        if found then
          u := jsonb_set(jsonb_set(u, '{baru,produk_id}', to_jsonb(asli)), '{kolom,produk_id}', to_jsonb(asli));
        end if;
      elsif t = 'belanja' and u ->> 'jenis' = 'sisip' then
        select a.jadi into asli from public.aksi_terkirim a
          where a.id = (u -> 'baris' ->> 'produk_id')::uuid and a.user_id = rumah and a.jadi is not null;
        if found then u := jsonb_set(u, '{baris,produk_id}', to_jsonb(asli)); end if;
      end if;

      if u ->> 'jenis' = 'hapus' then
        execute format('delete from public.%I where id = $1 and user_id = $2', t) using brs, rumah;
        continue;
      end if;

      if t = 'belanja' and u ->> 'jenis' = 'ubah' then
        select * into kini from public.belanja b where b.id = brs and b.user_id = rumah;
        if dobel then
          brs := (g ->> 'id')::uuid;
          lama := null;
          u := jsonb_build_object('tabel', t, 'id', brs, 'jenis', 'sisip', 'baris', (u -> 'baru') || jsonb_build_object('id', brs), 'hitung', true);
        elsif found then
          lama := kini;
        elsif u -> 'lama' ->> 'dibeli_pada' is null and u -> 'baru' ->> 'dibeli_pada' is not null then
          -- Sudah dihapus dari daftar, tetapi ternyata dibeli: pembeliannya tetap dicatat.
          lama := jsonb_populate_record(null::public.belanja, u -> 'lama');
          u := jsonb_build_object('tabel', t, 'id', brs, 'jenis', 'sisip', 'baris', u -> 'baru', 'hitung', true);
        else
          continue;
        end if;
      end if;

      if u ->> 'jenis' = 'sisip' then
        select string_agg(quote_ident(a.attname), ', ') into kol from pg_catalog.pg_attribute a
          where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped
            and (a.attname = 'user_id' or (u -> 'baris') ? a.attname);
        execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict (id) do nothing', t, kol)
          using (u -> 'baris') || jsonb_build_object('user_id', rumah, 'id', brs);
        if not coalesce((u ->> 'hitung')::boolean, false) then continue; end if;
      else
        if t = 'produk' then
          update public.produk p set stok = greatest(0, p.stok + coalesce((u ->> 'gerak')::numeric, 0)
              + coalesce((u -> 'kolom' ->> 'koreksi')::numeric - p.koreksi, 0))
            where p.id = brs and p.user_id = rumah;
        end if;
        select string_agg(quote_ident(a.attname), ', ') into kol from pg_catalog.pg_attribute a
          where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped
            and a.attname not in ('id', 'user_id', 'stok') and (u -> 'kolom') ? a.attname;
        if kol is not null then
          execute format('update public.%1$I set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) where id = $2 and user_id = $3', t, kol)
            using u -> 'kolom', brs, rumah;
        end if;
      end if;

      if t = 'belanja' and not mentah then
        select * into kini from public.belanja b where b.id = brs and b.user_id = rumah;
        update public.produk p set stok = greatest(0, p.stok
            - case when lama.dibeli_pada is not null and lama.produk_id = p.id then lama.jumlah else 0 end
            + case when kini.dibeli_pada is not null and kini.produk_id = p.id then kini.jumlah else 0 end)
          where p.user_id = rumah and p.id in (lama.produk_id, kini.produk_id);
      end if;
    end loop;
  end loop;
  return ganda;
end $$;
revoke execute on function public.kirim_perubahan(uuid, jsonb) from public, anon;
grant execute on function public.kirim_perubahan(uuid, jsonb) to authenticated;

-- Foto: bucket privat, satu folder untuk tiap rumah, paling besar 2 MB per foto.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('foto', 'foto', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "stockhome foto milik sendiri" on storage.objects;
create policy "stockhome foto milik sendiri" on storage.objects for all to authenticated
  using (bucket_id = 'foto' and (storage.foldername(name))[1] = (select public.pemilik_data())::text)
  with check (bucket_id = 'foto' and (storage.foldername(name))[1] = (select public.pemilik_data())::text);

-- Memberi tahu API bahwa ada kolom dan fungsi baru.
notify pgrst, 'reload schema';
