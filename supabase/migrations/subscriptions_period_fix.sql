-- ═══════════════════════════════════════════════════════════════
-- 구독 period 칼럼 누락 복구 (2026-11-19)
--
-- 원인: 2026-04-24 커밋(3e44ad9)부터 upsertSubscription 이 subscriptions.period 칼럼에 쓰는데,
--       DB 에 칼럼을 추가하지 않아 그 뒤 모든 정기결제 가입의 구독 저장이 실패했다(에러를 로그만 남기고 넘김).
--       그래서 4월 말 이후 결제자는 subscriptions 행이 없다 → 갱신 결제·해지·만료 처리가 되지 않는다.
--       결제(payments)와 플랜(profiles.plan)은 정상 저장돼 있다.
-- 또 토스 빌링 첫 결제의 payments.amount 에 실제 청구액 대신 월 금액이 적혔다(연간 468,000 → 39,000).
--
-- 이 SQL 이 하는 일 (여러 번 실행해도 같은 결과)
--  1. subscriptions.period 칼럼 추가(monthly | yearly, 기본 yearly)
--  2. 구독 행이 없는 성공 결제자에게 구독 행을 채운다(가장 최근 성공 결제 기준)
--     - period: 결제 주문명에 '(월간)' 이 있으면 monthly, 아니면 yearly
--     - 다음 결제일: 결제일 + 1달 / + 12달
--     - 상태: 다음 결제일이 지났으면 expired(갱신 결제가 한 번도 안 됨), 아니면 active. profiles.plan 은 바꾸지 않는다
--     - billing_key 는 저장된 적이 없어 비워 둔다 → 매일 결제 크론은 billing_key 없는 행을 건너뛴다(자동 재청구 없음)
--  3. payments.amount 를 토스 원본(raw.totalAmount)의 실제 청구액으로 바로잡는다
--
-- 적용: 소유자가 Supabase SQL Editor 에서 실행
-- ═══════════════════════════════════════════════════════════════

-- 1
alter table public.subscriptions
  add column if not exists period text not null default 'yearly';

do $$ begin
  alter table public.subscriptions
    add constraint subscriptions_period_check check (period in ('monthly', 'yearly'));
exception when duplicate_object then null; end $$;

-- 2
insert into public.subscriptions (user_id, plan, period, billing_key, customer_key, status, started_at, next_billing_at, updated_at)
select distinct on (p.user_id)
  p.user_id,
  p.plan,
  case when coalesce(p.raw->>'orderName', '') like '%(월간)%' then 'monthly' else 'yearly' end,
  null,
  p.user_id,
  -- 다음 결제일이 이미 지난 행(월간 가입 후 갱신 결제가 한 번도 안 된 경우)은 expired 로 남긴다. 플랜(profiles)은 건드리지 않는다
  case when (case when coalesce(p.raw->>'orderName', '') like '%(월간)%'
                  then p.paid_at + interval '1 month'
                  else p.paid_at + interval '12 months' end) < now()
       then 'expired' else 'active' end,
  p.paid_at,
  case when coalesce(p.raw->>'orderName', '') like '%(월간)%'
       then p.paid_at + interval '1 month'
       else p.paid_at + interval '12 months' end,
  now()
from public.payments p
where p.status = 'success'
  and p.plan in ('starter', 'pro', 'business')
  and not exists (select 1 from public.subscriptions s where s.user_id = p.user_id)
order by p.user_id, p.paid_at desc
on conflict (user_id) do nothing;

-- 3
update public.payments
set amount = (raw->>'totalAmount')::int
where raw ? 'totalAmount'
  and (raw->>'totalAmount') ~ '^[0-9]+$'
  and amount <> (raw->>'totalAmount')::int;

-- 확인(읽기만)
-- select s.user_id, pr.email, s.plan, s.period, s.status, s.started_at::date, s.next_billing_at::date, s.billing_key is not null as has_key
--   from public.subscriptions s left join public.profiles pr on pr.id::text = s.user_id order by s.started_at desc;
