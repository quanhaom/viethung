// Pure parsing / schedule matching. No teacher name is read from the image.
const norm = s => String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
export const sameCode = (a,b) => !!norm(a) && norm(a)===norm(b);
export function seconds(s){
 const m=String(s??'').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
 if(!m)return null; const [h,n,z]=[+m[1],+m[2],+(m[3]||0)];
 return n<60&&z<60&&h<=24&&(h!==24||n+z===0)?h*3600+n*60+z:null;
}
export function durationMinutes(s){const m=String(s??'').trim().match(/^(\d{1,4}):(\d{2})(?::(\d{2}))?$/);return m&&+m[2]<60&&+(m[3]||0)<60?Math.round(+m[1]*60 + +m[2]+ +(m[3]||0)/60):null;}
function clock(s,full=false){return (String(s??'').match(full?/\b\d{1,2}:\d{2}:\d{2}\b/:/\b\d{1,2}:\d{2}(?::\d{2})?\b/)||[])[0]||'';}
function km(s){const m=String(s??'').match(/\b(\d+(?:[.,]\d+)?)\s*k\s*m\b/i);return m?m[1].replace(',','.'):'';}
function date(s){const m=String(s??'').match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);if(!m)return '';const d=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return !isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:'';}
export function parseRegions(r){
 const id=(String(r.student??'').match(/\b\d{4,6}\s*[-–]\s*\d{8}\s*[-–]\s*\d{4,8}\b/)||[])[0];
 const plate=(String(r.plate??'').toUpperCase().match(/\b\d{2}\s*[A-Z]\s*[-. ]?\s*\d{3}\s*[. ]?\s*\d{2}\b/)||[])[0];
 return {studentName:String(r.studentName??'').trim(),studentCode:id?id.replace(/\s/g,'').replace(/–/g,'-'):'',plate:plate?norm(plate):'',day:date(r.studentLogin),studentStart:clock(r.studentLogin,true),teacherStart:clock(r.teacherLogin,true),teacherDay:date(r.teacherLogin),end:clock(r.clock),sessionKm:km(r.sessionKm),sessionTime:clock(r.sessionTime,true),totalKm:km(r.totalKm),totalTime:clock(r.totalTime),remainingKm:km(r.remainingKm),remainingTime:clock(r.remainingTime)};
}
export function findSchedule(rows,{day,plate,studentCode,studentStart}){
 if(!day||!plate)return [];
 const start=seconds(studentStart);
 return rows.filter(s=>!s.cancelled&&s.day===day&&sameCode(s.vehicles?.plate,plate)&&(!studentCode||sameCode(s.students?.code,studentCode))&&(start===null||(start>=seconds(s.shift_starts)&&start<seconds(s.shift_ends))));
}
export function workTime(schedule,start,end){
 const a=seconds(start), raw=seconds(end), lo=seconds(schedule.shift_starts), hi=seconds(schedule.shift_ends);
 const b=raw===0&&hi===86400?86400:raw;
 if([a,b,lo,hi].some(x=>x===null)||a<lo||b>hi||b<=a)return null;
 return {minutes:Math.round((b-a)/60),startSeconds:a,endSeconds:b};
}
export function timestamp(day,sec){return new Date(`${day}T00:00:00+07:00`).getTime()+sec*1000;}
export function timeInput(s){const n=seconds(s);if(n===null)return '';return n===86400?'00:00:00':`${String(Math.floor(n/3600)).padStart(2,'0')}:${String(Math.floor(n/60)%60).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
