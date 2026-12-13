begin;
create table public.weekly_availability (
 id uuid primary key default gen_random_uuid(), week_start date not null check(extract(isodow from week_start)=1),
 teacher_id uuid references public.teachers(id), student_id uuid references public.students(id),
 slots integer[] not null default '{}', note text not null default '', updated_at timestamptz not null default now(),
 check(num_nonnulls(teacher_id,student_id)=1), check(cardinality(slots)<=21 and slots <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20] and array_position(slots,null) is null),
 unique(week_start,teacher_id), unique(week_start,student_id)
);
alter table public.weekly_availability enable row level security;
revoke all on public.weekly_availability from anon,authenticated;
grant select on public.weekly_availability to authenticated;
create policy availability_read on public.weekly_availability for select to authenticated using(public.staff_role() in ('admin','ktv') or (teacher_id is not null and teacher_id=(select p.teacher_id from public.staff_profiles p where p.id=auth.uid() and p.active and p.role='teacher')));
create function public.save_week_availability(p_week date,p_teacher uuid,p_student uuid,p_slots integer[],p_note text default '') returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.staff_role(); local_today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date; next_week date; tid uuid;
begin
 if r is null or r not in ('admin','ktv','teacher') then raise exception 'Không có quyền'; end if;
 if p_week is null or extract(isodow from p_week)<>1 or num_nonnulls(p_teacher,p_student)<>1 or p_slots is null or length(coalesce(p_note,''))>1000 then raise exception 'Dữ liệu không hợp lệ'; end if;
 perform pg_catalog.pg_advisory_xact_lock(91317, p_week-date '2000-01-01');
 if r='teacher' then
  select p.teacher_id into tid from public.staff_profiles p join public.teachers t on t.id=p.teacher_id where p.id=auth.uid() and p.active and t.active;
  next_week:=local_today-(extract(isodow from local_today)::integer-1)+7;
  if tid is null or p_teacher is distinct from tid or p_student is not null or p_week<>next_week or now()>=((p_week-2+time '12:00') at time zone 'Asia/Ho_Chi_Minh') then raise exception 'Không có quyền hoặc đã hết hạn đăng ký'; end if;
 end if;
 if p_teacher is not null then
  insert into public.weekly_availability(week_start,teacher_id,slots,note) values(p_week,p_teacher,p_slots,coalesce(p_note,'')) on conflict(week_start,teacher_id) do update set slots=excluded.slots,note=excluded.note,updated_at=now();
 else
  insert into public.weekly_availability(week_start,student_id,slots,note) values(p_week,p_student,p_slots,coalesce(p_note,'')) on conflict(week_start,student_id) do update set slots=excluded.slots,note=excluded.note,updated_at=now();
 end if;
end; $$;
revoke all on function public.save_week_availability(date,uuid,uuid,integer[],text) from public,anon;
grant execute on function public.save_week_availability(date,uuid,uuid,integer[],text) to authenticated;
create function public.publish_week(p_week date,p_rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare x record; n integer:=0; slot integer;
begin
 if coalesce(public.staff_role(),'') not in ('admin','ktv') then raise exception 'Không có quyền'; end if;
 if p_week is null or extract(isodow from p_week)<>1 or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>63 then raise exception 'Tuần hoặc lịch không hợp lệ'; end if;
 perform pg_catalog.pg_advisory_xact_lock(91317,p_week-date '2000-01-01');
 for x in select * from jsonb_to_recordset(p_rows) as a(day date,shift_id smallint,teacher_id uuid,student_id uuid,vehicle_id uuid) loop
  if x.day is null or x.day not between p_week and p_week+6 or x.day<(now() at time zone 'Asia/Ho_Chi_Minh')::date or x.shift_id is null or x.shift_id not between 1 and 3 then raise exception 'Ca ngoài tuần hoặc đã qua'; end if;
  slot:=(x.day-p_week)*3+x.shift_id-1;
  if not exists(select 1 from public.weekly_availability w where w.week_start=p_week and w.teacher_id=x.teacher_id and slot=any(w.slots)) or not exists(select 1 from public.weekly_availability w where w.week_start=p_week and w.student_id=x.student_id and slot=any(w.slots)) then raise exception 'Lịch rảnh đã thay đổi, hãy tạo lại đề xuất'; end if;
  insert into public.schedules(day,shift_id,teacher_id,student_id,vehicle_id) values(x.day,x.shift_id,x.teacher_id,x.student_id,x.vehicle_id); n:=n+1;
 end loop;
 return n;
end; $$;
revoke all on function public.publish_week(date,jsonb) from public,anon;
grant execute on function public.publish_week(date,jsonb) to authenticated;
commit;
