import React,{useEffect,useState} from 'react';
import {db} from '../db.js';
import {readDAT} from '../services/ocrApi.js';
import {seconds,durationMinutes,timestamp} from '../datOcr.js';
const blank={name:'',day:'',clock:'',session:'',km:'',total:''};
export default function TeacherDAT({row,onSaved}){
 const [before,S]=useState(null),[ready,Q]=useState(false),[f,F]=useState(blank),[file,U]=useState(null),[busy,B]=useState(false),[msg,M]=useState('');
 useEffect(()=>{let live=true;db.from('dat_before').select('*').eq('schedule_id',row.id).maybeSingle().then(({data,error})=>{if(live){if(error)M(error.message);else{S(data);Q(true)}}});return()=>{live=false}},[row.id]);
 const change=(k,v)=>F(a=>({...a,[k]:v}));
 async function scan(){B(true);try{const x=await readDAT(file,M);F({name:x.studentName||'',day:x.day||'',clock:x.end||'',session:x.sessionTime||'',km:x.totalKm||'',total:x.totalTime||''});M('Kiểm tra lại dữ liệu OCR trước khi lưu.')}catch(e){M(e.message)}finally{B(false)}}
 async function save(e){e.preventDefault();B(true);try{
 const sec=seconds(f.session),total=durationMinutes(f.total),km=Number(f.km),raw=seconds(f.clock),clock=raw===0&&row.shift_id===3?86400:raw;
 if(f.day!==row.day)throw Error('Ngày ảnh không khớp ngày ca. Ca kết thúc 00:00 vẫn thuộc ngày bắt đầu.');
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8388608||!file.size||sec===null||total===null||raw===null||!f.km.trim()||!Number.isFinite(km)||km<0)throw Error('Kiểm tra ảnh và số liệu.');
 const norm=x=>x.trim().replace(/\s+/g,' ').toLowerCase();if(norm(f.name)!==norm(row.student_name))throw Error('Tên học viên không khớp lịch.');
 if(!before&&sec>=600)throw Error('Ảnh trước: thời gian phiên phải dưới 10 phút.');
 if(before&&(sec<=before.session_seconds||km<=Number(before.total_km)||total<before.total_minutes))throw Error('Số liệu ảnh sau phải tăng.');
 const {data:{user},error}=await db.auth.getUser();if(error||!user)throw error||Error('Hết phiên đăng nhập.');
 const path=`${user.id}/${crypto.randomUUID()}.${({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type]}`;
 const up=await db.storage.from('dat-evidence').upload(path,file,{contentType:file.type});if(up.error)throw up.error;
 const at=new Date(timestamp(row.day,clock)).toISOString();const args={p_id:row.id,p_name:f.name,p_path:path,p_at:at,p_seconds:sec,p_km:km,p_minutes:total};
 const res=await db.rpc(before?'finish_dat_pair':'save_dat_before',args);if(res.error)throw res.error;
 if(before){M('Đã ghi nhận công và DAT.');onSaved();}else{const r=await db.from('dat_before').select('*').eq('schedule_id',row.id).single();if(r.error)throw r.error;S(r.data);F(blank);U(null);M('Đã lưu ảnh trước. Khi kết thúc, tải ảnh sau.');}
 }catch(e){M(e.message)}finally{B(false)}}
 return <section className="panel"><h2>{before?'Ảnh sau khi chạy':'Ảnh trước khi chạy'}</h2><p>{row.student_name} · {row.day} · Ca {row.shift_id}</p>{before&&<p>Mốc trước: {before.total_km} km · {before.total_minutes} phút tích lũy · {before.session_seconds} giây phiên.</p>}{ready&&<form onSubmit={save}><label className="dt-field">Ảnh DAT<input key={before?'after':'before'} type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>U(e.target.files?.[0]||null)}/></label><button type="button" className="dt-btn secondary" disabled={!file||busy} onClick={scan}>Đọc ảnh OCR</button><div className="dt-form-grid">{[['name','Tên học viên trên ảnh'],['day','Ngày ca trên ảnh (YYYY-MM-DD)'],['clock','Giờ đồng hồ ảnh (HH:MM)'],['session','Thời gian phiên (HH:MM:SS)'],['km','Tổng km đã học'],['total','Tổng thời gian đã học (HH:MM)']].map(([k,l])=><label key={k} className="dt-field">{l}<input required value={f[k]} onChange={e=>change(k,e.target.value)} disabled={busy}/></label>)}</div>{before&&seconds(f.session)!==null&&<p>Công dự kiến: {Math.max(0,seconds(f.session)-before.session_seconds)} giây DAT.</p>}<button className="dt-btn" disabled={busy}>{before?'Lưu DAT và chấm công':'Lưu ảnh trước'}</button></form>}<p role="status">{msg}</p></section>
}
