alter table job add column practice text check (length(practice)<=24000 and jsonb_typeof(practice::jsonb)='object');
grant update(practice) on job to career_app;
