-- Run once in a NEW Supabase project, using SQL Editor. All times are Vietnam local shift times.
begin;
create table public.staff_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null, role text not null check(role in ('admin','ktv')), active boolean not null default true
);
create or replace function public.staff_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.staff_profiles where id=auth.uid() and active;
$$;
revoke all on function public.staff_role() from public;
grant execute on function public.staff_role() to authenticated;
create table public.programs (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, license_class text not null, transmission text not null check(transmission in ('manual','automatic')), version text not null,
 target_km numeric(10,2) not null check(target_km>0), target_minutes integer not null check(target_minutes>0), yard_km numeric(10,2) not null default 0 check(yard_km>=0), yard_minutes integer not null default 0 check(yard_minutes>=0), cabin_minutes integer not null default 0 check(cabin_minutes>=0), theory_minutes integer not null default 0 check(theory_minutes>=0), active boolean not null default true
);
-- No program quotas are seeded: enter verified B1/B2 program versions first.
create table public.students (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, phone text default '', license_class text not null default 'B', course text default '', birth_date date, address text default '', enrolled_on date not null default current_date,
 program_id uuid not null references public.programs(id), program_version text not null default '', transmission text not null default 'manual' check(transmission in ('manual','automatic')), target_yard_km numeric(10,2) not null default 0 check(target_yard_km>=0), target_yard_minutes integer not null default 0 check(target_yard_minutes>=0), target_cabin_minutes integer not null default 0 check(target_cabin_minutes>=0), target_theory_minutes integer not null default 0 check(target_theory_minutes>=0), yard_km_done numeric(10,2) not null default 0 check(yard_km_done>=0), yard_minutes_done integer not null default 0 check(yard_minutes_done>=0), cabin_minutes_done integer not null default 0 check(cabin_minutes_done>=0), theory_minutes_done integer not null default 0 check(theory_minutes_done>=0),
 target_km numeric(10,2) not null default 0 check(target_km>=0), target_minutes integer not null default 0 check(target_minutes>=0), priority integer not null default 0 check(priority between 0 and 3), active boolean not null default true, notes text default ''
);
-- Copy the program's target values into each student at enrollment.
create function public.snapshot_program() returns trigger language plpgsql set search_path='' as $$
declare p public.programs;
begin
 if tg_op='UPDATE' then
  if (new.program_id,new.program_version,new.license_class,new.transmission,new.target_km,new.target_minutes,new.target_yard_km,new.target_yard_minutes,new.target_cabin_minutes,new.target_theory_minutes) is distinct from (old.program_id,old.program_version,old.license_class,old.transmission,old.target_km,old.target_minutes,old.target_yard_km,old.target_yard_minutes,old.target_cabin_minutes,old.target_theory_minutes) then
   raise exception 'Chỉ tiêu khóa học đã được chốt; cần quy trình điều chỉnh riêng.';
  end if;
  return new;
 end if;
 select * into p from public.programs where id=new.program_id and active;
 if not found then raise exception 'Chương trình không tồn tại hoặc đã ngừng áp dụng.'; end if;
 new.program_version:=p.version; new.license_class:=p.license_class; new.transmission:=p.transmission;
 new.target_km:=p.target_km; new.target_minutes:=p.target_minutes;
 new.target_yard_km:=p.yard_km; new.target_yard_minutes:=p.yard_minutes;
 new.target_cabin_minutes:=p.cabin_minutes; new.target_theory_minutes:=p.theory_minutes;
 return new;
end; $$;
create trigger student_snapshot before insert or update on public.students for each row execute function public.snapshot_program();
create table public.teachers (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, phone text default '', qualification text default '', birth_date date, max_shifts smallint not null default 2 check(max_shifts between 1 and 3), active boolean not null default true, notes text default ''
);
create table public.vehicles (
 id uuid primary key default gen_random_uuid(), plate text not null unique, model text default '', dat_device text default '', transmission text not null default 'manual' check(transmission in ('manual','automatic')), active boolean not null default true, notes text default ''
);
create table public.shifts (
 id smallint primary key check(id between 1 and 3), name text not null, starts time not null, ends time not null, check(starts<ends)
);
-- Example times only. Configure actual non-overlapping hours before go-live.
insert into public.shifts values (1,'Ca 1','07:00','10:00'),(2,'Ca 2','13:00','16:00'),(3,'Ca 3','17:00','20:00');
create table public.schedules (
 id uuid primary key default gen_random_uuid(), day date not null, shift_id smallint not null references public.shifts(id), teacher_id uuid not null references public.teachers(id), vehicle_id uuid not null references public.vehicles(id), student_id uuid not null references public.students(id), cancelled boolean not null default false,
 created_by uuid default auth.uid() references auth.users(id), created_at timestamptz not null default now()
);
create unique index one_vehicle on public.schedules(day,shift_id,vehicle_id) where not cancelled;
create unique index one_teacher on public.schedules(day,shift_id,teacher_id) where not cancelled;
create unique index one_student on public.schedules(day,shift_id,student_id) where not cancelled;
create table public.unavailable (
 id uuid primary key default gen_random_uuid(), day date not null, shift_id smallint not null references public.shifts(id), teacher_id uuid not null references public.teachers(id), reason text default '', unique(day,shift_id,teacher_id)
);
create table public.dat_records (
 id uuid primary key default gen_random_uuid(), schedule_id uuid not null references public.schedules(id), student_id uuid not null references public.students(id),
 km numeric(10,2) not null check(km>=0), minutes integer not null check(minutes>=0), teacher_minutes integer not null check(teacher_minutes>=0),
 image_path text not null unique, notes text default '', status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_by uuid not null default auth.uid() references auth.users(id), submitted_at timestamptz not null default now(), reviewed_by uuid references auth.users(id), reviewed_at timestamptz, review_note text
);
create unique index one_live_dat on public.dat_records(schedule_id) where status in ('pending','approved');
create function public.check_schedule() returns trigger language plpgsql set search_path=public as $$
begin
 perform pg_advisory_xact_lock(7811, (new.day-date '2000-01-01')::int);
 if tg_op='UPDATE' then
  if exists(select 1 from dat_records where schedule_id=old.id) then raise exception 'Lịch đã có minh chứng DAT; không được sửa/hủy.'; end if;
  if (new.day,new.shift_id,new.teacher_id,new.vehicle_id,new.student_id,new.created_by,new.created_at,new.id) is distinct from (old.day,old.shift_id,old.teacher_id,old.vehicle_id,old.student_id,old.created_by,old.created_at,old.id) then raise exception 'Hãy hủy lịch cũ và tạo lịch mới.'; end if;
 end if;
 if new.cancelled then return new; end if;
 if not exists(select 1 from teachers where id=new.teacher_id and active) or not exists(select 1 from vehicles where id=new.vehicle_id and active) or not exists(select 1 from students where id=new.student_id and active) then raise exception 'Giáo viên, xe hoặc học viên không hoạt động.'; end if;
 if (select enrolled_on from students where id=new.student_id)>new.day then raise exception 'Học viên chưa nhập học vào ngày này.'; end if;
 if (select transmission from vehicles where id=new.vehicle_id) is distinct from (select transmission from students where id=new.student_id) then raise exception 'Loại hộp số xe không phù hợp với chương trình học.'; end if;
 if exists(select 1 from unavailable where day=new.day and shift_id=new.shift_id and teacher_id=new.teacher_id) then raise exception 'Giáo viên nghỉ ca này.'; end if;
 if (select count(*) from schedules where day=new.day and teacher_id=new.teacher_id and not cancelled and id<>new.id)>=(select max_shifts from teachers where id=new.teacher_id) then raise exception 'Vượt giới hạn ca/ngày của giáo viên.'; end if;
 return new;
end; $$;
create trigger schedule_guard before insert or update on public.schedules for each row execute function public.check_schedule();
create function public.check_unavailable() returns trigger language plpgsql set search_path=public as $$
begin
 perform pg_advisory_xact_lock(7811,(new.day-date '2000-01-01')::int);
 if exists(select 1 from schedules where day=new.day and shift_id=new.shift_id and teacher_id=new.teacher_id and not cancelled) then raise exception 'Giáo viên đã có lịch; hãy hủy lịch trước.'; end if;
 return new;
end; $$;
create trigger unavailable_guard before insert on public.unavailable for each row execute function public.check_unavailable();
create function public.check_dat() returns trigger language plpgsql security definer set search_path='' as $$
declare scheduled public.schedules; duration integer;
begin
 select * into scheduled from public.schedules where id=new.schedule_id for update;
 if not found or scheduled.cancelled or scheduled.student_id<>new.student_id then raise exception 'Lịch không hợp lệ.'; end if;
 if scheduled.day > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'Không thể nộp DAT cho ngày tương lai.'; end if;
 select extract(epoch from (ends-starts))/60 into duration from public.shifts where id=scheduled.shift_id;
 if new.minutes=0 or new.teacher_minutes<new.minutes then raise exception 'Thời lượng DAT phải dương và không vượt giờ công giáo viên.'; end if;
 if new.minutes>duration or new.teacher_minutes>duration then raise exception 'Thời lượng vượt thời gian ca.'; end if;
 if tg_op='INSERT' then
   new.status:='pending'; new.submitted_by:=auth.uid(); new.submitted_at:=now(); new.reviewed_by:=null; new.reviewed_at:=null; new.review_note:=null;
   if split_part(new.image_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='dat-evidence' and name=new.image_path) then raise exception 'Ảnh minh chứng chưa được tải hợp lệ.'; end if;
 else
   if public.staff_role() is distinct from 'admin' then raise exception 'Chỉ Admin được duyệt.'; end if;
   if old.status<>'pending' or new.status not in ('approved','rejected') then raise exception 'Chỉ duyệt bản ghi đang chờ.'; end if;
   if (to_jsonb(new)-array['status','review_note','reviewed_by','reviewed_at']) is distinct from (to_jsonb(old)-array['status','review_note','reviewed_by','reviewed_at']) then raise exception 'Không được sửa dữ liệu minh chứng.'; end if;
   new.reviewed_by:=auth.uid(); new.reviewed_at:=now();
 end if;
 return new;
end; $$;
create trigger dat_guard before insert or update on public.dat_records for each row execute function public.check_dat();
-- Deny anonymous access, even if default grants are enabled.
do $$ declare t text; begin
 foreach t in array array['staff_profiles','programs','students','teachers','vehicles','shifts','schedules','unavailable','dat_records'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  if t<>'staff_profiles' then execute format('create policy staff_read on public.%I for select to authenticated using (public.staff_role() in (''admin'',''ktv''))',t); end if;
 end loop;
end $$;
create policy profile_read on public.staff_profiles for select to authenticated using(id=auth.uid() or public.staff_role()='admin');
grant insert,update on public.programs to authenticated;
create policy program_write on public.programs for all to authenticated using(public.staff_role()='admin') with check(public.staff_role()='admin');
grant insert,update on public.students to authenticated;
create policy student_write on public.students for all to authenticated using(public.staff_role() in ('admin','ktv')) with check(public.staff_role() in ('admin','ktv'));
grant insert,update on public.teachers, public.vehicles to authenticated;
create policy teacher_write on public.teachers for all to authenticated using(public.staff_role()='admin') with check(public.staff_role()='admin');
create policy vehicle_write on public.vehicles for all to authenticated using(public.staff_role()='admin') with check(public.staff_role()='admin');
grant insert,update(cancelled) on public.schedules to authenticated;
create policy schedule_insert on public.schedules for insert to authenticated with check(public.staff_role() in ('admin','ktv') and created_by=auth.uid() and not cancelled);
create policy schedule_cancel on public.schedules for update to authenticated using(public.staff_role() in ('admin','ktv') and not cancelled) with check(public.staff_role() in ('admin','ktv') and cancelled);
grant insert,delete on public.unavailable to authenticated;
create policy unavailable_write on public.unavailable for all to authenticated using(public.staff_role() in ('admin','ktv')) with check(public.staff_role() in ('admin','ktv'));
grant insert,update(status,review_note) on public.dat_records to authenticated;
create policy dat_insert on public.dat_records for insert to authenticated with check(public.staff_role() in ('admin','ktv') and submitted_by=auth.uid() and status='pending');
create policy dat_review on public.dat_records for update to authenticated using(public.staff_role()='admin' and status='pending') with check(public.staff_role()='admin' and status in ('approved','rejected'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('dat-evidence','dat-evidence',false,8388608,array['image/jpeg','image/png','image/webp']);
create policy dat_image_read on storage.objects for select to authenticated using(bucket_id='dat-evidence' and public.staff_role() in ('admin','ktv'));
create policy dat_image_upload on storage.objects for insert to authenticated with check(bucket_id='dat-evidence' and public.staff_role() in ('admin','ktv') and (storage.foldername(name))[1]=auth.uid()::text);
-- Security invoker keeps the underlying RLS active. No mutable counter for DAT.
create view public.student_progress with (security_invoker=true) as
 select s.id as student_id,s.code,s.name,s.program_id,s.program_version,s.license_class,s.transmission,
 s.target_km,s.target_minutes,coalesce(d.km,0) as dat_km,coalesce(d.minutes,0) as dat_minutes,
 greatest(s.target_km-coalesce(d.km,0),0) as remaining_km,
 greatest(s.target_minutes-coalesce(d.minutes,0),0) as remaining_minutes,
 s.yard_km_done,s.target_yard_km,s.yard_minutes_done,s.target_yard_minutes,
 s.cabin_minutes_done,s.target_cabin_minutes,s.theory_minutes_done,s.target_theory_minutes,
 (coalesce(d.km,0)>=s.target_km and coalesce(d.minutes,0)>=s.target_minutes
 and s.yard_km_done>=s.target_yard_km and s.yard_minutes_done>=s.target_yard_minutes
 and s.cabin_minutes_done>=s.target_cabin_minutes and s.theory_minutes_done>=s.target_theory_minutes) as tracked_targets_met
 from public.students s left join (select student_id,sum(km) km,sum(minutes) minutes from public.dat_records where status='approved' group by student_id) d on s.id=d.student_id;
create view public.teacher_attendance with (security_invoker=true) as
 select t.id as teacher_id,t.code,t.name,s.day,count(*) as approved_shifts,
 sum(d.teacher_minutes) as worked_minutes,round(sum(d.teacher_minutes)/60.0,2) as worked_hours
 from public.dat_records d join public.schedules s on s.id=d.schedule_id
 join public.teachers t on t.id=s.teacher_id
 where d.status='approved' and not s.cancelled group by t.id,t.code,t.name,s.day;
revoke all on public.student_progress,public.teacher_attendance from anon,authenticated;
grant select on public.student_progress,public.teacher_attendance to authenticated;
-- Prevent direct RPC use of trigger helpers. They continue to execute as triggers.
revoke all on function public.snapshot_program(),public.check_schedule(),public.check_unavailable(),public.check_dat() from public,anon,authenticated;
commit;
