-- Migrate as a dedicated owner. The application connects as career_app.
create table member (
 owner uuid primary key default gen_random_uuid(),
 issuer text not null, subject text not null, email text,
 unique(issuer,subject)
);
create table resume (
 owner uuid references member on delete cascade, id uuid, name text not null,
 content bytea not null check(octet_length(content) between 5 and 3145728),
 created timestamptz not null default now(), primary key(owner,id)
);
create table job (
 owner uuid references member on delete cascade, id uuid, version int not null default 1,
 company text not null, title text not null, location text not null, mode text not null,
 salary text not null, url text not null, notes text not null, description text not null,
 stage text not null check(stage in ('Saved','Applied','Interview','Offer','Closed')),
 applied date, resume uuid, archived boolean not null default false,
 created timestamptz not null default now(), updated timestamptz not null default now(),
 primary key(owner,id), foreign key(owner,resume) references resume(owner,id) deferrable initially deferred
);
create table timeline (
 owner uuid, job uuid, version int, stage text not null, at timestamptz not null default now(),
 primary key(owner,job,version),foreign key(owner,job) references job on delete cascade
);
-- Single file per submitted attempt. The presence of a row is the seal.
create table submission (
 owner uuid, job uuid, resume uuid not null, snapshot jsonb not null, recorded timestamptz not null default now(),
 primary key(owner,job),foreign key(owner,job) references job on delete cascade,
 foreign key(owner,resume) references resume deferrable initially deferred
);
create table reminder (
 owner uuid, id uuid, job uuid not null, version int not null default 1,
 title text not null, due timestamptz not null, done boolean not null default false,
 delivery text not null default 'pending' check(delivery in ('pending','claimed','sent','uncertain')),
 primary key(owner,id), foreign key(owner,job) references job on delete cascade
);
create index due_soon on reminder(due) where not done and delivery='pending';
create index by_job on reminder(owner,job);
create table receipt (
 owner uuid references member on delete cascade, intent uuid, digest text not null,
 created timestamptz default now(),primary key(owner,intent)
);
create function version_job() returns trigger language plpgsql as $$
begin
 if old.resume is not null and new.resume is distinct from old.resume then
   raise exception 'Submitted version is fixed' using errcode='23514';
 end if;
 new.version:=old.version+1;
 new.updated:=clock_timestamp();
 return new;
end $$;
create trigger job_guard before update on job for each row execute function version_job();
create function record_job() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if tg_op='INSERT' or new.stage is distinct from old.stage then
   insert into public.timeline(owner,job,version,stage) values(new.owner,new.id,new.version,new.stage);
 end if;
 if new.resume is not null and (tg_op='INSERT' or old.resume is null) then
   insert into public.submission(owner,job,resume,snapshot) values(new.owner,new.id,new.resume,to_jsonb(new)-'owner');
 end if;
 if new.archived or new.stage='Closed' then
   update public.reminder set done=true,version=version+1 where owner=new.owner and job=new.id and not done;
 end if;
 return new;
end $$;
create trigger job_history after insert or update on job for each row execute function record_job();
-- The account directory is never exposed. Lookups require the authenticated issuer/subject.
create function resolve_member(i text,s text,e text,provision boolean) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result uuid;
begin
 if provision then
  insert into public.member(issuer,subject,email) values(i,s,e)
  on conflict(issuer,subject) do update set email=excluded.email returning owner into result;
 else
  select owner into result from public.member where issuer=i and subject=s;
 end if;
 return result;
end $$;
revoke all on function resolve_member from public;
grant execute on function resolve_member to career_app;
alter table member enable row level security;
create policy self on member to career_app using(owner=nullif(current_setting('app.owner',true),'')::uuid);
grant select(owner),delete on member to career_app;
do $$
declare t text;
begin
 foreach t in array array['job','timeline','submission','resume','reminder','receipt'] loop
  execute format('alter table %I enable row level security',t);
  execute format('create policy self on %I to career_app using(owner=nullif(current_setting(''app.owner'',true),'''')::uuid)',t);
  execute format('grant select on %I to career_app',t);
 end loop;
end $$;
grant insert,delete on job,resume,reminder to career_app;
grant insert on receipt to career_app;
grant update(company,title,location,mode,salary,url,notes,description,stage,applied,resume,archived) on job to career_app;
grant update(title,due,job,done,version,delivery) on reminder to career_app;
-- Only a due notification's reference and verified destination leave the scheduler.
create function claim_mail() returns table(w uuid,r uuid,v int,destination text)
language sql security definer set search_path=pg_catalog,public as $$
 with batch as (
  select m.owner,m.id,a.email from public.reminder m join public.member a on a.owner=m.owner
  where m.delivery='pending' and not m.done and m.due<=now() and a.email is not null
  order by m.due limit 1 for update of m skip locked
 )
 update public.reminder x set delivery='claimed' from batch b
 where x.owner=b.owner and x.id=b.id returning x.owner,x.id,x.version,b.email
$$;
revoke all on function claim_mail from public;
grant execute on function claim_mail to career_app;
