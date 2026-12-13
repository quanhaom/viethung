-- Apply after step 2 schema, not instead of it. Safe to re-run.
begin;
-- Atomic reschedule: if new insert fails, cancellation is rolled back too.
create or replace function public.replace_schedule(old_id uuid, new_day date, new_shift_id smallint, new_teacher_id uuid, new_vehicle_id uuid, new_student_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare old_day date; new_id uuid;
begin
  if coalesce(public.staff_role(),'') not in ('admin','ktv') then raise exception 'Không có quyền đổi lịch.'; end if;
  select day into old_day from public.schedules where id=old_id and not cancelled;
  if not found then raise exception 'Lịch cũ không còn hiệu lực.'; end if;
  -- Match existing day-lock scheme; acquire in deterministic order.
  perform pg_advisory_xact_lock(7811,(least(old_day,new_day)-date '2000-01-01')::int);
  perform pg_advisory_xact_lock(7811,(greatest(old_day,new_day)-date '2000-01-01')::int);
  update public.schedules set cancelled=true where id=old_id and not cancelled;
  if not found then raise exception 'Lịch cũ không còn hiệu lực.'; end if;
  insert into public.schedules(day,shift_id,teacher_id,vehicle_id,student_id)
  values(new_day,new_shift_id,new_teacher_id,new_vehicle_id,new_student_id) returning id into new_id;
  return new_id;
end; $$;
revoke all on function public.replace_schedule(uuid,date,smallint,uuid,uuid,uuid) from public,anon;
grant execute on function public.replace_schedule(uuid,date,smallint,uuid,uuid,uuid) to authenticated;
commit;
