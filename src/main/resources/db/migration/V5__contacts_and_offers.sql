alter table job add column contact varchar(240) not null default '',
                add column referral varchar(240) not null default '',
                add column offer varchar(1200) not null default '',
                add column deadline varchar(10) not null default '';
grant update(contact,referral,offer,deadline) on job to career_app;
