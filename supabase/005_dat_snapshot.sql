-- Apply once after migration 004. Back up first.
begin;
alter table public.dat_records
 add column cumulative_km numeric(10,2) check(cumulative_km>=0),
 add column cumulative_minutes integer check(cumulative_minutes>=0),
 add column work_started_at timestamptz,
 add column work_ended_at timestamptz;
drop index if exists public.one_live_evidence_hash;
-- Keep one live record per scheduled car slot (prevents accidental duplicate totals).
drop policy dat_insert on public.dat_records;
create policy dat_insert on public.dat_records for insert to authenticated with check(public.staff_role() in ('admin','ktv') and submitted_by=auth.uid() and status='approved');
create or replace function public.check_dat() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.schedules; lo timestamptz; hi timestamptz;
begin
 if tg_op='UPDATE' then
  -- Allow only resolution of historical pending records from v0.4.
  if public.staff_role() is distinct from 'admin' or old.status<>'pending' or new.status not in ('approved','rejected') then raise exception 'Bản ghi đã chốt.'; end if;
  if (to_jsonb(new)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) is distinct from (to_jsonb(old)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) then raise exception 'Không sửa số liệu cũ.'; end if;
  new.reviewed_by:=auth.uid(); new.reviewed_at:=now(); if new.status='rejected' then new.counts_for_dat:=false; end if;
  return new;
 end if;
 if coalesce(public.staff_role(),'') not in ('admin','ktv') then raise exception 'Không có quyền.'; end if;
 select * into s from public.schedules where id=new.schedule_id for update;
 if not found or s.cancelled or s.student_id<>new.student_id then raise exception 'Lịch không hợp lệ.'; end if;
 lo:=(s.day+s.shift_starts) at time zone 'Asia/Ho_Chi_Minh';
 hi:=(s.day+s.shift_ends) at time zone 'Asia/Ho_Chi_Minh';
 if new.work_started_at is null or new.work_ended_at is null or new.work_started_at<lo or new.work_ended_at>hi or new.work_ended_at<=new.work_started_at or new.work_ended_at>now() then raise exception 'Giờ công phải nằm trong ca đã diễn ra.'; end if;
 new.teacher_minutes:=round(extract(epoch from (new.work_ended_at-new.work_started_at))/60)::int;
 if new.teacher_minutes<=0 or new.minutes>new.teacher_minutes or new.cumulative_km is null or new.cumulative_minutes is null or new.cumulative_km<new.km or new.cumulative_minutes<new.minutes then raise exception 'Số liệu DAT không hợp lệ.'; end if;
 new.status:='approved';new.counts_for_dat:=true;new.evidence_sha256:=null;
 new.submitted_by:=auth.uid();new.submitted_at:=now();new.reviewed_by:=null;new.reviewed_at:=null;new.review_note:=null;
 if split_part(new.image_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='dat-evidence' and name=new.image_path) then raise exception 'Thiếu ảnh DAT.'; end if;
 return new;
end; $$;
-- Latest cumulative reading wins by actual session end, not upload order. If no snapshot yet, use legacy totals.
create or replace view public.student_progress with (security_invoker=true) as
 select s.id as student_id,s.code,s.name,s.program_id,s.program_version,s.license_class,s.transmission,
 s.target_km,s.target_minutes,coalesce(n.cumulative_km,d.km,0) as dat_km,coalesce(n.cumulative_minutes::bigint,d.minutes,0) as dat_minutes,
 greatest(s.target_km-coalesce(n.cumulative_km,d.km,0),0) as remaining_km,
 greatest(s.target_minutes-coalesce(n.cumulative_minutes::bigint,d.minutes,0),0) as remaining_minutes,
 s.yard_km_done,s.target_yard_km,s.yard_minutes_done,s.target_yard_minutes,
 s.cabin_minutes_done,s.target_cabin_minutes,s.theory_minutes_done,s.target_theory_minutes,
 (coalesce(n.cumulative_km,d.km,0)>=s.target_km and coalesce(n.cumulative_minutes::bigint,d.minutes,0)>=s.target_minutes
 and s.yard_km_done>=s.target_yard_km and s.yard_minutes_done>=s.target_yard_minutes
 and s.cabin_minutes_done>=s.target_cabin_minutes and s.theory_minutes_done>=s.target_theory_minutes) as tracked_targets_met
 from public.students s
 left join lateral (select cumulative_km,cumulative_minutes from public.dat_records where student_id=s.id and status='approved' and cumulative_km is not null order by work_ended_at desc, submitted_at desc,id desc limit 1) n on true
 left join lateral (select sum(km) km,sum(minutes) minutes from public.dat_records where student_id=s.id and status='approved' and counts_for_dat and cumulative_km is null) d on true;
commit;
