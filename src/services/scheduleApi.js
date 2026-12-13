import { db } from '../db.js';
import { listRows } from './api.js';
import { weekDays } from '../scheduler.js';
async function readRange(table,start,end) {
  const rows=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await db.from(table).select('*').gte('day',start).lte('day',end).order('id').range(offset,offset+199);
    if(error) throw error;
    rows.push(...data); if(data.length<200)return rows;
  }
}
export async function loadSchedule(day) {
  const dates=weekDays(day);
  const [teachers,vehicles,students,shifts,progress,schedules,unavailable]=await Promise.all([
    listRows('teachers','code'),listRows('vehicles','plate'),listRows('students','code'),listRows('shifts'),listRows('student_progress','student_id'),readRange('schedules',dates[0],dates[6]),readRange('unavailable',dates[0],dates[6])
  ]);
  return {teachers,vehicles,students,shifts,progress,schedules,unavailable};
}
export async function insertSchedules(rows){
  if(!rows.length)return;
  const {error}=await db.from('schedules').insert(rows);
  if(error)throw error;
}
export async function cancelSchedule(id){
  const {error}=await db.from('schedules').update({cancelled:true}).eq('id',id).eq('cancelled',false).select('id').single();
  if(error)throw error;
}
export async function moveSchedule(id,row){
  const {error}=await db.rpc('replace_schedule',{old_id:id,new_day:row.day,new_shift_id:row.shift_id,new_teacher_id:row.teacher_id,new_vehicle_id:row.vehicle_id,new_student_id:row.student_id});
  if(error)throw error;
}
export async function addUnavailable(row){const {error}=await db.from('unavailable').insert(row);if(error)throw error;}
export async function removeUnavailable(id){const {error}=await db.from('unavailable').delete().eq('id',id).select('id').single();if(error)throw error;}
