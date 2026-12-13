import React, { useEffect, useState } from 'react';
import { db } from '../db.js';
import { countRows, listRows, todayVN } from '../services/api.js';
export default function Dashboard() {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const day = todayVN();
        const [students, teachers, vehicles, shifts, cars, schedule] = await Promise.all([
          countRows('students', true), countRows('teachers', true), countRows('vehicles', true), listRows('shifts'), listRows('vehicles'),
          db.from('schedules').select('id,shift_id,vehicle_id,shift_starts,shift_ends,teachers(name),students(name)').eq('day', day).eq('cancelled', false)
        ]);
        if (schedule.error) throw schedule.error;
        if (!ignore) setState({ students, teachers, vehicles, shifts, cars, schedules: schedule.data, day });
      } catch (e) { if (!ignore) setState({ error: e.message }); }
    }
    load(); return () => { ignore = true; };
  }, []);
  if (state.loading) return <section className="panel">Đang tải dữ liệu...</section>;
  if (state.error) return <section className="panel dt-error" role="alert">{state.error}</section>;
  const stats = [['Học viên đang học',state.students],['Giáo viên hoạt động',state.teachers],['Xe hoạt động',state.vehicles],['Ca mỗi ngày',state.shifts.length]];
  const cars = state.cars.filter(v => v.active || state.schedules.some(s => s.vehicle_id === v.id));
  return <><div className="stats">{stats.map(([label,value]) => <div className="stat-card" key={label}><p>{label}</p><h2>{value}</h2></div>)}</div>
    <section className="panel"><h2>Lịch đào tạo hôm nay</h2><p>{state.day} · {state.schedules.length} lượt đã xếp · Công suất lý thuyết: {state.vehicles * state.shifts.length} lượt xe hoạt động</p>
      {!cars.length ? <p>Chưa có xe hoạt động. Hãy cập nhật hồ sơ xe.</p> : <div className="table-wrapper"><table><thead><tr><th>Ca</th>{cars.map(c => <th key={c.id}>{c.plate}</th>)}</tr></thead><tbody>{state.shifts.map(s => <tr key={s.id}><td>{s.name}<br/><small>{s.starts.slice(0,5)}–{s.ends.slice(0,5)}</small></td>{cars.map(c => { const x = state.schedules.find(a => a.shift_id === s.id && a.vehicle_id === c.id); return <td key={c.id}>{x ? <><strong>{x.teachers?.name}</strong><br/>{x.students?.name}<br/><small>{x.shift_starts?.slice(0,5)}–{x.shift_ends?.slice(0,5)}</small>{!c.active && <small> · Xe ngừng</small>}</> : <span className="available">{c.active ? 'Chưa xếp' : 'Ngừng'}</span>}</td>; })}</tr>)}</tbody></table></div>}
    </section></>;
}
