-- Run after 001_schema.sql and after creating all three accounts in Authentication > Users.
-- Replace the three sample email values below. Do not enter passwords here.
begin;
do $$
declare
  a1 text := 'admin1@example.com';
  a2 text := 'admin2@example.com';
  k text := 'ktv@example.com';
begin
  if a1=a2 or a1=k or a2=k then raise exception 'Ba email phải khác nhau.'; end if;
  if (select count(*) from auth.users where lower(email) in (lower(a1),lower(a2),lower(k)))<>3 then
    raise exception 'Không tìm thấy đủ 3 tài khoản. Kiểm tra email trong Authentication > Users.';
  end if;
  if (select count(*) from public.staff_profiles)>0 then raise exception 'Đã có hồ sơ nhân sự. Không chạy lại bootstrap.'; end if;
  insert into public.staff_profiles(id,name,role)
  select id,case lower(email) when lower(a1) then 'Việt Hưng' when lower(a2) then 'Hà Vy' else 'KTV' end,
    case when lower(email)=lower(k) then 'ktv' else 'admin' end
  from auth.users where lower(email) in (lower(a1),lower(a2),lower(k));
end $$;
-- Placeholder rows intentionally inactive until the real details are filled.
insert into public.teachers(code,name,active) select 'GV'||lpad(i::text,2,'0'),'Giáo viên '||i,false from generate_series(1,8) i;
insert into public.vehicles(plate,model,active) select 'XE-'||i,'Xe đào tạo '||i,false from generate_series(1,3) i;
commit;
-- Verify in SQL Editor (not in anonymous browser sessions).
select role,count(*) from public.staff_profiles group by role;
select count(*) as teacher_count from public.teachers;
select count(*) as vehicle_count from public.vehicles;
select * from public.shifts order by id;
