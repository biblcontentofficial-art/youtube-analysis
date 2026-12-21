-- ═══════════════════════════════════════════════════════════════
-- 팀비블 멤버십 정기결제 (월 490,000원, 소유자 결정 2026-12-21)
--
-- 순서: supabase/migrations/courses.sql 을 먼저 실행한다(teambibl_memberships 표를 거기서 만든다).
--       그다음 이 파일 전체를 Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run.
--       여러 번 실행해도 같은 결과(있는 열·색인·제약은 건너뛴다, 데이터는 지우지 않는다).
-- 읽기·쓰기는 서버(service role)만. RLS 는 courses.sql 에서 켰고 정책은 만들지 않는다.
--
-- 이 파일이 더하는 것
--   customer_key  토스 정기결제 고객 키(카드 등록 때 쓴 값, 다음 달 청구에 같은 값을 써야 한다)
--   created_at · updated_at
--   amount > 0 제약, 결제 크론이 찾는 색인(status, next_billing_at)
--
-- 결제 기록은 따로 표를 만들지 않고 기존 payments 에 plan = 'teambibl' 로 남긴다.
-- 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
--
-- 상태
--   active    자동 결제 중. current_period_end 까지 VOD 열림, next_billing_at(그날 한국 시간 0시)에 크론이 청구
--   past_due  갱신 결제 실패. 3일 동안 매일 다시 청구하고 그동안 VOD 는 열어 둔다. 그래도 안 되면 expired
--   canceled  해지. 다음 청구 없음, current_period_end 까지 VOD 열림
--   expired   끝남(기간 지남·결제 실패·환불). VOD 닫힘
-- ═══════════════════════════════════════════════════════════════

do $$ begin
  if to_regclass('public.teambibl_memberships') is null then
    raise exception 'teambibl_memberships 표가 없습니다. supabase/migrations/courses.sql 을 먼저 실행해 주세요.';
  end if;
end $$;

alter table public.teambibl_memberships add column if not exists customer_key text;
alter table public.teambibl_memberships add column if not exists created_at   timestamptz not null default now();
alter table public.teambibl_memberships add column if not exists updated_at   timestamptz not null default now();

do $$ begin
  alter table public.teambibl_memberships
    add constraint teambibl_memberships_amount_chk check (amount > 0);
exception when duplicate_object then null; end $$;

create index if not exists teambibl_memberships_due_idx
  on public.teambibl_memberships (status, next_billing_at);

-- RLS(courses.sql 과 같음. 이미 켜져 있으면 그대로)
alter table public.teambibl_memberships enable row level security;

-- 확인(읽기만)
-- select m.user_id, p.email, m.status, m.provider, m.amount, m.started_at::date, m.current_period_end, m.next_billing_at, m.fail_count
--   from public.teambibl_memberships m left join public.profiles p on p.id = m.user_id order by m.started_at desc;
-- select user_id, amount, status, order_id, paid_at from public.payments where plan = 'teambibl' order by paid_at desc limit 20;
