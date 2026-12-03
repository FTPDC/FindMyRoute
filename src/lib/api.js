import { supabase } from './supabase.js';

const must = ({ data, error }) => { if (error) throw error; return data; };

export async function loadAll() {
  const [routes, schedules, cities, warehouses, subcategories, citiesDirectory] = await Promise.all([
    supabase.from('routes').select('id,route_number,origin,route_description,is_active').order('route_number'),
    supabase.from('route_schedules').select('id,route_id,warehouse,subcategory,closing_day,closing_time,loading_day,delivery_day').order('id'),
    supabase.from('route_cities').select('id,route_id,city_name').order('city_name'),
    
    // Нові довідники
    supabase.from('warehouses').select('id,name,is_active').order('name'),
    supabase.from('subcategories').select('id,name,is_active').order('name'),
    supabase.from('cities_directory').select('id,name,lat,lng').order('name')
  ]);

  return { 
    routes: must(routes), 
    schedules: must(schedules), 
    cities: must(cities),
    warehouses: must(warehouses),
    subcategories: must(subcategories),
    citiesDirectory: must(citiesDirectory)
  };
}

export const getUser = async () => (await supabase.auth.getSession()).data.session?.user ?? null;
export const onAuth = (cb) => supabase.auth.onAuthStateChange((_e, s) => cb(s?.user ?? null));
export const signIn = async (email, password) => must(await supabase.auth.signInWithPassword({ email, password }));
export const signOut = () => supabase.auth.signOut();
export const checkAdmin = async () => must(await supabase.rpc('is_admin')) === true;

export const insertRow = async (t, row) => must(await supabase.from(t).insert(row).select().single());
export const insertMany = async (t, rows) => must(await supabase.from(t).insert(rows));
export const updateRow = async (t, id, patch) => must(await supabase.from(t).update(patch).eq('id', id));
export const deleteRow = async (t, id) => must(await supabase.from(t).delete().eq('id', id));
