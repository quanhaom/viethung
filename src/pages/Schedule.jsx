import React, {useEffect,useState} from 'react';
import {todayVN,transmissionLabel} from '../services/api.js';
import {loadSchedule,insertSchedules,cancelSchedule,moveSchedule,addUnavailable,removeUnavailable} from '../services/scheduleApi.js';
import {addDays,weekDays,propose,validateSlot,compatible} from '../scheduler.js';
const emptyForm=(day,shift='',vehicle='')=>({day,shift_id:shift,vehicle_id:vehicle,teacher_id:'',student_id:''});
const labelDay=d=>d.split('-').reverse().join('/');
const same=(a,b)=>String(a)===String(b);
const errorText=e=>e?.message||String(e);
function SelectField({label,value,onChange,rows,labelOf,disabled=false}) {
  return <label className="dt-field">{label}<select required value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}><option value="">-- Chọn --</option>{rows.map(x=><option key={x.id} value={x.id}>{labelOf(x)}</option>)}</select></label>;
}
export default function Schedule(){
  const [day,setDay]=useState(todayVN);
  const [mode,setMode]=useState('day');
  const [state,setState]=useState(null);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [draft,setDraft]=useState([]);
  const [form,setForm]=useState(null);
  const [editing,setEditing]=useState(null);
  const [leave,setLeave]=useState({teacher_id:'',shift_id:'',reason:''});
  const [restrict,setRestrict]=useState(false);
  const [chosen,setChosen]=useState([]);
  const [filter,setFilter]=useState('');
  const dates=weekDays(day);
  useEffect(()=>{
    let ignore=false;
    setLoading(true);setState(null);setDraft([]);setForm(null);setEditing(null);setError('');
    loadSchedule(day).then(data=>{if(!ignore)setState(data);}).catch(e=>{if(!ignore)setError(errorText(e));}).finally(()=>{if(!ignore)setLoading(false);});
    return ()=>{ignore=true;};
  },[day,revision]);
  function changeDay(d){if(!d||busy)return;setNotice('');setDay(d);}
  async function run(action, message){
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{await action();setNotice(message);setRevision(x=>x+1);}
    catch(e){setError(errorText(e));}
    finally{setBusy(false);}
  }
  const reload=()=>{setNotice('');setRevision(x=>x+1);};
  const chooseDay=d=>{changeDay(d);setMode('day');};
  const openForm=(s=null,shift='',vehicle='')=>{setDraft([]);setEditing(s?.id??null);setForm(s?{day:s.day,shift_id:s.shift_id,vehicle_id:s.vehicle_id,teacher_id:s.teacher_id,student_id:s.student_id}:emptyForm(day,shift,vehicle));setError('');};
  function proposeDay(){
    setError('');setForm(null);setEditing(null);setNotice('');
    if(day<todayVN()){setError('Chỉ đề xuất tự động từ hôm nay trở đi.');return;}
    if(restrict&&!chosen.length){setError('Hãy chọn ít nhất một học viên.');return;}
    const rows=propose({date:day,...state,studentIds:restrict?chosen:null});setDraft(rows);
    if(!rows.length)setNotice('Không tìm được lượt phù hợp. Kiểm tra nguồn lực, loại hộp số, ca nghỉ và chỉ tiêu DAT còn thiếu.');
  }
  if(loading||!state)return <section className="panel"><div className="dt-toolbar"><h2>Lịch đào tạo</h2><button className="dt-btn secondary" onClick={reload}>Tải lại</button></div>{loading?<p>Đang tải lịch...</p>:<p className="dt-error" role="alert">{error||'Không tải được dữ liệu.'}</p>}</section>;
  const {teachers,students,vehicles,shifts,schedules,unavailable,progress}=state;
  const active=schedules.filter(x=>!x.cancelled), planned=active.filter(x=>x.day===day);
  const name=(id,rows,field='name')=>rows.find(x=>same(x.id,id))?.[field]??'Không xác định';
  const displayCars=vehicles.filter(v=>v.active||active.some(s=>s.vehicle_id===v.id));
  const progressMap=new Map(progress.map(p=>[p.student_id,p]));
  const studentLabel=s=>`${s.code} · ${s.name} · ${s.license_class} · ${transmissionLabel(s.transmission)}`;
  const liveStudents=students.filter(x=>x.active);
  const roster=liveStudents.filter(x=>studentLabel(x).toLowerCase().includes(filter.toLowerCase()));
  const formCar=vehicles.find(v=>v.id===form?.vehicle_id);
  const validStudents=liveStudents.filter(x=>(!formCar||compatible(x.transmission,formCar.transmission))&&(!x.enrolled_on||x.enrolled_on<=form?.day));
  const formError=form&&form.shift_id&&form.teacher_id&&form.vehicle_id&&form.student_id?validateSlot(form,state,editing):'';
  const submitForm=e=>{e.preventDefault();if(formError){setError(formError);return;}const row={...form,shift_id:Number(form.shift_id)};run(()=>editing?moveSchedule(editing,row):insertSchedules([row]),editing?'Đã đổi lịch.':'Đã tạo lịch.');};
  const setField=(key,value)=>setForm(old=>({...old,[key]:value,...(key==='vehicle_id'?{student_id:''}:{})}));
  const card=s=><div className="sc-booking" key={s.id}><strong>{name(s.teacher_id,teachers)}</strong><span>{name(s.student_id,students)}</span><small>{name(s.student_id,students,'license_class')} · {s.shift_starts?.slice(0,5)}–{s.shift_ends?.slice(0,5)}</small>{students.find(x=>x.id===s.student_id)?.transmission==='manual'&&(s.vehicle_transmission??vehicles.find(x=>x.id===s.vehicle_id)?.transmission)==='automatic'&&<small>Khác hộp số · cần đối soát DAT</small>}<div className="dt-actions"><button type="button" className="sc-link" disabled={busy} onClick={()=>openForm(s)}>Đổi</button><button type="button" className="sc-link danger" disabled={busy} onClick={()=>{if(window.confirm('Hủy lịch này? Lịch sẽ được lưu trong lịch sử.'))run(()=>cancelSchedule(s.id),'Đã hủy lịch.');}}>Hủy</button></div></div>;
  return <>
    <section className="panel sc-panel">
      <div className="dt-toolbar"><div><h2>Lịch đào tạo</h2><p>Giờ hàng là khung hiện hành; lịch cũ giữ giờ đã lưu. Tuần {labelDay(dates[0])} – {labelDay(dates[6])}</p></div><div className="dt-actions"><button className="dt-btn secondary" disabled={busy} onClick={reload}>Tải lại</button><button className="dt-btn" disabled={busy||!shifts.length} onClick={()=>openForm()}>+ Xếp thủ công</button></div></div>
      <div className="sc-controls"><div className="dt-actions"><button className="dt-btn secondary" disabled={busy} onClick={()=>changeDay(addDays(day,mode==='week'?-7:-1))}>‹</button><label className="dt-field">Ngày làm việc<input type="date" value={day} disabled={busy} onChange={e=>changeDay(e.target.value)}/></label><button className="dt-btn secondary" disabled={busy} onClick={()=>changeDay(addDays(day,mode==='week'?7:1))}>›</button><button className="dt-btn secondary" disabled={busy} onClick={()=>changeDay(todayVN())}>Hôm nay</button></div><div className="dt-actions"><button className={`dt-btn ${mode==='day'?'':'secondary'}`} onClick={()=>setMode('day')}>Ngày</button><button className={`dt-btn ${mode==='week'?'':'secondary'}`} onClick={()=>setMode('week')}>Tuần</button></div></div>
      {error&&<div className="dt-error" role="alert">{error} <button className="sc-link" disabled={busy} onClick={reload}>Tải lại dữ liệu</button></div>}{notice&&<div className="dt-success" role="status">{notice}</div>}
      <div className="sc-stats"><div><small>Đã xếp ngày chọn</small><strong>{planned.length}</strong></div><div><small>Công suất lý thuyết</small><strong>{vehicles.filter(v=>v.active).length*shifts.length}</strong></div><div><small>Ca nghỉ ngày chọn</small><strong>{unavailable.filter(x=>x.day===day).length}</strong></div></div>
      {mode==='day'?<div className="table-wrapper"><table className="sc-table"><thead><tr><th>Ca</th>{displayCars.map(v=><th key={v.id}>{v.plate}<small>{transmissionLabel(v.transmission)}{!v.active?' · Ngừng':''}</small></th>)}</tr></thead><tbody>{shifts.map(shift=><tr key={shift.id}><th>{shift.name}<small>{shift.starts.slice(0,5)} – {shift.ends.slice(0,5)}</small></th>{displayCars.map(v=>{const s=planned.find(x=>same(x.shift_id,shift.id)&&x.vehicle_id===v.id);return <td key={v.id}>{s?card(s):v.active?<button className="sc-empty" disabled={busy} onClick={()=>openForm(null,shift.id,v.id)}>+ Xếp ca</button>:<span className="dt-pill">Ngừng</span>}</td>;})}</tr>)}</tbody></table>{!displayCars.length&&<p>Chưa có xe hoạt động.</p>}</div>:<div className="table-wrapper"><table className="sc-table"><thead><tr><th>Ca / xe</th>{dates.map((d,i)=><th key={d}><button className="sc-link" disabled={busy} onClick={()=>chooseDay(d)}>{i===6?'CN':`T${i+2}`} · {labelDay(d)}</button></th>)}</tr></thead><tbody>{shifts.flatMap(sh=>displayCars.map(v=><tr key={`${sh.id}-${v.id}`}><th>{sh.name}<small>{v.plate}</small></th>{dates.map(d=>{const s=active.find(x=>x.day===d&&same(x.shift_id,sh.id)&&x.vehicle_id===v.id);return <td key={d}>{s?<div className="sc-booking"><strong>{name(s.teacher_id,teachers)}</strong><span>{name(s.student_id,students)}</span><small>{s.shift_starts?.slice(0,5)}–{s.shift_ends?.slice(0,5)}</small></div>:<span className="dt-pill">{v.active?'Trống':'Ngừng'}</span>}</td>;})}</tr>))}</tbody></table></div>}
    </section>
    {form&&<section className="panel"><h2>{editing?'Đổi lịch (giữ lịch cũ nếu thao tác thất bại)':'Xếp lịch thủ công'}</h2><form onSubmit={submitForm}><div className="dt-form-grid"><label className="dt-field">Ngày trong tuần đang xem<input required type="date" min={dates[0]} max={dates[6]} value={form.day} disabled={busy} onChange={e=>setField('day',e.target.value)}/></label><SelectField label="Ca" value={form.shift_id} rows={shifts} labelOf={x=>`${x.name} · ${x.starts.slice(0,5)}–${x.ends.slice(0,5)}`} onChange={v=>setField('shift_id',v)} disabled={busy}/><SelectField label="Xe" value={form.vehicle_id} rows={vehicles.filter(x=>x.active)} labelOf={x=>`${x.plate} · ${transmissionLabel(x.transmission)}`} onChange={v=>setField('vehicle_id',v)} disabled={busy}/><SelectField label="Giáo viên" value={form.teacher_id} rows={teachers.filter(x=>x.active)} labelOf={x=>`${x.code} · ${x.name}`} onChange={v=>setField('teacher_id',v)} disabled={busy}/><SelectField label="Học viên" value={form.student_id} rows={validStudents} labelOf={studentLabel} onChange={v=>setField('student_id',v)} disabled={busy}/></div>{formError&&<p className="dt-error">{formError}</p>}<div className="dt-actions"><button className="dt-btn" disabled={busy||!!formError}>Lưu lịch</button><button type="button" className="dt-btn secondary" disabled={busy} onClick={()=>{setForm(null);setEditing(null);}}>Đóng</button></div></form></section>}
    <section className="panel"><div className="dt-toolbar"><div><h2>Đề xuất thông minh</h2><p>Ngày {labelDay(day)} · Không tự ghi database</p></div><button className="dt-btn" disabled={busy} onClick={proposeDay}>Tạo đề xuất</button></div><p className="dt-hint">Chỉ tiêu DAT còn thiếu lấy từ kết quả đã duyệt. Xác nhận học viên thực sự rảnh trước khi lưu. Chưa có dữ liệu lịch rảnh học viên hoặc chuyên môn giáo viên theo hộp số.</p><label className="sc-check"><input type="checkbox" checked={restrict} disabled={busy} onChange={e=>{setRestrict(e.target.checked);setDraft([]);}}/> Chỉ đề xuất cho học viên tôi chọn</label>
    {restrict&&<div className="sc-roster"><div className="dt-filters"><input placeholder="Tìm học viên..." value={filter} onChange={e=>setFilter(e.target.value)}/><button className="dt-btn secondary" disabled={busy} onClick={()=>{setChosen([]);setDraft([]);}}>Bỏ chọn tất cả</button></div><p>Đã chọn {chosen.length} học viên</p>{roster.map(s=>{const p=progressMap.get(s.id);return <label className="sc-check" key={s.id}><input type="checkbox" checked={chosen.includes(s.id)} disabled={busy} onChange={e=>{setChosen(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id));setDraft([]);}}/>{studentLabel(s)} · Thiếu {p?.remaining_km??'—'} km / {p?.remaining_minutes??'—'} phút</label>;})}</div>}
    {!!draft.length&&<><p>{draft.length} lượt đề xuất. Có thể bỏ từng lượt trước khi xác nhận.</p><div className="table-wrapper"><table><thead><tr><th>Ca</th><th>Xe</th><th>Giáo viên</th><th>Học viên</th><th></th></tr></thead><tbody>{draft.map((s,i)=><tr key={`${s.shift_id}-${s.vehicle_id}`}><td>{name(s.shift_id,shifts)}</td><td>{name(s.vehicle_id,vehicles,'plate')}</td><td>{name(s.teacher_id,teachers)}</td><td>{name(s.student_id,students)}</td><td><button className="dt-btn secondary" disabled={busy} onClick={()=>setDraft(old=>old.filter((_,j)=>j!==i))}>Bỏ</button></td></tr>)}</tbody></table></div><div className="dt-actions"><button className="dt-btn" disabled={busy} onClick={()=>{if(window.confirm(`Lưu ${draft.length} lượt đào tạo?`))run(()=>insertSchedules(draft),`Đã lưu ${draft.length} lượt.`);}}>Xác nhận lưu</button><button className="dt-btn secondary" disabled={busy} onClick={()=>setDraft([])}>Hủy đề xuất</button></div></>}
    </section>
    <section className="panel"><h2>Ca nghỉ / ca bận giáo viên</h2><p>Ngày {labelDay(day)}. Nếu giáo viên đã có lịch, cần đổi hoặc hủy lịch đó trước.</p><form onSubmit={e=>{e.preventDefault();run(()=>addUnavailable({...leave,day,shift_id:Number(leave.shift_id)}),'Đã đăng ký ca nghỉ.');}}><div className="dt-form-grid"><SelectField label="Giáo viên" value={leave.teacher_id} rows={teachers.filter(x=>x.active)} labelOf={x=>x.name} onChange={v=>setLeave(o=>({...o,teacher_id:v}))} disabled={busy}/><SelectField label="Ca nghỉ" value={leave.shift_id} rows={shifts} labelOf={x=>x.name} onChange={v=>setLeave(o=>({...o,shift_id:v}))} disabled={busy}/><label className="dt-field wide">Lý do<input value={leave.reason} maxLength={300} disabled={busy} onChange={e=>setLeave(o=>({...o,reason:e.target.value}))}/></label></div><button className="dt-btn" disabled={busy}>Thêm ca nghỉ</button></form><div className="table-wrapper"><table><thead><tr><th>Giáo viên</th><th>Ca</th><th>Lý do</th><th></th></tr></thead><tbody>{unavailable.filter(x=>x.day===day).map(u=><tr key={u.id}><td>{name(u.teacher_id,teachers)}</td><td>{name(u.shift_id,shifts)}</td><td>{u.reason||'—'}</td><td><button className="dt-btn secondary" disabled={busy} onClick={()=>{if(window.confirm('Bỏ đăng ký nghỉ này?'))run(()=>removeUnavailable(u.id),'Đã bỏ ca nghỉ.');}}>Bỏ nghỉ</button></td></tr>)}</tbody></table></div></section>
    <section className="panel"><h2>Lịch đã hủy trong tuần</h2><div className="table-wrapper"><table><thead><tr><th>Ngày</th><th>Ca</th><th>Xe</th><th>GV</th><th>HV</th></tr></thead><tbody>{schedules.filter(x=>x.cancelled).map(s=><tr key={s.id}><td>{labelDay(s.day)}</td><td>{name(s.shift_id,shifts)}</td><td>{name(s.vehicle_id,vehicles,'plate')}</td><td>{name(s.teacher_id,teachers)}</td><td>{name(s.student_id,students)}</td></tr>)}</tbody></table></div></section>
  </>;
}
