import { createClient } from 'npm:@supabase/supabase-js@2';
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
Deno.serve(async req=>{
 const secret=Deno.env.get('MAIL_CRON_SECRET');
 if(req.method!=='POST'||!secret||req.headers.get('x-cron-secret')!==secret)return json(403,{error:'Forbidden'});
 const key=Deno.env.get('RESEND_API_KEY'),from=Deno.env.get('MAIL_FROM');
 if(!key||!from)return json(503,{error:'Mail chưa cấu hình'});
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {error:enq}=await db.rpc('enqueue_reminders'); if(enq)return json(500,{error:'Không tạo được nhắc lịch'});
 const {data:jobs,error}=await db.rpc('claim_mail'); if(error)return json(500,{error:'Không lấy được hàng đợi'});
 let sent=0,failed=0,skipped=0;
 for(const j of jobs??[]){
  const finish=async (patch:Record<string,unknown>)=>{const {error}=await db.from('mail_outbox').update({...patch,lease_until:null}).eq('id',j.id).eq('attempts',j.attempts).eq('status','sending');if(error)throw Error('Không cập nhật được trạng thái');};
  try {
   if(j.schedule_id&&['created','reminder24','reminder2','cancelled'].includes(j.kind)){
    const {data:s,error}=await db.from('schedules').select('day,shift_starts,shift_ends,cancelled').eq('id',j.schedule_id).single();if(error)throw Error('Không đọc được lịch');
    const boundary=j.kind.startsWith('reminder')?s.shift_starts:s.shift_ends;
    const expires=Date.parse(`${s.day}T${boundary}+07:00`);
    if((s.cancelled&&j.kind!=='cancelled')||(!s.cancelled&&j.kind==='cancelled')||!Number.isFinite(expires)||expires<=Date.now()){await finish({status:'skipped',last_error:'Lịch không còn hiệu lực'});skipped++;continue;}
   }
   if(j.kind==='missing_dat'){
    const {data:s,error}=await db.from('schedules').select('cancelled').eq('id',j.schedule_id).single();if(error)throw Error('Không đọc được lịch');
    const {count,error:de}=await db.from('dat_records').select('id',{count:'exact',head:true}).eq('schedule_id',j.schedule_id).eq('status','approved');if(de)throw Error('Không đọc được DAT');
    if(s.cancelled||Number(count)>0){await finish({status:'skipped',last_error:'Ca hủy hoặc đã ghi nhận'});skipped++;continue;}
   }
   const table=j.recipient_type==='teacher'?'teachers':'students';
   const {data:r,error}=await db.from(table).select('email,active').eq('id',j.recipient_id).maybeSingle();if(error)throw Error('Không đọc được người nhận');
   if(!r?.active||!r.email?.trim()){await finish({status:'skipped',last_error:'Chưa có email hoặc hồ sơ ngừng hoạt động'});skipped++;continue;}
   const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':j.id},body:JSON.stringify({from,to:[r.email.trim()],subject:j.subject,text:j.body}),signal:AbortSignal.timeout(10000)});
   if(!res.ok){if(res.status===429||res.status>=500)throw Error(`Mail API HTTP ${res.status}`);await finish({status:'failed',last_error:`Mail API HTTP ${res.status}`});failed++;continue;}
   const result=await res.json();await finish({status:'sent',sent_at:new Date().toISOString(),provider_id:result.id,last_error:null});sent++;
  }catch(e){try{await finish({status:j.attempts>=5?'failed':'pending',next_attempt:new Date(Date.now()+Math.min(60,2**j.attempts)*60000).toISOString(),last_error:e instanceof Error?e.message:'Lỗi gửi mail'});}catch{/* lease recovery */}failed++;}
 }
 return json(200,{sent,failed,skipped});
});
