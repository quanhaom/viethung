-- Run after 006. Backup first. All functions use explicit privileges.
begin;
alter table public.teachers add column email text not null default '';
alter table public.students add column email text not null default '';
alter table public.teachers add check (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$');
alter table public.students add check (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$');
alter table public.staff_profiles drop constraint staff_profiles_role_check;
alter table public.staff_profiles add column teacher_id uuid unique references public.teachers(id);
alter table public.staff_profiles add constraint staff_role_teacher_check check ((role in ('admin','ktv') and teacher_id is null) or (role='teacher' and teacher_id is not null));
-- Existing staff policies still explicitly allow only admin/ktv. Teachers get a narrow RPC instead.
create function public.my_teaching(p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare tid uuid; result jsonb;
begin
 select p.teacher_id into tid from public.staff_profiles p join public.teachers t on t.id=p.teacher_id where p.id=auth.uid() and p.role='teacher' and p.active and t.active;
 if tid is null then raise exception 'Tài khoản giáo viên chưa được kích hoạt.'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>92 then raise exception 'Khoảng ngày không hợp lệ (tối đa 93 ngày).'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.day,x.shift_id),'[]'::jsonb) into result from (
 select s.id,s.day,s.shift_id,s.shift_starts,s.shift_ends,v.plate,h.name as student_name,s.cancelled,coalesce(d.teacher_minutes,0) as worked_minutes,d.id is not null as recorded
 from public.schedules s join public.vehicles v on v.id=s.vehicle_id join public.students h on h.id=s.student_id
 left join public.dat_records d on d.schedule_id=s.id and d.status='approved'
 where s.teacher_id=tid and s.day between p_from and p_to
 ) x;
 return jsonb_build_object('name',(select name from public.teachers where id=tid),'rows',result);
end; $$;
revoke all on function public.my_teaching(date,date) from public,anon;
grant execute on function public.my_teaching(date,date) to authenticated;
create table public.mail_outbox(
 id uuid primary key default gen_random_uuid(), schedule_id uuid references public.schedules(id),
 recipient_type text not null check(recipient_type in ('teacher','student')), recipient_id uuid not null,
 kind text not null, subject text not null, body text not null, dedupe_key text unique,
 status text not null default 'pending' check(status in ('pending','sending','sent','failed','skipped')),
 attempts integer not null default 0, created_at timestamptz not null default now(), next_attempt timestamptz not null default now(),
 lease_until timestamptz, sent_at timestamptz, provider_id text, last_error text
);
alter table public.mail_outbox enable row level security;
revoke all on public.mail_outbox from anon,authenticated;
grant select on public.mail_outbox to authenticated;
create policy mail_admin_read on public.mail_outbox for select to authenticated using(public.staff_role()='admin');
grant all on public.mail_outbox to service_role;
create index mail_ready on public.mail_outbox(status,next_attempt);
create function public.queue_schedule_mail(p_id uuid,p_kind text) returns void language plpgsql security definer set search_path='' as $$
declare s public.schedules; plate text; msg text; subj text;
begin
 select * into s from public.schedules where id=p_id; if not found then return; end if;
 select v.plate into plate from public.vehicles v where v.id=s.vehicle_id;
 subj:=case p_kind when 'created' then 'Lịch học/lịch dạy mới' when 'cancelled' then 'Thông báo hủy lịch' when 'reminder24' then 'Nhắc lịch trong 24 giờ' when 'reminder2' then 'Nhắc lịch trong 2 giờ' else 'Cập nhật lịch' end;
 msg:=format(E'%s\nNgày: %s\nCa %s: %s – %s\nXe: %s\nVui lòng liên hệ trung tâm nếu cần điều chỉnh.\nDriveTrack – Trung tâm Minh Khang',subj,to_char(s.day,'DD/MM/YYYY'),s.shift_id,left(s.shift_starts::text,5),case when s.shift_ends=time '24:00' then '24:00' else left(s.shift_ends::text,5) end,plate);
 insert into public.mail_outbox(schedule_id,recipient_type,recipient_id,kind,subject,body,dedupe_key)
 select s.id,x.typ,x.rid,p_kind,subj,msg,s.id::text||':'||p_kind||':'||x.typ from (values ('teacher',s.teacher_id),('student',s.student_id)) x(typ,rid)
 on conflict(dedupe_key) do nothing;
end; $$;
revoke all on function public.queue_schedule_mail(uuid,text) from public,anon,authenticated;
create function public.on_schedule_mail() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then if not new.cancelled and (new.day+new.shift_ends) at time zone 'Asia/Ho_Chi_Minh'>now() then perform public.queue_schedule_mail(new.id,'created'); end if;
 elsif new.cancelled and not old.cancelled then
  update public.mail_outbox set status='skipped',last_error='Lịch đã hủy' where schedule_id=new.id and status='pending' and kind in ('created','reminder24','reminder2');
  if (new.day+new.shift_ends) at time zone 'Asia/Ho_Chi_Minh'>now() then perform public.queue_schedule_mail(new.id,'cancelled'); end if;
 end if; return new;
end; $$;
create trigger schedule_mail after insert or update of cancelled on public.schedules for each row execute function public.on_schedule_mail();
create function public.on_dat_mail() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.schedules;
begin
 if new.status='approved' and (tg_op='INSERT' or old.status is distinct from new.status) then
 select * into s from public.schedules where id=new.schedule_id;
 insert into public.mail_outbox(schedule_id,recipient_type,recipient_id,kind,subject,body,dedupe_key) values
 (s.id,'student',s.student_id,'dat','Đã cập nhật tiến độ DAT',format(E'Kết quả DAT ngày %s đã được cập nhật.\nTổng km tích lũy trên ảnh: %s km. Tổng thời gian: %s phút.\nLiên hệ trung tâm nếu cần kiểm tra.',s.day,coalesce(new.cumulative_km::text,'chưa có'),coalesce(new.cumulative_minutes::text,'chưa có')),new.id::text||':dat'),
 (s.id,'teacher',s.teacher_id,'work','Đã ghi nhận giờ công',format(E'Ca %s ngày %s đã ghi nhận %s phút công.\nĐăng nhập DriveTrack để xem chi tiết.',s.shift_id,s.day,new.teacher_minutes),new.id::text||':work') on conflict(dedupe_key) do nothing;
 end if; return new;
end; $$;
create trigger dat_mail after insert or update of status on public.dat_records for each row execute function public.on_dat_mail();
create function public.enqueue_reminders() returns void language plpgsql security definer set search_path='' as $$
declare s record;
begin
 for s in select id,(day+shift_starts) at time zone 'Asia/Ho_Chi_Minh' as starts from public.schedules where not cancelled and (day+shift_starts) at time zone 'Asia/Ho_Chi_Minh'>now() and (day+shift_starts) at time zone 'Asia/Ho_Chi_Minh'<=now()+interval '24 hours' loop
 if s.starts>now()+interval '2 hours' then perform public.queue_schedule_mail(s.id,'reminder24'); else perform public.queue_schedule_mail(s.id,'reminder2'); end if;
 end loop;
 -- Alert the assigned teacher once if the ca ended over one hour ago without recorded work.
 insert into public.mail_outbox(schedule_id,recipient_type,recipient_id,kind,subject,body,dedupe_key)
 select s.id,'teacher',s.teacher_id,'missing_dat','Ca dạy chưa ghi nhận công',format('Ca %s ngày %s chưa có DAT/công ghi nhận. Vui lòng liên hệ KTV để bổ sung nếu cần.',s.shift_id,s.day),s.id::text||':missing_dat'
 from public.schedules s where not s.cancelled and (s.day+s.shift_ends) at time zone 'Asia/Ho_Chi_Minh' between now()-interval '24 hours' and now()-interval '1 hour'
 and not exists(select 1 from public.dat_records d where d.schedule_id=s.id and d.status='approved') on conflict(dedupe_key) do nothing;
end; $$;
revoke all on function public.enqueue_reminders() from public,anon,authenticated;
grant execute on function public.enqueue_reminders() to service_role;
-- Manual notices to an existing recipient only. No arbitrary email destinations.
create function public.send_staff_notice(p_type text,p_recipient uuid,p_subject text,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
 if coalesce(public.staff_role(),'') not in ('admin','ktv') then raise exception 'Không có quyền.'; end if;
 if p_type not in ('teacher','student') or length(trim(coalesce(p_subject,''))) not between 1 and 150 or length(trim(coalesce(p_body,''))) not between 1 and 3000 or p_subject~E'[\r\n]' then raise exception 'Thông báo không hợp lệ.'; end if;
 if not ((p_type='teacher' and exists(select 1 from public.teachers where id=p_recipient and active and email<>'')) or (p_type='student' and exists(select 1 from public.students where id=p_recipient and active and email<>''))) then raise exception 'Hồ sơ chưa có email hoặc không hoạt động.'; end if;
 insert into public.mail_outbox(recipient_type,recipient_id,kind,subject,body) values(p_type,p_recipient,'notice',trim(p_subject),trim(p_body)) returning id into mid;return mid;
end; $$;
revoke all on function public.send_staff_notice(text,uuid,text,text) from public,anon;
grant execute on function public.send_staff_notice(text,uuid,text,text) to authenticated;
-- Atomic claim: one worker owns each job, stale leases recover. Old retries expire.
create function public.claim_mail() returns setof public.mail_outbox language plpgsql security definer set search_path='' as $$
begin
 update public.mail_outbox set status='failed',last_error='Quá số lần thử hoặc hết thời hạn' where (status='pending' or (status='sending' and lease_until<now())) and (attempts>=5 or created_at<now()-interval '23 hours');
 return query with picked as (select id from public.mail_outbox where (status='pending' or (status='sending' and lease_until<now())) and next_attempt<=now() and attempts<5 order by created_at,id for update skip locked limit 10)
 update public.mail_outbox q set status='sending',attempts=q.attempts+1,lease_until=now()+interval '5 minutes' from picked where q.id=picked.id returning q.*;
end; $$;
revoke all on function public.claim_mail() from public,anon,authenticated;
grant execute on function public.claim_mail() to service_role;
commit;
