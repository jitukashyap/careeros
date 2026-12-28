-- Keep references under the job's existing owner policy and deletion lifecycle.
alter table job add column mail text check (length(mail)<=16000 and jsonb_typeof(mail::jsonb)='array');
grant update(mail) on job to career_app;
