import {weekDays,validateSlot,compatible} from './scheduler.js';
const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
export function proposeWeek(state,week,availability,{maxStudent=3,today=week}={}){
 const days=weekDays(week), existing=state.schedules.filter(x=>!x.cancelled), result=[];
 const tMap=new Map(availability.filter(x=>x.teacher_id).map(x=>[x.teacher_id,new Set(x.slots)]));
 const sMap=new Map(availability.filter(x=>x.student_id).map(x=>[x.student_id,new Set(x.slots)]));
 const progress=new Map(state.progress.map(p=>[p.student_id,p]));
 const duration=r=>{const sh=state.shifts.find(s=>Number(s.id)===Number(r.shift_id));return minutes(r.shift_ends||sh.ends)-minutes(r.shift_starts||sh.starts)};
 const all=()=>[...existing,...result];
 const count=(id)=>all().filter(r=>r.student_id===id).length;
 const load=id=>all().filter(r=>r.teacher_id===id).reduce((n,r)=>n+duration(r),0);
 const slots=days.flatMap((day,i)=>state.shifts.map(sh=>({day,shift_id:sh.id,index:i*3+Number(sh.id)-1}))).filter(x=>x.day>=today);
 const candidates=state.students.filter(s=>s.active&&progress.has(s.id)&&(Number(progress.get(s.id).remaining_km)>0||Number(progress.get(s.id).remaining_minutes)>0));
 const eligible=(x)=>candidates.filter(s=>sMap.get(s.id)?.has(x.index)&&(!s.enrolled_on||s.enrolled_on<=x.day));
 // Scarce time windows first; constrained students first within each priority tier.
 slots.sort((a,b)=>eligible(a).length-eligible(b).length||a.index-b.index);
 for(const x of slots){
  const cars=state.vehicles.filter(v=>v.active).sort((a,b)=>Number(b.transmission==='manual')-Number(a.transmission==='manual'));
  for(const v of cars){
   const learners=eligible(x).filter(s=>compatible(s.transmission,v.transmission)&&count(s.id)<maxStudent&&!all().some(r=>r.day===x.day&&r.student_id===s.id));
   learners.sort((a,b)=>Number(b.transmission===v.transmission)-Number(a.transmission===v.transmission)||Number(b.priority||0)-Number(a.priority||0)||count(a.id)-count(b.id)||(sMap.get(a.id)?.size||0)-(sMap.get(b.id)?.size||0)||Number(progress.get(b.id).remaining_minutes)-Number(progress.get(a.id).remaining_minutes));
   const teachers=state.teachers.filter(t=>t.active&&tMap.get(t.id)?.has(x.index)).sort((a,b)=>load(a.id)-load(b.id));
   outer:for(const s of learners)for(const t of teachers){
    const row={day:x.day,shift_id:x.shift_id,vehicle_id:v.id,teacher_id:t.id,student_id:s.id};
    if(!validateSlot(row,{...state,schedules:all()})){result.push(row);break outer;}
   }
  }
 }
 return result.sort((a,b)=>a.day.localeCompare(b.day)||a.shift_id-b.shift_id);
}
