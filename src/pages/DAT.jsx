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
 <section className="panel"><div className="dt-toolbar"><div><h2>Nhập DAT thủ công (hỗ trợ bản cũ)</h2><p>Luồng hỗ trợ nhập một ảnh của Admin/KTV. Giáo viên dùng cổng riêng để nộp hai ảnh. Không đối chiếu tên giáo viên hay biển số trên ảnh.</p></div><button className="dt-btn secondary" disabled={disabled} onClick={()=>setRev(x=>x+1)}>Tải lại</button></div>
 {error&&<p role="alert" className="dt-error">{error}</p>}{notice&&<p role="status" className="dt-success">{notice}</p>}
 <label className="dt-field">Ảnh DAT cuối buổi (JPG, PNG, WEBP ≤ 8 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={e=>{setFile(e.target.files?.[0]??null);setForm(blank);setSelected('');setConfirmed(false);setNotice('')}}/></label>
 {preview&&<img className="dat-image" src={preview} alt="Ảnh DAT đang nhập"/>}
 <button className="dt-btn" type="button" disabled={!file||disabled} onClick={scan}>{reading||'Đọc số liệu từ ảnh'}</button><p className="dt-hint">OCR thử nghiệm theo mẫu màn hình đã cung cấp. Kiểm tra và sửa các ô đọc sai hoặc bỏ trống.</p>
 <form className="dt-editor" onSubmit={save}><h3>1. Đối chiếu lịch xe</h3><div className="dt-form-grid">
 <label className="dt-field">Ngày bắt đầu ca<input required type="date" max={todayVN()} value={day} disabled={disabled} onChange={e=>{if(e.target.value)setDay(e.target.value)}}/></label>
 <label className="dt-field">Tên học viên trên ảnh<input required value={form.studentName} disabled={disabled} onChange={e=>field('studentName',e.target.value)}/></label>
 <label className="dt-field">Mã học viên DAT<input value={form.studentCode} disabled={disabled} onChange={e=>field('studentCode',e.target.value)}/></label>
 <label className="dt-field">Giờ học viên đăng nhập (để tìm ca)<input value={form.studentStart} disabled={disabled} onChange={e=>field('studentStart',e.target.value)} placeholder="HH:MM:SS"/></label>
 </div><div className="dt-actions"><button type="button" className="dt-btn secondary" disabled={disabled||matched.length!==1} onClick={()=>pick(matched[0].id)}>Chọn lịch khớp ({matched.length})</button></div>
 <label className="dt-field">Lịch sử dụng xe (chọn hoặc kiểm tra đề xuất)<select required value={selected} disabled={disabled||!data} onChange={e=>pick(e.target.value)}><option value="">-- Chọn lịch --</option>{eligible.map(s=><option key={s.id} value={s.id}>{matched.some(x=>x.id===s.id)?'✓ Khớp · ':''}Ca {s.shift_id} · {s.shift_starts.slice(0,5)}–{s.shift_ends.slice(0,5)} · {s.vehicles?.plate} · {s.teachers?.name} · {s.students?.name}</option>)}</select></label>
 {!data&&<p>Đang tải lịch…</p>}{data&&!eligible.length&&<p>Không có lịch chưa ghi nhận. Hãy kiểm tra ngày hoặc xử lý lịch trước.</p>}
 {schedule&&<div className="dt-success"><strong>Giáo viên nhận công: {schedule.teachers?.name}</strong><br/>Học viên: {schedule.students?.name} ({schedule.students?.code}) · Xe: {schedule.vehicles?.plate} · Ca {schedule.shift_id} ({schedule.shift_starts.slice(0,5)}–{schedule.shift_ends.slice(0,5)})</div>}
 {mismatch&&<p className="dt-error">Tên học viên không khớp lịch. Sửa dữ liệu OCR nếu đọc sai; nếu lịch sai, cập nhật lịch trước.</p>}
 <h3>2. Giờ dạy thực tế</h3><p>Giờ đăng nhập máy chỉ là gợi ý, có thể thuộc người khác. Xác nhận đúng giờ giáo viên được phân lịch thực sự dạy. 00:00 ở ca kết thúc 24:00 là nửa đêm ngày hôm sau.</p>
 <div className="dt-form-grid">{[['start','Bắt đầu dạy'],['end','Kết thúc dạy']].map(([k,l])=><label key={k} className="dt-field">{l}<input required type="time" step="1" value={form[k]} disabled={disabled} onChange={e=>field(k,e.target.value)}/></label>)}</div>
 <p><strong>Giờ công dự kiến: {work?`${work.minutes} phút (${hours(work.minutes)})`:'—'}</strong></p>
 <h3>3. DAT phiên hiện tại và tổng tích lũy</h3><div className="dt-form-grid">
 {[["sessionKm","Km phiên hiện tại"],["totalKm","Tổng km đã học"]].map(([k,l])=><label key={k} className="dt-field">{l}<input required type="number" min="0" step="0.01" value={form[k]} disabled={disabled} onChange={e=>field(k,e.target.value)}/></label>)}
 {[["sessionTime","Thời lượng phiên (HH:MM:SS)"],["totalTime","Tổng thời gian (HH:MM)"]].map(([k,l])=><label key={k} className="dt-field">{l}<input required value={form[k]} disabled={disabled} onChange={e=>field(k,e.target.value)} placeholder="VD: 10:55"/>{durationMinutes(form[k])!==null&&<small>{durationMinutes(form[k])} phút</small>}</label>)}
 <label className="dt-field wide">Ghi chú<input maxLength={500} value={form.notes} disabled={disabled} onChange={e=>field('notes',e.target.value)}/></label></div>
 <label className="sc-check"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> Tôi đã kiểm tra đúng ngày, ca, học viên, giáo viên theo lịch, giờ thực tế và tổng tích lũy DAT trên ảnh.</label><div className="dt-actions"><button className="dt-btn" disabled={disabled||!file||!schedule||!!mismatch||!work||!confirmed}>Lưu DAT và chấm công ngay</button></div>
 </form></section>
 {data&&<section className="panel"><h2>Nhật ký ngày {day}</h2><div className="table-wrapper"><table><thead><tr><th>Ca / Xe</th><th>Giáo viên theo lịch</th><th>Học viên</th><th>DAT phiên</th><th>DAT tích lũy</th><th>Giờ công</th><th>Trạng thái</th><th>Ảnh</th></tr></thead><tbody>{records.map(r=>{const s=schedules.find(x=>x.id===r.schedule_id);return <tr key={r.id}><td>Ca {s?.shift_id} · {s?.vehicles?.plate}</td><td>{s?.teachers?.name}</td><td>{s?.students?.name}</td><td>{fmt(r.km)} km / {r.minutes} phút</td><td>{r.cumulative_km==null?'Bản cũ':`${fmt(r.cumulative_km)} km / ${r.cumulative_minutes} phút`}</td><td>{hours(r.teacher_minutes)}</td><td>{statusLabel[r.status]}{profile.role==='admin'&&r.status==='pending'&&<div className="dt-actions"><button disabled={disabled} className="dt-btn secondary" onClick={()=>oldReview(r,'approved')}>Xác nhận cũ</button><button disabled={disabled} className="dt-btn secondary" onClick={()=>oldReview(r,'rejected')}>Từ chối cũ</button></div>}</td><td><button className="dt-btn secondary" disabled={disabled} onClick={()=>act(async()=>setImage(await viewEvidence(r.image_path)))}>Xem ảnh sau</button>{r.before_image_path&&<button className="dt-btn secondary" disabled={disabled} onClick={()=>act(async()=>setImage(await viewEvidence(r.before_image_path)))}>Xem ảnh trước</button>}</td></tr>})}</tbody></table></div>{!records.length&&<p>Chưa có bản ghi.</p>}{image&&<div><button className="dt-btn secondary" onClick={()=>setImage('')}>Đóng ảnh</button><img className="dat-image" src={image} alt="Minh chứng đã lưu" referrerPolicy="no-referrer"/></div>}</section>}
 </>;
}
