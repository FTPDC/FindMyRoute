import { supabase } from './supabase.js';

const must = ({ data, error }) => { if (error) throw error; return data; };

export async function loadAll() {
  const [routes, schedules, cities] = await Promise.all([
    supabase.from('routes').select('id,route_number,origin,route_description,is_active').order('route_number'),
    supabase.from('route_schedules').select('id,route_id,warehouse,subcategory,closing_day,closing_time,loading_day,delivery_day').order('id'),
    supabase.from('route_cities').select('id,route_id,city_name').order('city_name'),
  ]);
  return { routes: must(routes), schedules: must(schedules), cities: must(cities) };
}

export const getUser = async () => (await supabase.auth.getSession()).data.session?.user ?? null;
export const onAuth = (cb) => supabase.auth.onAuthStateChange((_e, s) => cb(s?.user ?? null));
export const signIn = async (email, password) => must(await supabase.auth.signInWithPassword({ email, password }));
export const signOut = () => supabase.auth.signOut();
export const checkAdmin = async () => must(await supabase.rpc('is_admin')) === true;

// Усі записи захищені RLS (is_admin()); аудит пишуть тригери в БД.
export const insertRow = async (t, row) => must(await supabase.from(t).insert(row).select().single());
export const insertMany = async (t, rows) => must(await supabase.from(t).insert(rows));
export const updateRow = async (t, id, patch) => must(await supabase.from(t).update(patch).eq('id', id));
export const deleteRow = async (t, id) => must(await supabase.from(t).delete().eq('id', id));
export const loadAudit = async () => must(await supabase.from('audit_logs')
  .select('created_at,user_email,action,entity_type,details').order('created_at', { ascending: false }).limit(15));
