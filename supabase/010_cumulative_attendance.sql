begin;
create or replace function public.check_dat() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.schedules; lo timestamptz; hi timestamptz; b public.dat_before;
begin
 if tg_op='UPDATE' then
  -- Allow only resolution of historical pending records from v0.4.
  if public.staff_role() is distinct from 'admin' or old.status<>'pending' or new.status not in ('approved','rejected') then raise exception 'Bản ghi đã chốt.'; end if;
  if (to_jsonb(new)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) is distinct from (to_jsonb(old)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) then raise exception 'Không sửa số liệu cũ.'; end if;
  new.reviewed_by:=auth.uid(); new.reviewed_at:=now(); if new.status='rejected' then new.counts_for_dat:=false; end if;
  return new;
 end if;
 if public.staff_role()='teacher' then
  s:=public.dat_own_schedule(new.schedule_id);
  select * into b from public.dat_before where schedule_id=s.id and submitted_by=auth.uid();
  if not found or new.student_id<>s.student_id or new.before_image_path is distinct from b.image_path or new.work_started_at is distinct from b.captured_at then raise exception 'Thiếu dữ liệu ảnh trước.'; end if;
  if new.work_ended_at is null or new.work_ended_at<=b.captured_at or new.work_ended_at>now() or new.work_ended_at>((s.day+s.shift_ends) at time zone 'Asia/Ho_Chi_Minh') then raise exception 'Giờ ảnh sau không thuộc ca.'; end if;
  new.driving_seconds:=(new.cumulative_minutes-b.total_minutes)*60;
  if new.driving_seconds is null or new.driving_seconds<=0 or new.driving_seconds>extract(epoch from new.work_ended_at-b.captured_at)+59 or new.cumulative_km is null or new.cumulative_km<=b.total_km or new.cumulative_minutes is null or new.cumulative_minutes<=b.total_minutes then raise exception 'Số liệu ảnh sau không hợp lệ.'; end if;
  new.km:=new.cumulative_km-b.total_km; new.minutes:=new.cumulative_minutes-b.total_minutes; new.teacher_minutes:=round(new.driving_seconds/60.0)::int;
  new.status:='approved';new.counts_for_dat:=true;new.evidence_sha256:=null;new.submitted_by:=auth.uid();new.submitted_at:=now();new.reviewed_by:=null;new.reviewed_at:=null;new.review_note:=null;
  if new.image_path=b.image_path or split_part(new.image_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='dat-evidence' and name=new.image_path) then raise exception 'Thiếu ảnh sau.'; end if;
  return new;
 end if;
 if coalesce(public.staff_role(),'') not in ('admin','ktv') then raise exception 'Không có quyền.'; end if;
 select * into s from public.schedules where id=new.schedule_id for update;
 if not found or s.cancelled or s.student_id<>new.student_id then raise exception 'Lịch không hợp lệ.'; end if;
 if exists(select 1 from public.dat_before where schedule_id=s.id) then raise exception 'Ca đã có ảnh trước; hoàn tất bằng cổng giáo viên.'; end if;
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
create or replace function public.finish_dat_pair(p_id uuid,p_name text,p_path text,p_at timestamptz,p_seconds integer,p_km numeric,p_minutes integer) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.schedules; b public.dat_before; expected text; rid uuid;
begin
 s:=public.dat_own_schedule(p_id);
 select * into b from public.dat_before where schedule_id=p_id and submitted_by=auth.uid();
 if not found then raise exception 'Chưa lưu ảnh trước.'; end if;
 select name into expected from public.students where id=s.student_id;
 if lower(regexp_replace(trim(coalesce(p_name,'')),'\s+',' ','g'))<>lower(regexp_replace(trim(expected),'\s+',' ','g')) then raise exception 'Tên học viên không khớp lịch.'; end if;
 insert into public.dat_records(schedule_id,student_id,km,minutes,teacher_minutes,image_path,before_image_path,work_started_at,work_ended_at,driving_seconds,cumulative_km,cumulative_minutes)
 values(s.id,s.student_id,0,0,0,p_path,b.image_path,b.captured_at,p_at,(p_minutes-b.total_minutes)*60,p_km,p_minutes) returning id into rid;
 return rid;
end; $$;
commit;
