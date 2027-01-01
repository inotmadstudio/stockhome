/**
 * Alamat dan publishable key project Supabase (Project Settings > API Keys).
 * Keduanya memang boleh terlihat publik; data dijaga oleh aturan di supabase/skema.sql.
 * JANGAN pernah menaruh secret key atau service_role key di sini.
 *
 * Bila dikosongkan, aplikasi berjalan tanpa login dan data hanya ada di perangkat.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://hikskaokhejieytvhbtr.supabase.co'
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_IqT5QEG92pfklEr_DqQYww_hleAMo6t'
