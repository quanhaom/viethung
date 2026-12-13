-- Run after 005. Updates display names only. Safe to rerun.
-- For customized profile names, use the actual email lookup in the README instead.
begin;
update public.staff_profiles set name='Việt Hưng' where role='admin' and name='Admin 1';
update public.staff_profiles set name='Hà Vy' where role='admin' and name='Admin 2';
commit;
select p.name,p.role,u.email from public.staff_profiles p join auth.users u on u.id=p.id order by p.role,p.name;
