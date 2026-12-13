import React,{useEffect,useState} from 'react';
import {db} from '../db.js';
import {readDAT} from '../services/ocrApi.js';
import {seconds,durationMinutes,timestamp} from '../datOcr.js';
const blank={name:'',day:'',clock:'',session:'',km:'',total:''};
export default function TeacherDAT({row,onSaved}){
 const [before,S]=useState(null),[ready,Q]=useState(false),[f,F]=useState(blank),[file,U]=useState(null),[busy,B]=useState(false),[msg,M]=useState(''),[savedImage,SI]=useState(''),[preview,PI]=useState('');
 useEffect(()=>{let live=true;db.from('dat_before').select('*').eq('schedule_id',row.id).maybeSingle().then(({data,error})=>{if(live){if(error)M(error.message);else{S(data);Q(true)}}});return()=>{live=false}},[row.id]);
 useEffect(()=>{if(!file){PI('');return}const url=URL.createObjectURL(file);PI(url);return()=>URL.revokeObjectURL(url)},[file]);
 useEffect(()=>{let live=true;SI('');if(before?.image_path)db.storage.from('dat-evidence').createSignedUrl(before.image_path,120).then(({data})=>{if(live&&data)SI(data.signedUrl)});return()=>{live=false}},[before]);
 const change=(k,v)=>F(a=>({...a,[k]:v}));
 async function scan(){B(true);try{const x=await readDAT(file,M);F({name:x.studentName||'',day:x.day||'',clock:x.end||'',session:x.sessionTime||'',km:x.totalKm||'',total:x.totalTime||''});M('Kiểm tra lại dữ liệu OCR trước khi lưu.')}catch(e){M(e.message)}finally{B(false)}}
 async function save(e){e.preventDefault();B(true);try{
 const sec=seconds(f.session),total=durationMinutes(f.total),km=Number(f.km),raw=seconds(f.clock),clock=raw===0&&row.shift_id===3?86400:raw;
 if(f.day!==row.day)throw Error('Ngày ảnh không khớp ngày ca. Ca kết thúc 00:00 vẫn thuộc ngày bắt đầu.');
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8388608||!file.size||(!before&&sec===null)||total===null||raw===null||!f.km.trim()||!Number.isFinite(km)||km<0)throw Error('Kiểm tra ảnh và số liệu.');
 const norm=x=>x.trim().replace(/\s+/g,' ').toLowerCase();if(norm(f.name)!==norm(row.student_name))throw Error('Tên học viên không khớp lịch.');
 if(!before&&sec>=600)throw Error('Ảnh trước: thời gian phiên phải dưới 10 phút.');
 if(before&&(km<=Number(before.total_km)||total<=before.total_minutes))throw Error('Số liệu ảnh sau phải tăng.');
 const {data:{user},error}=await db.auth.getUser();if(error||!user)throw error||Error('Hết phiên đăng nhập.');
 const path=`${user.id}/${crypto.randomUUID()}.${({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type]}`;
 const up=await db.storage.from('dat-evidence').upload(path,file,{contentType:file.type});if(up.error)throw up.error;
 const at=new Date(timestamp(row.day,clock)).toISOString();const args={p_id:row.id,p_name:f.name,p_path:path,p_at:at,p_seconds:sec??0,p_km:km,p_minutes:total};
 const res=await db.rpc(before?'finish_dat_pair':'save_dat_before',args);if(res.error)throw res.error;
 if(before){M('Đã ghi nhận công và DAT.');onSaved();}else{const r=await db.from('dat_before').select('*').eq('schedule_id',row.id).single();if(r.error)throw r.error;S(r.data);F(blank);U(null);M('Đã lưu ảnh trước. Khi kết thúc, tải ảnh sau.');}
 }catch(e){M(e.message)}finally{B(false)}}
 const fields=[['name','Tên học viên trên ảnh'],['day','Ngày ca trên ảnh (YYYY-MM-DD)'],['clock','Giờ đồng hồ ảnh (HH:MM)'],...(!before?[['session','Thời gian phiên (HH:MM:SS) – chỉ kiểm tra ảnh trước']]:[]),['km','ĐÃ HỌC – km tích lũy'],['total','ĐÃ HỌC – thời gian tích lũy (HH:MM)']];
 const elapsed=before&&durationMinutes(f.total)!==null?(durationMinutes(f.total)-before.total_minutes)*60:null;
 const distance=before&&f.km.trim()!==''?Number(f.km)-Number(before.total_km):null;
 function editor(){return <><label className="dt-field">Chọn ảnh DAT<input key={before?'after':'before'} type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} onChange={e=>{U(e.target.files?.[0]||null);F(blank);M('')}}/></label>{preview&&<img className="dat-image" src={preview} alt="Ảnh đang chọn"/>}<button type="button" className="dt-btn secondary" disabled={!file||busy} onClick={scan}>Đọc ảnh OCR</button><div className="dt-form-grid">{fields.map(([k,l])=><label key={k} className="dt-field">{l}<input required value={f[k]} onChange={e=>change(k,e.target.value)} disabled={busy}/></label>)}</div></>}
 return <section className="panel"><h2>Chấm công bằng hai ảnh DAT</h2><p>{row.student_name} · {row.day} · Ca {row.shift_id}</p><p>Không đối chiếu biển số hoặc tên giáo viên trên máy DAT.</p>{!ready?<p>Đang kiểm tra ảnh trước…</p>:<form onSubmit={save}><div className="pair-grid"><article className="pair-card"><h3>1. Ảnh trước khi chạy</h3><p>Thời gian phiên dưới 10 phút.</p>{before?<><strong>Đã lưu ảnh trước</strong>{savedImage&&<img className="dat-image" src={savedImage} alt="Ảnh DAT trước khi chạy"/>}<p>{before.student_name}</p><p>{before.total_km} km tích lũy · {before.total_minutes} phút tích lũy</p><p>Thời gian phiên: {before.session_seconds} giây</p></>:<>{editor()}<button className="dt-btn" disabled={busy||!file}>Lưu ảnh trước</button></>}</article><article className="pair-card"><h3>2. Ảnh sau khi chạy</h3><p>Chụp khi kết thúc phiên DAT.</p>{before?<>{editor()}<div className="pair-result"><strong>Km đã chạy: {distance!==null&&Number.isFinite(distance)&&distance>0?distance.toFixed(2)+' km':'—'}</strong><br/><strong>Giờ công (chênh lệch ĐÃ HỌC): {elapsed!==null&&elapsed>0?`${Math.floor(elapsed/3600)}h ${Math.floor(elapsed%3600/60)}m ${elapsed%60}s`:'—'}</strong></div><button className="dt-btn" disabled={busy||!file}>Hoàn tất chấm công và cập nhật DAT</button></>:<div className="pair-wait"><p>Chưa mở bước này. Lưu ảnh trước để bắt đầu ca, sau đó quay lại tải ảnh sau.</p><input type="file" disabled aria-label="Ảnh sau khi chạy"/></div>}</article></div></form>}<p role="status">{msg}</p></section>
}
