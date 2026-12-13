import React,{useEffect,useState} from 'react';
import {todayVN,fmt,hours} from '../services/api.js';
import {loadDAT,submitDAT,viewEvidence,reviewDAT} from '../services/datApi.js';
import {readDAT} from '../services/ocrApi.js';
import {findSchedule,sameCode,workTime,timeInput,durationMinutes} from '../datOcr.js';
const blank={studentName:'',plate:'',studentCode:'',studentStart:'',start:'',end:'',sessionKm:'',sessionTime:'',totalKm:'',totalTime:'',notes:''};
const statusLabel={pending:'Chờ xử lý (bản cũ)',approved:'Đã ghi nhận',rejected:'Từ chối (bản cũ)'};
export default function DAT({profile}){
 const [day,setDay]=useState(todayVN),[data,setData]=useState(null),[rev,setRev]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reading,setReading]=useState('');
 const [selected,setSelected]=useState(''),[form,setForm]=useState(blank),[file,setFile]=useState(null),[preview,setPreview]=useState(''),[image,setImage]=useState(''),[confirmed,setConfirmed]=useState(false);
 useEffect(()=>{let live=true;setData(null);setSelected('');setConfirmed(false);loadDAT(day).then(x=>{if(live)setData(x)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[day,rev]);
 useEffect(()=>{if(!file){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
 const records=data?.records??[],schedules=data?.schedules??[];
 const eligible=schedules.filter(s=>!records.some(r=>r.schedule_id===s.id&&r.status!=='rejected'));
 const matched=eligible.filter(s=>s.day===day&&form.studentName&&String(s.students?.name).trim().toLowerCase()===form.studentName.trim().toLowerCase());
 const schedule=eligible.find(s=>s.id===selected);
 const work=schedule&&workTime(schedule,form.start,form.end);
 const mismatch=schedule&&(!form.studentName.trim()||form.studentName.trim().toLowerCase()!==String(schedule.students?.name).trim().toLowerCase());
 const disabled=busy||!!reading;
 function field(k,v){setForm(o=>({...o,[k]:v}));setConfirmed(false);if(['studentName','studentCode','studentStart'].includes(k))setSelected('')}
 function pick(id){setSelected(id);setConfirmed(false)}
 async function act(fn,msg){setBusy(true);setError('');setNotice('');try{await fn();if(msg){setNotice(msg);setRev(x=>x+1)}}catch(e){setError(e.message||String(e))}finally{setBusy(false)}}
 async function scan(){if(!file||disabled)return;setReading('Đang khởi tạo OCR…');setError('');setNotice('');setConfirmed(false);setSelected('');try{const x=await readDAT(file,setReading);if(x.day&&x.day<=todayVN())setDay(x.day);setForm({...blank,studentName:x.studentName,studentCode:x.studentCode,studentStart:x.studentStart,start:x.day&&x.teacherDay===x.day?timeInput(x.teacherStart):'',end:timeInput(x.end),sessionKm:x.sessionKm,sessionTime:x.sessionTime,totalKm:x.totalKm,totalTime:x.totalTime});setNotice('Đã đọc ảnh. Hãy kiểm tra ngày, ca, mã học viên, số liệu và giờ dạy thực tế. Tên GV trên ảnh không được sử dụng.')}catch(e){setError(`Không đọc được ảnh: ${e.message}. Bạn vẫn có thể nhập tay.`)}finally{setReading('')}}
 function save(e){e.preventDefault();if(!schedule||mismatch||!confirmed){setError('Chọn đúng lịch và xác nhận dữ liệu trước khi lưu.');return}act(async()=>{await submitDAT(schedule,form,file);setFile(null);setForm(blank);setSelected('');setConfirmed(false)},'Đã ghi nhận giờ công và tiến độ DAT.')}
 function oldReview(r,status){const note=window.prompt(status==='approved'?'Ghi chú xác nhận bản ghi cũ (không phải OCR):':'Lý do từ chối bản ghi cũ:');if(!note?.trim())return;act(()=>reviewDAT(r.id,status,r.counts_for_dat,note),'Đã xử lý bản ghi cũ.')}
 return <>
 <section className="panel"><div className="dt-toolbar"><div><h2>Theo dõi DAT và minh chứng hai ảnh</h2><p>Giáo viên tự nộp ảnh trước và sau từ lịch cá nhân. Admin/KTV xem kết quả tại đây.</p></div><button className="dt-btn secondary" disabled={disabled} onClick={()=>setRev(x=>x+1)}>Tải lại</button></div><label className="dt-field">Ngày đào tạo<input type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value)}}/></label>{error&&<p role="alert" className="dt-error">{error}</p>}{notice&&<p role="status">{notice}</p>}</section>
 {data&&<section className="panel"><h2>Nhật ký ngày {day}</h2><div className="table-wrapper"><table><thead><tr><th>Ca / Xe</th><th>Giáo viên theo lịch</th><th>Học viên</th><th>DAT phiên</th><th>DAT tích lũy</th><th>Giờ công</th><th>Trạng thái</th><th>Ảnh</th></tr></thead><tbody>{records.map(r=>{const s=schedules.find(x=>x.id===r.schedule_id);return <tr key={r.id}><td>Ca {s?.shift_id} · {s?.vehicles?.plate}</td><td>{s?.teachers?.name}</td><td>{s?.students?.name}</td><td>{fmt(r.km)} km / {r.minutes} phút</td><td>{r.cumulative_km==null?'Bản cũ':`${fmt(r.cumulative_km)} km / ${r.cumulative_minutes} phút`}</td><td>{hours(r.teacher_minutes)}</td><td>{statusLabel[r.status]}{profile.role==='admin'&&r.status==='pending'&&<div className="dt-actions"><button disabled={disabled} className="dt-btn secondary" onClick={()=>oldReview(r,'approved')}>Xác nhận cũ</button><button disabled={disabled} className="dt-btn secondary" onClick={()=>oldReview(r,'rejected')}>Từ chối cũ</button></div>}</td><td><button className="dt-btn secondary" disabled={disabled} onClick={()=>act(async()=>setImage(await viewEvidence(r.image_path)))}>Xem ảnh sau</button>{r.before_image_path&&<button className="dt-btn secondary" disabled={disabled} onClick={()=>act(async()=>setImage(await viewEvidence(r.before_image_path)))}>Xem ảnh trước</button>}</td></tr>})}</tbody></table></div>{!records.length&&<p>Chưa có bản ghi.</p>}{image&&<div><button className="dt-btn secondary" onClick={()=>setImage('')}>Đóng ảnh</button><img className="dat-image" src={image} alt="Minh chứng đã lưu" referrerPolicy="no-referrer"/></div>}</section>}
 </>;
}
