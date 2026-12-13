-- DriveTrack v0.4. Apply ONCE after 001, 002, 003. Backup first.
begin;
lock table public.schedules, public.shifts, public.dat_records, public.unavailable in access exclusive mode;
alter table public.schedules add column shift_starts time, add column shift_ends time,
 add column vehicle_transmission text;
-- Preserve existing scheduled hours and the current vehicle type for legacy records.
alter table public.schedules disable trigger schedule_guard;
update public.schedules s set shift_starts=h.starts, shift_ends=h.ends,
 vehicle_transmission=v.transmission from public.shifts h, public.vehicles v
 where h.id=s.shift_id and v.id=s.vehicle_id;
alter table public.schedules enable trigger schedule_guard;
alter table public.schedules alter column shift_starts set not null,
 alter column shift_ends set not null, alter column vehicle_transmission set not null,
 add check (shift_starts < shift_ends), add check(vehicle_transmission in ('manual','automatic'));
update public.shifts set starts=case id when 1 then time '07:00' when 2 then time '12:00' else time '18:00' end,
 ends=case id when 1 then time '12:00' when 2 then time '18:00' else time '24:00' end;
alter table public.dat_records add column evidence_sha256 text check(evidence_sha256 ~ '^[0-9a-f]{64}$'),
 add column counts_for_dat boolean not null default true;
-- Previously approved records are preserved; old hashes are unknown.
create unique index one_live_evidence_hash on public.dat_records(evidence_sha256)
 where status in ('pending','approved') and evidence_sha256 is not null;
-- Only Admin may decide whether a cross-transmission session counts.
grant update(counts_for_dat) on public.dat_records to authenticated;
create or replace function public.check_schedule() returns trigger language plpgsql set search_path=public as $$
declare st time; en time; vt text;
begin
 perform pg_advisory_xact_lock(7811, (new.day-date '2000-01-01')::int);
 if tg_op='UPDATE' then
  if exists(select 1 from dat_records where schedule_id=old.id) then raise exception 'Lịch đã có minh chứng DAT; không được sửa/hủy.'; end if;
  if (new.day,new.shift_id,new.teacher_id,new.vehicle_id,new.student_id,new.created_by,new.created_at,new.id) is distinct from (old.day,old.shift_id,old.teacher_id,old.vehicle_id,old.student_id,old.created_by,old.created_at,old.id) then raise exception 'Hãy hủy lịch cũ và tạo lịch mới.'; end if;
 end if;
 if tg_op='UPDATE' then
  if (new.shift_starts,new.shift_ends,new.vehicle_transmission) is distinct from (old.shift_starts,old.shift_ends,old.vehicle_transmission) then raise exception 'Không được sửa giờ ca đã lưu.'; end if;
 end if;
 if new.cancelled then return new; end if;
 select starts,ends into st,en from public.shifts where id=new.shift_id;
 select transmission into vt from public.vehicles where id=new.vehicle_id;
 new.shift_starts:=st; new.shift_ends:=en; new.vehicle_transmission:=vt;
 if not exists(select 1 from teachers where id=new.teacher_id and active) or not exists(select 1 from vehicles where id=new.vehicle_id and active) or not exists(select 1 from students where id=new.student_id and active) then raise exception 'Giáo viên, xe hoặc học viên không hoạt động.'; end if;
 if (select enrolled_on from students where id=new.student_id)>new.day then raise exception 'Học viên chưa nhập học vào ngày này.'; end if;
 if vt='manual' and (select transmission from students where id=new.student_id)='automatic' then raise exception 'Loại hộp số xe không phù hợp với chương trình học.'; end if;
 if exists(select 1 from schedules s where s.day=new.day and not s.cancelled and s.id<>new.id
   and s.shift_starts<en and st<s.shift_ends and (s.teacher_id=new.teacher_id or s.vehicle_id=new.vehicle_id or s.student_id=new.student_id)) then raise exception 'Trùng thời gian thực tế của lịch đã lưu.'; end if;
 if exists(select 1 from unavailable u join shifts h on h.id=u.shift_id where u.day=new.day and u.teacher_id=new.teacher_id and (u.shift_id=new.shift_id or (h.starts<en and st<h.ends))) then raise exception 'Giáo viên nghỉ ca này.'; end if;
 if (select count(*) from schedules where day=new.day and teacher_id=new.teacher_id and not cancelled and id<>new.id)>=(select max_shifts from teachers where id=new.teacher_id) then raise exception 'Vượt giới hạn ca/ngày của giáo viên.'; end if;
 return new;
end; $$;
create or replace function public.check_unavailable() returns trigger language plpgsql set search_path=public as $$
begin
 perform pg_advisory_xact_lock(7811,(new.day-date '2000-01-01')::int);
 if exists(select 1 from schedules s join shifts h on h.id=new.shift_id where s.day=new.day and s.teacher_id=new.teacher_id and not s.cancelled and (s.shift_id=new.shift_id or (s.shift_starts<h.ends and h.starts<s.shift_ends))) then raise exception 'Giáo viên đã có lịch; hãy hủy lịch trước.'; end if;
 return new;
end; $$;
create or replace function public.check_dat() returns trigger language plpgsql security definer set search_path='' as $$
declare scheduled public.schedules; duration integer; cross_type boolean;
begin
 select * into scheduled from public.schedules where id=new.schedule_id for update;
 if not found or scheduled.cancelled or scheduled.student_id<>new.student_id then raise exception 'Lịch không hợp lệ.'; end if;
 if scheduled.day > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'Không thể nộp DAT cho ngày tương lai.'; end if;
 duration:=extract(epoch from (scheduled.shift_ends-scheduled.shift_starts))/60;
 select (transmission='manual' and scheduled.vehicle_transmission='automatic') into cross_type from public.students where id=scheduled.student_id;
 if (now() at time zone 'Asia/Ho_Chi_Minh') < (scheduled.day+scheduled.shift_starts) then raise exception 'Ca chưa bắt đầu.'; end if;
 if new.minutes=0 or new.teacher_minutes<new.minutes then raise exception 'Thời lượng DAT phải dương và không vượt giờ công giáo viên.'; end if;
 if new.minutes>duration or new.teacher_minutes>duration then raise exception 'Thời lượng vượt thời gian ca.'; end if;
 if tg_op='INSERT' then
   if new.evidence_sha256 is null then raise exception 'Thiếu mã kiểm tra ảnh.'; end if;
   new.counts_for_dat:=not cross_type;
   new.status:='pending'; new.submitted_by:=auth.uid(); new.submitted_at:=now(); new.reviewed_by:=null; new.reviewed_at:=null; new.review_note:=null;
   if split_part(new.image_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='dat-evidence' and name=new.image_path) then raise exception 'Ảnh minh chứng chưa được tải hợp lệ.'; end if;
 else
   if public.staff_role() is distinct from 'admin' then raise exception 'Chỉ Admin được duyệt.'; end if;
   if old.status<>'pending' or new.status not in ('approved','rejected') then raise exception 'Chỉ duyệt bản ghi đang chờ.'; end if;
   if (to_jsonb(new)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) is distinct from (to_jsonb(old)-array['status','review_note','reviewed_by','reviewed_at','counts_for_dat']) then raise exception 'Không được sửa dữ liệu minh chứng.'; end if;
   if new.status='rejected' then new.counts_for_dat:=false; end if;
   if new.status='approved' and cross_type and new.counts_for_dat and nullif(btrim(new.review_note),'') is null then raise exception 'Ghi căn cứ công nhận DAT khác hộp số.'; end if;
   if new.status='rejected' and nullif(btrim(new.review_note),'') is null then raise exception 'Nhập lý do từ chối.'; end if;
   new.reviewed_by:=auth.uid(); new.reviewed_at:=now();
 end if;
 return new;
end; $$;
create or replace view public.student_progress with (security_invoker=true) as
 select s.id as student_id,s.code,s.name,s.program_id,s.program_version,s.license_class,s.transmission,
 s.target_km,s.target_minutes,coalesce(d.km,0) as dat_km,coalesce(d.minutes,0) as dat_minutes,
 greatest(s.target_km-coalesce(d.km,0),0) as remaining_km,
 greatest(s.target_minutes-coalesce(d.minutes,0),0) as remaining_minutes,
 s.yard_km_done,s.target_yard_km,s.yard_minutes_done,s.target_yard_minutes,
 s.cabin_minutes_done,s.target_cabin_minutes,s.theory_minutes_done,s.target_theory_minutes,
 (coalesce(d.km,0)>=s.target_km and coalesce(d.minutes,0)>=s.target_minutes
 and s.yard_km_done>=s.target_yard_km and s.yard_minutes_done>=s.target_yard_minutes
 and s.cabin_minutes_done>=s.target_cabin_minutes and s.theory_minutes_done>=s.target_theory_minutes) as tracked_targets_met
 from public.students s left join (select student_id,sum(km) km,sum(minutes) minutes from public.dat_records where status='approved' and counts_for_dat group by student_id) d on s.id=d.student_id;
commit;
select * from public.shifts order by id;
