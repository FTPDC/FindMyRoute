import { supabase } from './supabase.js';
import { state } from '../state.js';
const must = ({ data, error }) => { if (error) throw error; return data; };

export async function loadAll() {
  const [routes, schedules, cities, warehouses, subcategories, citiesDirectory] = await Promise.all([
    supabase.from('routes').select('id,route_number,origin,route_description,is_active').order('route_number'),
    supabase.from('route_schedules').select('id,route_id,warehouse,subcategory,closing_day,closing_time,loading_day,delivery_day').order('id'),
    supabase.from('route_cities').select('id,route_id,city_name').order('city_name'),

    supabase.from('warehouses').select('id,name,display_name,is_active').order('name'),
    supabase.from('subcategories').select('id,name,is_active,cutoff_time').order('name'),
    supabase.from('cities_directory').select('id,name,lat,lng').order('name')
  ]);

  const tNp = supabase.from('timings_np');
  const tPickup = supabase.from('timings_pickup');
  const tStore = supabase.from('timings_store');
  const tDrop = supabase.from('timings_dropshipping');

  // Якщо є користувач — читаємо базові таблиці (повні дані)
  // Якщо анонім — читаємо публічні views (без адрес/контактів)
  const authed = !!state.user;

  const [timings_np, timings_pickup, timings_store, timings_dropshipping] = await Promise.all([
    (authed ? supabase.from('timings_np').select('*').order('warehouse')
            : supabase.from('public_timings_np').select('*').order('warehouse')),
    (authed ? supabase.from('timings_pickup').select('*').order('warehouse')
            : supabase.from('public_timings_pickup').select('*').order('warehouse')),
    (authed ? supabase.from('timings_store').select('*').order('route_name')
            : supabase.from('public_timings_store').select('*').order('route_name')),
    (authed ? supabase.from('timings_dropshipping').select('*').order('city_warehouse')
            : supabase.from('public_timings_dropshipping').select('*').order('city_warehouse'))
  ]);

  return {
    routes: must(routes),
    schedules: must(schedules),
    cities: must(cities),
    warehouses: must(warehouses),
    subcategories: must(subcategories),
    citiesDirectory: must(citiesDirectory),

    timings_np: must(timingsNp),
    timings_pickup: must(timingsPickup),
    timings_store: must(timingsStore),
    timings_dropshipping: must(timingsDropshipping)
  };
}
export const checkStorekeeper = async () => must(await supabase.rpc('is_storekeeper')) === true;

export const getMyProfile = async () => {
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) throw error;
  return data || null;
};

export const saveParcelScan = async (warehouseBarcode, postalCode, warehouseId = null) => {
  const { data, error } = await supabase.rpc('save_parcel_scan', {
    p_warehouse_barcode: warehouseBarcode,
    p_postal_code: postalCode,
    p_warehouse_id: warehouseId
  });
  if (error) throw error;
  return data;
};

export const searchParcelScans = async ({
  query = '',
  warehouseId = null,
  user = '',
  from = null,
  to = null,
  limit = 100,
  offset = 0,
  sortKey = 'created_at',
  sortDir = 'desc'
} = {}) => {
  const { data, error } = await supabase.rpc('search_parcel_scans', {
    p_query: query,
    p_warehouse_id: warehouseId,
    p_user: user,
    p_from: from,
    p_to: to,
    p_limit: limit,
    p_offset: offset,
    p_sort_key: sortKey,
    p_sort_dir: sortDir
  });
  if (error) throw error;
  return data || { total: 0, rows: [] };
};

export const getUser = async () => (await supabase.auth.getSession()).data.session?.user ?? null;
export const onAuth = (cb) => supabase.auth.onAuthStateChange((_e, s) => cb(s?.user ?? null));
export const signIn = async (email, password) => must(await supabase.auth.signInWithPassword({ email, password }));
export const signOut = () => supabase.auth.signOut();
export const checkAdmin = async () => must(await supabase.rpc('is_admin')) === true;
export const loadWarehouses = async () => {
  const { data, error } = await supabase
    .from('warehouses')
    .select('id,name,display_name,is_active')
    .order('name');
  if (error) throw error;
  return data || [];
};
export const insertRow = async (t, row) => must(await supabase.from(t).insert(row).select().single());
export const insertMany = async (t, rows) => must(await supabase.from(t).insert(rows));
export const updateRow = async (t, id, patch) => must(await supabase.from(t).update(patch).eq('id', id));
export const deleteRow = async (t, id) => must(await supabase.from(t).delete().eq('id', id));
