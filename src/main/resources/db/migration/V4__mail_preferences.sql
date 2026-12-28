alter table member add column mail_from timestamptz;
grant select(mail_from),update(mail_from) on member to career_app;
create policy update_preferences on member for update to career_app
 using(owner=nullif(current_setting('app.owner',true),'')::uuid)
 with check(owner=nullif(current_setting('app.owner',true),'')::uuid);
create or replace function claim_mail() returns table(w uuid,r uuid,v int,destination text)
language sql security definer set search_path=pg_catalog,public as $$
 with batch as (
  select m.owner,m.id,a.email from public.reminder m join public.member a on a.owner=m.owner
  where m.delivery='pending' and not m.done and m.due<=now() and a.email is not null and m.due>=a.mail_from
  order by m.due limit 1 for update of m skip locked
 )
 update public.reminder x set delivery='claimed' from batch b
 where x.owner=b.owner and x.id=b.id returning x.owner,x.id,x.version,b.email
$$;
