// Pure functions; the database remains authoritative.
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekDays(day) {
  const start = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay()+6)%7));
  return Array.from({length:7}, (_,i)=>addDays(start,i));
}
export const compatible = (student, vehicle) => (student==='manual' && ['manual','automatic'].includes(vehicle)) || (student==='automatic' && vehicle==='automatic');
const overlap = (a,b,c,d) => a && b && c && d && a.slice(0,5)<d.slice(0,5) && c.slice(0,5)<b.slice(0,5);
const same = (a,b) => String(a) === String(b);
const live = rows => rows.filter(x=>!x.cancelled);
export function validateSlot(slot, {teachers, vehicles, students, shifts, schedules, unavailable}, ignoreId) {
  const t = teachers.find(x=>x.id===slot.teacher_id);
  const v = vehicles.find(x=>x.id===slot.vehicle_id);
  const s = students.find(x=>x.id===slot.student_id);
  if (!shifts.some(x=>same(x.id,slot.shift_id))) return 'Ca không hợp lệ.';
  if (!t?.active || !v?.active || !s?.active) return 'Giáo viên, xe hoặc học viên không hoạt động.';
  if (s.enrolled_on && s.enrolled_on>slot.day) return 'Học viên chưa nhập học.';
  if (!compatible(s.transmission,v.transmission)) return 'Hộp số xe không phù hợp.';
  const day = live(schedules).filter(x=>x.day===slot.day && (!ignoreId || x.id!==ignoreId));
  const sh=shifts.find(x=>same(x.id,slot.shift_id));
  const rows = day.filter(x=>same(x.shift_id,slot.shift_id)||overlap(sh.starts,sh.ends,x.shift_starts,x.shift_ends));
  if (rows.some(x=>x.vehicle_id===v.id)) return 'Xe đã có lịch trong ca.';
  if (rows.some(x=>x.teacher_id===t.id)) return 'Giáo viên đã có lịch trong ca.';
  if (rows.some(x=>x.student_id===s.id)) return 'Học viên đã có lịch trong ca.';
  if (unavailable.some(x=>x.day===slot.day&&same(x.shift_id,slot.shift_id)&&x.teacher_id===t.id)) return 'Giáo viên nghỉ ca này.';
  if (day.filter(x=>x.teacher_id===t.id).length>=Number(t.max_shifts)) return 'Giáo viên vượt số ca/ngày.';
  return '';
}
export function propose({date, shifts, teachers, vehicles, students, schedules, unavailable, progress=[], studentIds=null}) {
  const existing=live(schedules), result=[];
  const week=weekDays(date), count=(rows,id)=>rows.filter(x=>x.teacher_id===id).length;
  const byId=new Map(progress.map(x=>[x.student_id,x]));
  const used=new Set(existing.filter(x=>x.day===date).map(x=>x.student_id));
  const deficit=s=>{
    const p=byId.get(s.id);
    if (!p || Number(s.target_km)<=0 || Number(s.target_minutes)<=0) return null;
    return Math.max(0,Number(p.remaining_km))/Number(s.target_km)+Math.max(0,Number(p.remaining_minutes))/Number(s.target_minutes);
  };
  const candidates=students.filter(s=>s.active&&(!s.enrolled_on||s.enrolled_on<=date)&&(!studentIds||studentIds.includes(s.id))&&deficit(s)>0)
    .sort((a,b)=>Number(b.priority)-Number(a.priority)||deficit(b)-deficit(a)||String(a.enrolled_on).localeCompare(String(b.enrolled_on))||a.id.localeCompare(b.id));
  for(const shift of [...shifts].sort((a,b)=>a.id-b.id)) {
    for(const v of vehicles.filter(x=>x.active).sort((a,b)=>Number(b.transmission==='manual')-Number(a.transmission==='manual')||a.plate.localeCompare(b.plate))) {
      const eligible=candidates.filter(x=>!used.has(x.id)&&compatible(x.transmission,v.transmission)).sort((a,b)=>Number(b.transmission===v.transmission)-Number(a.transmission===v.transmission));
      if(!eligible.length) continue;
      const all=[...existing,...result];
      const weekly=all.filter(x=>x.day>=week[0]&&x.day<=week[6]);
      const ranked=teachers.filter(x=>x.active).sort((a,b)=>count(weekly,a.id)-count(weekly,b.id)||count(all.filter(x=>x.day===date),a.id)-count(all.filter(x=>x.day===date),b.id)||a.id.localeCompare(b.id));
      outer: for(const s of eligible) {
      for(const t of ranked) {
        const slot={day:date,shift_id:shift.id,vehicle_id:v.id,teacher_id:t.id,student_id:s.id};
        if(validateSlot(slot,{teachers,vehicles,students,shifts,schedules:all,unavailable})) continue;
        result.push(slot); used.add(s.id); break outer;
      }
      }
    }
  }
  return result;
}
