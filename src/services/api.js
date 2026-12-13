import { db } from '../db.js';

export async function listRows(table, order = 'id') {
  const rows = [];
  // Keep page size below Supabase's default response limit.
  for (let start = 0; ; start += 200) {
    const { data, error } = await db.from(table).select('*')
      .order(order).range(start, start + 199);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 200) return rows;
  }
}

export async function saveRow(table, values, id) {
  const query = id
    ? db.from(table).update(values).eq('id', id)
    : db.from(table).insert(values);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function countRows(table, activeOnly = false) {
  let query = db.from(table).select('id', { count: 'exact', head: true });
  if (activeOnly) query = query.eq('active', true);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export const todayVN = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());

export const transmissionLabel = v => ({ manual: 'Số sàn', automatic: 'Số tự động' }[v] ?? v);
export const fmt = value => Number(value ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
export const hours = minutes => `${fmt(Number(minutes ?? 0) / 60)} giờ`;
