export const n = v => Number(v ?? 0) || 0;
export const round = v => Math.round(v*100)/100;
export function period(day,mode){
 const d=new Date(`${day}T12:00:00Z`); if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==day)throw Error('Ngày không hợp lệ');
 const a=new Date(d), b=new Date(d);
 if(mode==='week'){a.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);b.setTime(+a);b.setUTCDate(a.getUTCDate()+6)}
 if(mode==='month'){a.setUTCDate(1);b.setUTCMonth(d.getUTCMonth()+1,0)}
 return [a.toISOString().slice(0,10),b.toISOString().slice(0,10)];
}
export function reportData({teachers,students,progress,schedules,records,vehicles}){
 const live=schedules.filter(s=>!s.cancelled), bySchedule=new Map();
 for(const r of records)if(r.status==='approved')bySchedule.set(r.schedule_id,r);
 const teachersBy=new Map(teachers.map(t=>[t.id,{...t,planned:0,recorded:0,minutes:0}]));
 const vehiclesBy=new Map(vehicles.map(v=>[v.id,{...v,planned:0,recorded:0,minutes:0,km:0}]));
 const daily=new Map();
 for(const s of live){const r=bySchedule.get(s.id);const t=teachersBy.get(s.teacher_id),v=vehiclesBy.get(s.vehicle_id);const k=`${s.day}|${s.teacher_id}`;if(!daily.has(k))daily.set(k,{day:s.day,teacher:t?.name??'',planned:0,recorded:0,minutes:0});const q=daily.get(k);for(const x of [t,v,q])if(x){x.planned++;if(r){x.recorded++;x.minutes+=n(r.teacher_minutes)}}if(v&&r)v.km+=n(r.km);}
 const p=new Map(progress.map(x=>[x.student_id,x]));
 const studentRows=students.map(s=>({...s,...p.get(s.id),missingKm:Math.max(0,n(s.target_km)-n(p.get(s.id)?.dat_km)),missingMinutes:Math.max(0,n(s.target_minutes)-n(p.get(s.id)?.dat_minutes))}));
 const history=schedules.map(s=>{const r=bySchedule.get(s.id);return {day:s.day,shift:s.shift_id,interval:`${s.shift_starts?.slice(0,5)??''}–${s.shift_ends?.slice(0,5)??''}`,plate:vehiclesBy.get(s.vehicle_id)?.plate??'',teacher:teachersBy.get(s.teacher_id)?.name??'',student:studentRows.find(x=>x.id===s.student_id)?.name??'',status:s.cancelled?'Đã hủy':r?'Đã ghi nhận':'Chưa ghi nhận',km:r?n(r.km):null,minutes:r?n(r.teacher_minutes):null}});
 return {teachers:[...teachersBy.values()],vehicles:[...vehiclesBy.values()],daily:[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.teacher.localeCompare(b.teacher)),students:studentRows,history};
}
export function sheets(report,from,to,filter='all'){
 const studentRows=report.students.filter(s=>(filter==='all'||s.license_class===filter)&&s.active);
 return [
 {name:'Thông tin',rows:[['DriveTrack','Báo cáo nội bộ'],['Từ ngày',from],['Đến ngày',to],['Tiến độ DAT','Tích lũy mới nhất, không giới hạn theo kỳ'],['Lọc học viên',filter],['Giờ công','Chỉ bản ghi đã ghi nhận; theo giáo viên trong lịch xe']]},
 {name:'Công giáo viên',rows:[['Mã GV','Giáo viên','Ca xếp','Ca ghi nhận','Phút công','Giờ công'],...report.teachers.map(x=>[x.code,x.name,x.planned,x.recorded,x.minutes,round(x.minutes/60)])]},
 {name:'Công theo ngày',rows:[['Ngày','Giáo viên','Ca xếp','Ca ghi nhận','Phút công','Giờ công'],...report.daily.map(x=>[x.day,x.teacher,x.planned,x.recorded,x.minutes,round(x.minutes/60)])]},
 {name:'Tiến độ DAT',rows:[['Mã HV','Họ tên','Hạng','Hộp số','Khóa','Km yêu cầu','Km đã học','Km còn thiếu','Phút yêu cầu','Phút đã học','Phút còn thiếu','Đủ chỉ tiêu theo dõi'],...studentRows.map(s=>[s.code,s.name,s.license_class,s.transmission==='manual'?'Số sàn':'Tự động',s.course,n(s.target_km),n(s.dat_km),round(s.missingKm),n(s.target_minutes),n(s.dat_minutes),s.missingMinutes,s.tracked_targets_met?'Có':'Chưa'])]},
 {name:'Tổng hợp xe',rows:[['Biển số','Ca xếp','Ca ghi nhận','Km phiên','Phút công GV'],...report.vehicles.map(v=>[v.plate,v.planned,v.recorded,round(v.km),v.minutes])]},
 {name:'Lịch sử xe',rows:[['Ngày','Ca','Khung giờ','Biển số','Giáo viên','Học viên','Trạng thái','Km phiên','Phút công'],...report.history.map(x=>[x.day,x.shift,x.interval,x.plate,x.teacher,x.student,x.status,x.km,x.minutes])]}
 ];
}
