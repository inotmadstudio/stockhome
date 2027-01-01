-- Uji skema.sql di PostgreSQL biasa dengan tiruan kecil dari lingkungan Supabase.
-- Jalankan dari akar repo pada database KOSONG: psql -v ON_ERROR_STOP=1 -f supabase/uji-aturan.sql
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('uji.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
-- Meniru hak bawaan Supabase, supaya pencabutan hak anon ikut teruji.
alter default privileges in schema public grant all on tables to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
\i supabase/skema.sql
\i supabase/skema.sql

set role authenticated;
set uji.uid = '00000000-0000-0000-0000-00000000000a';
insert into produk (id, nama) values ('10000000-0000-0000-0000-000000000001', 'Gula A');
insert into belanja (id, nama) values (gen_random_uuid(), 'x');
insert into kendaraan (id, nama) values (gen_random_uuid(), 'x');
insert into catatan_kendaraan (id, kendaraan_id, tipe, tanggal) values (gen_random_uuid(), gen_random_uuid(), 'bbm', '2027-01-01');
insert into barang (id, nama) values (gen_random_uuid(), 'x');

set uji.uid = '00000000-0000-0000-0000-00000000000b';
do $$
declare n int; t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang'] loop
    execute format('select count(*) from %I', t) into n;
    assert n = 0, 'akun B melihat data A di ' || t;
  end loop;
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

reset role; set role anon;
do $$
declare t text;
begin
  foreach t in array array['produk', 'belanja', 'kendaraan', 'catatan_kendaraan', 'barang'] loop
    begin
      execute format('select 1 from %I', t);
      assert false, 'anon bisa membaca ' || t;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
select 'Semua aturan lolos' as hasil;
