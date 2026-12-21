-- ═══════════════════════════════════════════════════════════════
-- 강의실 (팀비블 VOD 91강, 소유자 요청 2026-12-21: 라이브클래스에서 bibllab.com 으로 옮김)
--
-- 적용: 소유자가 Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여 넣고 Run 한다.
--       여러 번 실행해도 같은 결과(표·색인·제약은 있으면 건너뛴다, 데이터는 지우지 않는다).
-- 읽기·쓰기는 서버(service role)만. RLS 를 켜고 정책은 만들지 않는다(anon·authenticated 는 막힘).
-- 영상 ID 는 이 파일·저장소에 넣지 않는다(저장소가 공개). 강의 목록·영상 ID 는
-- scripts/courses/import-lessons.mjs 가 로컬 파일을 읽어 DB 에 넣는다.
--
-- VOD 열람 조건(src/lib/courseAccess.ts):
--   (가) course_enrollments 에 만료 안 된 active 행(라이브클래스 기존 수강생·관리자 등록), 또는
--   (나) teambibl_memberships 가 active·canceled 이고 current_period_end 가 아직 안 지남(월 490,000원 멤버십).
-- teambibl_memberships 는 결제 쪽(teambibl_membership.sql)과 같은 열이다. 결제 쪽 표가 먼저 있으면 만들기는 건너뛴다.
-- ═══════════════════════════════════════════════════════════════

-- ── 강의 ────────────────────────────────────────────────────────
create table if not exists public.courses (
  slug        text primary key,
  title       text not null,
  price       int,                               -- 쓰지 않음(팀비블은 월 멤버십, 2026-12-21)
  access_days int,                               -- null = 평생
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── 주차 ────────────────────────────────────────────────────────
create table if not exists public.course_sections (
  id          uuid primary key default gen_random_uuid(),
  course_slug text not null references public.courses(slug) on delete cascade,
  week_no     int  not null,
  title       text not null,                     -- 'N주차'
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  unique (course_slug, week_no)
);

-- ── 강의(차시) ──────────────────────────────────────────────────
create table if not exists public.course_lessons (
  id               uuid primary key default gen_random_uuid(),
  section_id       uuid not null references public.course_sections(id) on delete cascade,
  course_slug      text not null references public.courses(slug) on delete cascade,
  lesson_no        int  not null,                -- 강의 번호(1~91), 주소 /classroom/{slug}/{lesson_no}
  sort             int  not null default 0,      -- 주차 안 순서
  title            text not null,
  youtube_video_id text,                         -- 일부공개 영상 ID. 권한 확인 뒤에만 화면에 내려간다
  duration_sec     int,
  is_preview       boolean not null default false, -- true 면 로그인한 누구나 재생(미리보기)
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (course_slug, lesson_no)
);

create index if not exists course_lessons_section_sort_idx on public.course_lessons (section_id, sort);

-- ── 수강 등록 ───────────────────────────────────────────────────
create table if not exists public.course_enrollments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,                     -- auth.users.id (= profiles.id)
  course_slug text not null references public.courses(slug) on delete cascade,
  status      text not null default 'active',   -- active | refunded | revoked
  starts_at   timestamptz not null default now(),
  expires_at  timestamptz,                       -- null = 기한 없음
  source      text not null default 'admin',    -- toss | admin | liveklass
  order_id    text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, course_slug)
);

do $$ begin
  alter table public.course_enrollments
    add constraint course_enrollments_status_chk check (status in ('active', 'refunded', 'revoked'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.course_enrollments
    add constraint course_enrollments_source_chk check (source in ('toss', 'admin', 'liveklass'));
exception when duplicate_object then null; end $$;

create index if not exists course_enrollments_course_idx on public.course_enrollments (course_slug, status);

-- ── 사전 등록(아직 가입하지 않은 이메일) ────────────────────────
-- 같은 이메일로 처음 로그인하면 courseAccess 가 course_enrollments 로 옮기고 claimed_at 을 채운다.
create table if not exists public.course_pending_enrollments (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,                 -- 소문자로 저장
  course_slug     text not null references public.courses(slug) on delete cascade,
  source          text not null default 'admin', -- admin | liveklass
  expires_at      timestamptz,
  note            text,
  created_at      timestamptz not null default now(),
  claimed_at      timestamptz,
  claimed_user_id uuid,
  unique (email, course_slug)
);

do $$ begin
  alter table public.course_pending_enrollments
    add constraint course_pending_email_lower_chk check (email = lower(email));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.course_pending_enrollments
    add constraint course_pending_source_chk check (source in ('admin', 'liveklass'));
exception when duplicate_object then null; end $$;

create index if not exists course_pending_open_idx
  on public.course_pending_enrollments (email) where claimed_at is null;

-- ── 진도 ────────────────────────────────────────────────────────
create table if not exists public.lesson_progress (
  user_id           uuid not null,
  lesson_id         uuid not null references public.course_lessons(id) on delete cascade,
  completed_at      timestamptz,
  last_position_sec int  not null default 0,
  updated_at        timestamptz not null default now(),   -- 마지막으로 연 때(이어서 보기)
  primary key (user_id, lesson_id)
);

create index if not exists lesson_progress_user_updated_idx on public.lesson_progress (user_id, updated_at desc);

-- ── 팀비블 멤버십(월 490,000원 정기결제, 결제는 teambibl-payment-dev 가 만든다) ──
-- 열은 결제 쪽 정의와 같다. 강의실은 status·current_period_end 만 읽는다.
create table if not exists public.teambibl_memberships (
  user_id            uuid not null unique,
  status             text not null default 'active',  -- active | past_due | canceled | expired
  amount             int  not null default 490000,
  billing_key        text,
  provider           text,                             -- toss | portone
  started_at         timestamptz not null default now(),
  current_period_end timestamptz,
  next_billing_at    timestamptz,
  canceled_at        timestamptz,
  fail_count         int  not null default 0
);

do $$ begin
  alter table public.teambibl_memberships
    add constraint teambibl_memberships_status_chk check (status in ('active', 'past_due', 'canceled', 'expired'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.teambibl_memberships
    add constraint teambibl_memberships_provider_chk check (provider is null or provider in ('toss', 'portone'));
exception when duplicate_object then null; end $$;

-- ── RLS: 켜고 정책 없음 = 서버(service role)만 ──────────────────
alter table public.courses                    enable row level security;
alter table public.course_sections            enable row level security;
alter table public.course_lessons             enable row level security;
alter table public.course_enrollments         enable row level security;
alter table public.course_pending_enrollments enable row level security;
alter table public.lesson_progress            enable row level security;
alter table public.teambibl_memberships       enable row level security;

-- ── 강의 한 줄(제목만, 주차·강의는 import-lessons.mjs 가 넣는다) ──
insert into public.courses (slug, title, published)
values ('teambibl', '팀비블 1:1 유튜브 컨설팅 VOD', true)
on conflict (slug) do nothing;

-- 확인(읽기만)
-- select c.slug, count(l.*) as lessons, count(l.youtube_video_id) as with_video
--   from public.courses c left join public.course_lessons l on l.course_slug = c.slug group by c.slug;
-- select source, status, count(*) from public.course_enrollments where course_slug = 'teambibl' group by 1, 2;
-- select count(*) filter (where claimed_at is null) as waiting, count(*) as total from public.course_pending_enrollments;
