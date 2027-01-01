-- Uji skema.sql di PostgreSQL biasa dengan tiruan kecil dari lingkungan Supabase.
-- Jalankan dari akar repo pada database KOSONG: psql -v ON_ERROR_STOP=1 -f supabase/uji-aturan.sql
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email varchar(255), email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('uji.uid', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, public, storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
-- Meniru hak bawaan Supabase, supaya pencabutan hak anon ikut teruji.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || h)::uuid, h || '@rumah.id', now() from unnest(array['a', 'b', 'c']) h;
\i supabase/skema.sql
\i supabase/skema.sql

set role authenticated;
set uji.uid = '00000000-0000-0000-0000-00000000000a';
insert into produk (id, nama, foto) values ('10000000-0000-0000-0000-000000000001', 'Gula A', array['x']);
insert into storage.objects (bucket_id, name) values ('foto', auth.uid() || '/a.jpg');
insert into belanja (id, nama) values (gen_random_uuid(), 'x');
insert into kendaraan (id, nama) values (gen_random_uuid(), 'x');
insert into catatan_kendaraan (id, kendaraan_id, tipe, tanggal) values (gen_random_uuid(), gen_random_uuid(), 'bbm', '2027-01-01');
insert into barang (id, nama) values (gen_random_uuid(), 'x');
insert into opname (id, tanggal) values (gen_random_uuid(), '2027-01-01');
insert into pilihan (id, menu, nama) values (gen_random_uuid(), 'satuan', 'x');
insert into aksi_terkirim (id) values (gen_random_uuid());

set uji.uid = '00000000-0000-0000-0000-00000000000b';
do $$
declare n int; t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang', 'opname', 'pilihan', 'aksi_terkirim'] loop
    execute format('select count(*) from %I', t) into n;
    assert n = 0, 'akun B melihat data A di ' || t;
  end loop;
  select count(*) from storage.objects into n; assert n = 0, 'B melihat foto A';
  delete from storage.objects; get diagnostics n = row_count; assert n = 0, 'B menghapus foto A';
  begin
    insert into storage.objects (bucket_id, name) values ('foto', '00000000-0000-0000-0000-00000000000a/b.jpg');
    assert false, 'B menulis ke folder foto A';
  exception when insufficient_privilege then null; end;
  update produk set nama = 'dicuri'; get diagnostics n = row_count; assert n = 0, 'B mengubah data A';
  delete from produk; get diagnostics n = row_count; assert n = 0, 'B menghapus data A';
  begin
    insert into produk (id, nama) values ('10000000-0000-0000-0000-000000000001', 'timpa')
      on conflict (id) do update set nama = excluded.nama;
    assert false, 'B menimpa data A lewat upsert';
  exception when insufficient_privilege then null; end;
  begin
    insert into produk (id, user_id, nama) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'titipan');
    assert false, 'B menulis atas nama A';
  exception when insufficient_privilege then null; end;
end $$;

-- Berbagi rumah: A mengundang B, C tetap orang luar.
create function pg_temp.jadi(h text) returns void language sql as
  $$ select set_config('uji.uid', '00000000-0000-0000-0000-00000000000' || h, false) $$;
create function pg_temp.gagal(perintah text, pesan text) returns void language plpgsql as $$
begin
  begin
    execute perintah;
  exception when others then
    assert sqlerrm like '%' || pesan || '%', format('%s: dapat %s', perintah, sqlerrm);
    return;
  end;
  raise exception 'seharusnya gagal: %', perintah;
end $$;
do $$
declare n int; a uuid := '00000000-0000-0000-0000-00000000000a'; b uuid := '00000000-0000-0000-0000-00000000000b'; c uuid := '00000000-0000-0000-0000-00000000000c';
begin
  perform pg_temp.jadi('b');
  insert into public.produk (id, nama) values ('10000000-0000-0000-0000-00000000000b', 'Milik B');
  perform pg_temp.gagal('select * from public.anggota_rumah', 'permission denied');
  perform pg_temp.gagal('select * from public.undangan_rumah', 'permission denied');
  perform pg_temp.gagal(format('insert into public.anggota_rumah values (%L, %L)', b, a), 'permission denied');
  perform pg_temp.gagal(format('select public.terima_undangan(%L)', a), 'UNDANGAN_TIDAK_ADA');
  perform pg_temp.gagal('select public.email_saya()', 'permission denied');

  perform pg_temp.jadi('a');
  perform pg_temp.gagal($q$select public.undang_anggota('bukan email')$q$, 'EMAIL_SALAH');
  perform pg_temp.gagal($q$select public.undang_anggota('A@rumah.id')$q$, 'SUDAH_ANGGOTA');
  perform public.undang_anggota(' B@Rumah.id '); perform public.undang_anggota('b@rumah.id');
  assert (select string_agg(email, ',') from public.daftar_undangan()) = 'b@rumah.id', 'undangan dicatat sekali';

  -- Hanya pemilik email yang diundang yang bisa melihat dan menerimanya.
  perform pg_temp.jadi('c');
  assert not exists (select 1 from public.undangan_masuk()) and not exists (select 1 from public.daftar_undangan()), 'C melihat undangan B';
  perform pg_temp.gagal(format('select public.terima_undangan(%L)', a), 'UNDANGAN_TIDAK_ADA');
  perform public.tolak_undangan(a); perform public.batal_undangan('b@rumah.id');

  perform pg_temp.jadi('b');
  assert (select email from public.undangan_masuk()) = 'a@rumah.id', 'B melihat undangan';
  perform public.terima_undangan(a);
  assert not exists (select 1 from public.undangan_masuk()), 'undangan habis dipakai';
  assert public.pemilik_data() = a, 'B masuk rumah A';
  select count(*) from public.produk where nama = 'Gula A' into n; assert n = 1, 'B melihat data rumah A';
  select count(*) from public.produk where nama = 'Milik B' into n; assert n = 0, 'data lama B disimpan terpisah';
  select count(*) from storage.objects into n; assert n = 1, 'B melihat foto rumah A';
  insert into public.produk (id, nama) values ('10000000-0000-0000-0000-00000000000c', 'Dari B');
  update public.produk set stok = 5 where nama = 'Gula A'; get diagnostics n = row_count; assert n = 1, 'B mengubah stok bersama';
  select count(*) from public.daftar_anggota() into n; assert n = 2, 'daftar anggota';
  assert (select email from public.daftar_anggota() where pemilik) = 'a@rumah.id', 'pemilik di daftar';
  perform pg_temp.gagal($q$select public.undang_anggota('c@rumah.id')$q$, 'BUKAN_PEMILIK');
  perform public.keluarkan_anggota(a);

  perform pg_temp.jadi('c');
  select count(*) from public.produk into n; assert n = 0, 'C tetap orang luar';
  select count(*) from public.daftar_anggota() into n; assert n = 1, 'C hanya melihat dirinya';
  perform public.keluarkan_anggota(b);
  perform public.undang_anggota('a@rumah.id'); perform public.undang_anggota('b@rumah.id');

  perform pg_temp.jadi('a');
  assert (public.rumah_saya() ->> 'anggota')::int = 1, 'C tidak bisa mengeluarkan B';
  assert (select count(*) from public.produk where nama = 'Dari B') = 1, 'A melihat tambahan B';
  perform pg_temp.gagal(format('select public.terima_undangan(%L)', c), 'PUNYA_ANGGOTA');
  perform public.tolak_undangan(c);
  assert not exists (select 1 from public.undangan_masuk()), 'undangan ditolak';

  perform pg_temp.jadi('b');
  perform pg_temp.gagal(format('select public.terima_undangan(%L)', c), 'SUDAH_BERGABUNG');
  perform pg_temp.jadi('a');
  perform public.keluarkan_anggota(b);

  perform pg_temp.jadi('b');
  assert (select string_agg(nama, ',') from public.produk) = 'Milik B', 'B kembali ke datanya sendiri';
  assert (select count(*) from storage.objects) = 0, 'B tidak lagi melihat foto A';
  perform pg_temp.gagal(format('select public.terima_undangan(%L)', a), 'UNDANGAN_TIDAK_ADA');
end $$;
reset role;
-- Email yang belum dikonfirmasi tidak bisa memakai undangan.
update auth.users set email_confirmed_at = null where email = 'b@rumah.id';
set role authenticated;
do $$
begin
  perform pg_temp.jadi('b');
  assert not exists (select 1 from public.undangan_masuk()), 'email belum dikonfirmasi melihat undangan';
  perform pg_temp.gagal($q$select public.terima_undangan('00000000-0000-0000-0000-00000000000c')$q$, 'UNDANGAN_TIDAK_ADA');
  perform pg_temp.jadi('c');
  perform public.batal_undangan('b@rumah.id');
  assert not exists (select 1 from public.daftar_undangan()), 'undangan dibatalkan';
end $$;
reset role;
update auth.users set email_confirmed_at = now();

-- Penggabungan isian. Skenario lengkapnya diuji di src/data/gudang.test.ts dengan aturan yang sama.
set role authenticated;
do $$
declare
  a uuid := '00000000-0000-0000-0000-00000000000a'; p uuid := gen_random_uuid(); b uuid := gen_random_uuid(); q uuid := gen_random_uuid();
  g1 uuid := gen_random_uuid(); g2 uuid := gen_random_uuid(); r jsonb; lama jsonb; s numeric;
begin
  perform pg_temp.jadi('a');
  lama := jsonb_build_object('id', b, 'nama', 'Teh', 'produk_id', p, 'jumlah', 1, 'dibeli_pada', null);
  r := public.kirim_perubahan(a, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ubah', jsonb_build_array(
    jsonb_build_object('jenis', 'sisip', 'tabel', 'produk', 'id', p, 'baris', jsonb_build_object('id', p, 'nama', 'Teh', 'stok', 5, 'foto', jsonb_build_array('f1'), 'user_id', '00000000-0000-0000-0000-00000000000c', 'asing', 1)),
    jsonb_build_object('jenis', 'sisip', 'tabel', 'belanja', 'id', b, 'baris', lama)))));
  assert (select user_id = a and foto = array['f1'] and stok = 5 from public.produk where id = p), 'sisip';

  -- Dua orang membeli belanjaan yang sama; kiriman pertama terulang.
  r := jsonb_build_array(jsonb_build_object('id', g1, 'ubah', jsonb_build_array(jsonb_build_object('jenis', 'ubah', 'tabel', 'belanja', 'id', b,
    'lama', lama, 'baru', lama || '{"jumlah": 10, "dibeli_pada": "2027-01-01"}', 'kolom', '{"jumlah": 10, "dibeli_pada": "2027-01-01"}'::jsonb))));
  assert public.kirim_perubahan(a, r || r) = '[]', 'pembelian pertama';
  assert (select stok from public.produk where id = p) = 15, 'kiriman ulang tidak dihitung';
  r := jsonb_set(r, '{0,id}', to_jsonb(g2));
  assert public.kirim_perubahan(a, r) = jsonb_build_array(g2), 'pembelian kedua dilaporkan';
  assert (select stok from public.produk where id = p) = 25 and (select count(*) from public.belanja where nama = 'Teh') = 2, 'keduanya dicatat';

  -- Stok bergerak, lalu dua hitungan fisik dari keadaan yang sama.
  r := jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ubah', jsonb_build_array(
    jsonb_build_object('jenis', 'ubah', 'tabel', 'produk', 'id', p, 'gerak', -1, 'kolom', '{"koreksi": -4}'::jsonb))));
  perform public.kirim_perubahan(a, r);
  perform public.kirim_perubahan(a, jsonb_set(jsonb_set(r, '{0,id}', to_jsonb(gen_random_uuid())), '{0,ubah,0,gerak}', '0'));
  assert (select stok from public.produk where id = p) = 20, 'koreksi tidak berlipat';

  -- Barang baru yang sama dibuat dua orang: disatukan, termasuk isian susulannya.
  r := jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'ubah', jsonb_build_array(
      jsonb_build_object('jenis', 'sisip', 'tabel', 'produk', 'id', q, 'baris', jsonb_build_object('id', q, 'nama', ' teh')),
      jsonb_build_object('jenis', 'ubah', 'tabel', 'belanja', 'id', b, 'lama', lama || '{"dibeli_pada": "2027-01-01"}', 'baru', lama || jsonb_build_object('dibeli_pada', '2027-01-01', 'produk_id', q), 'kolom', jsonb_build_object('produk_id', q)))),
    jsonb_build_object('id', gen_random_uuid(), 'ubah', jsonb_build_array(
      jsonb_build_object('jenis', 'ubah', 'tabel', 'produk', 'id', q, 'gerak', -2, 'kolom', '{}'::jsonb))));
  perform public.kirim_perubahan(a, r);
  assert not exists (select 1 from public.produk where id = q), 'stok kembar tidak dibuat';
  perform public.kirim_perubahan(a, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ubah', jsonb_build_array(
    jsonb_build_object('jenis', 'sisip', 'tabel', 'belanja', 'id', gen_random_uuid(), 'baris', jsonb_build_object('id', gen_random_uuid(), 'nama', 'Teh susulan', 'produk_id', q))))));
  assert (select produk_id from public.belanja where nama = 'Teh susulan') = p, 'belanja susulan menunjuk stok yang ada';
  assert (select stok from public.produk where id = p) = 18, format('isian susulan masuk ke stok yang ada, dapat %s', (select stok from public.produk where id = p));

  perform pg_temp.gagal(format('select public.kirim_perubahan(%L, %L)', '00000000-0000-0000-0000-00000000000c', '[]'), 'PINDAH_RUMAH');
  perform pg_temp.gagal(format('select public.kirim_perubahan(%L, %L)', a,
    format('[{"id": "%s", "ubah": [{"jenis": "hapus", "tabel": "anggota_rumah", "id": "%s"}]}]', gen_random_uuid(), a)), 'TABEL_ASING');
end $$;
reset role;

set role anon;
do $$
declare t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang', 'opname', 'pilihan', 'aksi_terkirim'] loop
    begin
      execute format('select 1 from %I', t);
      assert false, 'anon bisa membaca ' || t;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
do $$
declare f text;
begin
  foreach f in array array['pemilik_data()', 'rumah_saya()', 'daftar_anggota()', 'undang_anggota(''x@y.z'')', 'daftar_undangan()', 'undangan_masuk()', 'terima_undangan(null)'] loop
    begin
      execute 'select public.' || f;
      assert false, 'anon bisa memanggil ' || f;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
do $$
begin
  assert (select count(*) from storage.objects) = 0, 'anon melihat foto';
end $$;
reset role;
do $$
begin
  assert (select not public from storage.buckets where id = 'foto'), 'bucket foto tidak privat';
end $$;
select 'Semua aturan lolos' as hasil;
