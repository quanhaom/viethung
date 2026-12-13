import { createClient } from 'npm:@supabase/supabase-js@2';
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply = (status:number, body:unknown) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response(null,{headers:cors});
 if(req.method!=='POST') return reply(405,{error:'Method not allowed'});
 try {
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
 const token=req.headers.get('Authorization')?.replace(/^Bearer /i,''); if(!token)return reply(401,{error:'Cần đăng nhập'});
 const {data:{user},error:authError}=await db.auth.getUser(token); if(authError||!user)return reply(401,{error:'Phiên không hợp lệ'});
 const {data:p,error:pe}=await db.from('staff_profiles').select('role,active').eq('id',user.id).maybeSingle();
 if(pe||p?.role!=='admin'||!p.active)return reply(403,{error:'Chỉ Admin được cấp tài khoản'});
 const {teacherId,password}=await req.json();
 if(typeof teacherId!=='string'||typeof password!=='string'||password.length<12||password.length>72)return reply(400,{error:'Mật khẩu tạm cần 12–72 ký tự'});
 const {data:t,error:te}=await db.from('teachers').select('id,name,email,active').eq('id',teacherId).maybeSingle();
 if(te||!t?.active||!t.email?.includes('@'))return reply(400,{error:'Cần kích hoạt và nhập email giáo viên trước'});
 const {data:existing,error:ee}=await db.from('staff_profiles').select('id').eq('teacher_id',t.id).maybeSingle(); if(ee)return reply(500,{error:'Không kiểm tra được tài khoản'});
 if(existing)return reply(409,{error:'Giáo viên đã có tài khoản'});
 const {data,error}=await db.auth.admin.createUser({email:t.email.trim().toLowerCase(),password,email_confirm:true});
 if(error||!data.user)return reply(400,{error:'Không tạo được tài khoản. Kiểm tra email trùng hoặc cấu hình Auth.'});
 const {error:insertError}=await db.from('staff_profiles').insert({id:data.user.id,name:t.name,role:'teacher',teacher_id:t.id,active:true});
 if(insertError){const {error:cleanup}=await db.auth.admin.deleteUser(data.user.id);return reply(500,{error:cleanup?'Lỗi liên kết hồ sơ; kiểm tra tài khoản mồ côi trong Auth.':'Không liên kết được hồ sơ, đã hoàn tác tài khoản.'});}
 return reply(200,{ok:true});
 }catch{return reply(500,{error:'Không xử lý được yêu cầu cấp tài khoản'});}
});
