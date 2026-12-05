\set ON_ERROR_STOP 1
\set V '11111111-1111-7111-8111-111111111111'
\set R '22222222-2222-7222-8222-222222222222'
create or replace function pg_temp.who(u text, e text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claims', json_build_object('sub',u,'email',e)::text, false); $$;
create or replace function pg_temp.states(p uuid) returns text language sql as $$
  select string_agg(key||'='||state||'#'||round, ' ' order by pos) from cascade_step where run_id = p $$;
create or replace function pg_temp.expect_fail(q text, why text) returns text language plpgsql as $$
begin execute q; raise exception 'EXPECTED FAILURE DID NOT HAPPEN: %', why;
exception when others then
  if sqlerrm like 'EXPECTED FAILURE%' then raise; end if;
  return 'ok refused ('||why||'): '||sqlerrm; end $$;
grant execute on all functions in schema pg_temp to authenticated;

set role authenticated;
select pg_temp.who(:'V','vishal@x.in');
select 'local date at +05:30 for 20:00Z = '||cascade_local_date('2026-12-05T20:00:00Z', '+05:30')||', at -04:00 for 02:00Z = '||cascade_local_date('2026-12-05T02:00:00Z', '-04:00');

-- RUN 1: order, then "collect data" every month on the 7th until "hire" is done; report waits on collect.
insert into cascade_run (id, owner, owner_email, title, task_id, tz, created_at, created_at_offset, updated_at, updated_at_offset)
values ('aaaaaaaa-1000-7000-8000-000000000001', :'V', 'vishal@x.in', 'Sensor install', 'bbbbbbbb-1000-7000-8000-000000000001', '+05:30', now(), '+05:30', now(), '+05:30');
insert into cascade_step (id, run_id, key, pos, title, doer_email, waits, box_x, box_y, repeat_unit, repeat_day, repeat_until_step, updated_at, updated_at_offset) values
 ('cccccccc-1000-7000-8000-000000000001','aaaaaaaa-1000-7000-8000-000000000001','s1',1,'Order sensor','',  '[]',40,60,'',0,'', now(),'+05:30'),
 ('cccccccc-1000-7000-8000-000000000002','aaaaaaaa-1000-7000-8000-000000000001','s2',2,'Collect data','raj@x.in','[{"step":"s1","on":"done","bend":[0,-40]}]',260,60,'month',7,'s3', now(),'+05:30'),
 ('cccccccc-1000-7000-8000-000000000003','aaaaaaaa-1000-7000-8000-000000000001','s3',3,'Hire employee','', '[{"step":"s1","on":"done"}]',260,200,'',0,'', now(),'+05:30'),
 ('cccccccc-1000-7000-8000-000000000004','aaaaaaaa-1000-7000-8000-000000000001','s4',4,'Report','',      '[{"step":"s2","on":"done"}]',480,60,'',0,'', now(),'+05:30');
select pg_temp.expect_fail($$insert into cascade_step (id, run_id, key, pos, title, question, answers, repeat_unit, updated_at, updated_at_offset) values ('cccccccc-1000-7000-8000-00000000000f','aaaaaaaa-1000-7000-8000-000000000001','sx',9,'Bad','Ok?','["Yes","No"]','week', now(),'+05:30')$$, 'repeat with a question');
select pg_temp.expect_fail($$update cascade_step set repeat_unit='year' where key='s2' and run_id='aaaaaaaa-1000-7000-8000-000000000001'$$, 'unknown repeat unit');
select cascade_run_start('aaaaaaaa-1000-7000-8000-000000000001', '+05:30');
select 'started: '||pg_temp.states('aaaaaaaa-1000-7000-8000-000000000001');
select cascade_step_done('cccccccc-1000-7000-8000-000000000001','','+05:30');
select 'order done: '||pg_temp.states('aaaaaaaa-1000-7000-8000-000000000001');
with u as (update cascade_step set box_x = 300 where key='s2' and run_id='aaaaaaaa-1000-7000-8000-000000000001' returning 1) select 'box moved on an open step: '||count(*) from u;
select pg_temp.who(:'R','raj@x.in');
select cascade_step_done('cccccccc-1000-7000-8000-000000000002','','+05:30');
select 'raj reports a round, nothing moves: '||(select state from cascade_step where key='s2' and run_id='aaaaaaaa-1000-7000-8000-000000000001');
select pg_temp.expect_fail($$select cascade_step_stop('cccccccc-1000-7000-8000-000000000002','+05:30')$$, 'doer stops a repeat');
select pg_temp.who(:'V','vishal@x.in');
select cascade_step_done('cccccccc-1000-7000-8000-000000000003','','+05:30');
select 'hire done ends repeat, report opens: '||pg_temp.states('aaaaaaaa-1000-7000-8000-000000000001');

-- RUN 2: repeat with no end (manual stop), then a date end via the tick, then cancel of an open step.
insert into cascade_run (id, owner, owner_email, title, task_id, tz, created_at, created_at_offset, updated_at, updated_at_offset)
values ('aaaaaaaa-2000-7000-8000-000000000001', :'V', 'vishal@x.in', 'Weekly', 'bbbbbbbb-2000-7000-8000-000000000001', '+05:30', now(), '+05:30', now(), '+05:30');
insert into cascade_step (id, run_id, key, pos, title, doer_email, waits, repeat_unit, repeat_day, repeat_until, updated_at, updated_at_offset) values
 ('cccccccc-2000-7000-8000-000000000001','aaaaaaaa-2000-7000-8000-000000000001','s1',1,'Weekly check','',  '[]','week',1,null, now(),'+05:30'),
 ('cccccccc-2000-7000-8000-000000000002','aaaaaaaa-2000-7000-8000-000000000001','s2',2,'Daily log','',     '[]','day',0,(now() + interval '1 day')::date, now(),'+05:30'),
 ('cccccccc-2000-7000-8000-000000000003','aaaaaaaa-2000-7000-8000-000000000001','s3',3,'Send installer','raj@x.in','[]','',0,null, now(),'+05:30'),
 ('cccccccc-2000-7000-8000-000000000004','aaaaaaaa-2000-7000-8000-000000000001','s4',4,'After weekly','',  '[{"step":"s1","on":"done"}]','',0,null, now(),'+05:30'),
 ('cccccccc-2000-7000-8000-000000000005','aaaaaaaa-2000-7000-8000-000000000001','s5',5,'After install','',  '[{"step":"s3","on":"done"}]','',0,null, now(),'+05:30');
select cascade_run_start('aaaaaaaa-2000-7000-8000-000000000001', '+05:30');
select 'run 2 started: '||pg_temp.states('aaaaaaaa-2000-7000-8000-000000000001');
select 'tick before the date: '||cascade_flow_tick()||' '||pg_temp.states('aaaaaaaa-2000-7000-8000-000000000001');
select cascade_step_stop('cccccccc-2000-7000-8000-000000000001','+05:30');
select 'weekly stopped: '||pg_temp.states('aaaaaaaa-2000-7000-8000-000000000001');
select pg_temp.expect_fail($$select cascade_step_stop('cccccccc-2000-7000-8000-000000000003','+05:30')$$, 'stop a step that does not repeat');
select pg_temp.expect_fail($$delete from cascade_step where key='s3' and run_id='aaaaaaaa-2000-7000-8000-000000000001'$$, 'delete an open step directly');
with u as (update cascade_step set doer_email='Priya@x.in' where key='s3' and run_id='aaaaaaaa-2000-7000-8000-000000000001' returning doer_email) select 'reassign open step to priya: '||max(doer_email) from u;
select cascade_step_cancel('cccccccc-2000-7000-8000-000000000003','+05:30');
select 'install cancelled: '||pg_temp.states('aaaaaaaa-2000-7000-8000-000000000001');
reset role;
select set_config('cascade.engine','on',false);
update cascade_step set repeat_until = (now() - interval '2 days')::date where key='s2' and run_id='aaaaaaaa-2000-7000-8000-000000000001';
select set_config('cascade.engine','',false);
set role authenticated;
select pg_temp.who(:'V','vishal@x.in');
select 'tick after the date: '||cascade_flow_tick()||' '||pg_temp.states('aaaaaaaa-2000-7000-8000-000000000001');
select 'run 2 state: '||(select state from cascade_run where id='aaaaaaaa-2000-7000-8000-000000000001');
