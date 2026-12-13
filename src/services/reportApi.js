import {db} from '../db.js';
import {listRows} from './api.js';
async function pages(make){const out=[];for(let start=0;;start+=200){const {data,error}=await make().range(start,start+199);if(error)throw error;out.push(...data);if(data.length<200)return out;}}
export async function loadReports(from,to){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)throw Error('Khoảng ngày không hợp lệ.');
 const [teachers,students,progress,schedules,records,vehicles]=await Promise.all([
 listRows('teachers','code'),listRows('students','code'),listRows('student_progress','student_id'),
 pages(()=>db.from('schedules').select('id,day,shift_id,shift_starts,shift_ends,teacher_id,student_id,vehicle_id,cancelled').gte('day',from).lte('day',to).order('day').order('id')),
 pages(()=>db.from('dat_records').select('id,schedule_id,status,km,teacher_minutes,schedules!inner(day)').eq('status','approved').gte('schedules.day',from).lte('schedules.day',to).order('id')),
 listRows('vehicles','plate')]);
 return {teachers,students,progress,schedules,records,vehicles};
}
