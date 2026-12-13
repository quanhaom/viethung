import {workTime,durationMinutes,timestamp} from '../datOcr.js';
import {db} from '../db.js';
import {listRows} from './api.js';
const BUCKET='dat-evidence';
async function paginate(makeQuery){
  const rows=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await makeQuery().range(offset,offset+199);
    if(error)throw error;
    rows.push(...data); if(data.length<200)return rows;
  }
}
export async function loadDAT(day){
  const [schedules,records]=await Promise.all([
    paginate(()=>db.from('schedules').select('*,teachers(code,name),students(code,name,license_class,transmission),vehicles(plate,dat_device)').eq('day',day).eq('cancelled',false).order('id')),
    paginate(()=>db.from('dat_records').select('*,schedules!inner(day)').eq('schedules.day',day).order('submitted_at',{ascending:false}).order('id'))
  ]);
  return {schedules,records};
}
export function shiftMinutes(s){
  const mins=v=>{const [h,m]=v.split(':').map(Number);return h*60+m;};
  return mins(s.shift_ends)-mins(s.shift_starts);
}
export function isCross(s){return s.students?.transmission==='manual'&&s.vehicle_transmission==='automatic';}
export async function submitDAT(schedule,form,file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>8*1024*1024)throw new Error('Chọn ảnh JPG, PNG hoặc WEBP tối đa 8 MB.');
 const work=workTime(schedule,form.start,form.end), minutes=durationMinutes(form.sessionTime), total=durationMinutes(form.totalTime);
 const km=Number(form.sessionKm), cumulative_km=Number(form.totalKm);
 if(!work||work.minutes<=0||minutes===null||total===null||minutes>work.minutes||total<minutes||[form.sessionKm,form.totalKm].some(x=>String(x).trim()==='')||!Number.isFinite(km)||!Number.isFinite(cumulative_km)||km<0||cumulative_km<km)throw new Error('Kiểm tra số liệu phiên, tích lũy và giờ công trong ca.');
 const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)throw authError||new Error('Phiên đăng nhập hết hạn.');
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
 const path=`${user.id}/${crypto.randomUUID()}.${ext}`;
 const {error:uploadError}=await db.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;
 const start=new Date(timestamp(schedule.day,work.startSeconds)).toISOString(),end=new Date(timestamp(schedule.day,work.endSeconds)).toISOString();
 const {error}=await db.from('dat_records').insert({schedule_id:schedule.id,student_id:schedule.student_id,km,minutes,teacher_minutes:work.minutes,image_path:path,notes:form.notes.trim(),cumulative_km,cumulative_minutes:total,work_started_at:start,work_ended_at:end});
 if(error)throw new Error(`${error.message} (Ảnh có thể đã tải nhưng chưa gắn bản ghi.)`);
}
export async function viewEvidence(path){
  const {data,error}=await db.storage.from(BUCKET).createSignedUrl(path,120);
  if(error)throw error;
  return data.signedUrl;
}
export async function reviewDAT(id,status,counts,review_note){
  if(!['approved','rejected'].includes(status))throw new Error('Trạng thái không hợp lệ.');
  const {error}=await db.from('dat_records').update({status,counts_for_dat:status==='approved'&&counts,review_note:review_note.trim()}).eq('id',id).eq('status','pending').select('id').single();
  if(error)throw error;
}
export async function loadAttendance(month){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error('Tháng không hợp lệ.');
  const [y,m]=month.split('-').map(Number);const start=`${month}-01`,end=`${String(m===12?y+1:y).padStart(4,'0')}-${String(m===12?1:m+1).padStart(2,'0')}-01`;
  const [teachers,attendance,schedules]=await Promise.all([
    listRows('teachers','code'),
    paginate(()=>db.from('teacher_attendance').select('*').gte('day',start).lt('day',end).order('day').order('teacher_id')),
    paginate(()=>db.from('schedules').select('id,day,teacher_id').gte('day',start).lt('day',end).eq('cancelled',false).order('id'))
  ]);
  return {teachers,attendance,schedules};
}
