/**
 * 회원이 아직 보지 않은 새 스터디 회차. 서버 전용.
 * 본 회차는 계정마다 Redis 집합에 적는다(study:seen:<회원 ID> → 'thumb:9', 'script:9'). 표시 기간이 3일이라
 * 7일 뒤 저절로 지워지게 두고 DB 표는 만들지 않는다.
 * 원고·미감 스터디를 볼 수 없는 회원에게는 그 회차를 세지 않는다(세면 N 을 없앨 방법이 없다).
 */
import "server-only";
import { getEpisodes } from "@/lib/study";
import { getStudyAccess } from "@/lib/studyAccess";
import { STUDY_KINDS, newAestheticNos, newPostNos, type StudyKind, type StudyUnseen } from "@/lib/studyNew";
import { getAestheticPosts } from "@/lib/studyAesthetic";
import { getScriptPosts } from "@/lib/studyScript";

const SEEN_TTL_SEC = 7 * 86_400;
const WAIT_MS = 2000;

let redis: import("@upstash/redis").Redis | null = null;

async function getRedis() {
  if (redis) return redis;
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) throw new Error("Redis 없음");
  const { Redis } = await import("@upstash/redis");
  redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN });
  return redis;
}

function within<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Redis 응답 없음")), WAIT_MS);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

const member = (kind: StudyKind, no: number) => `${kind}:${no}`;

/** mark 를 주면 본 것으로 적은 뒤 읽는다 */
async function readSeen(userId: string, mark: string | null): Promise<Set<string>> {
  const key = `study:seen:${userId}`;
  const r = await getRedis();
  if (!mark) return new Set(await within(r.smembers<string[]>(key)));
  const res = await within(r.multi().sadd(key, mark).expire(key, SEEN_TTL_SEC).smembers(key).exec());
  return new Set(res[2] as string[]);
}

/**
 * 지금 로그인한 회원이 아직 보지 않은 새 회차. mark 를 주면 그 회차를 본 것으로 적는다(새 회차일 때만).
 * 새 회차가 없으면 로그인도 Redis 도 읽지 않는다. Redis 를 못 읽으면 던진다(화면은 N 을 그리지 않는다).
 */
export async function getStudyUnseen(mark?: { kind: StudyKind; no: number }): Promise<StudyUnseen> {
  const thumb = newPostNos(getEpisodes());
  const [scriptPosts, aestheticPosts] = await Promise.all([getScriptPosts(), getAestheticPosts()]);
  const script = newPostNos(scriptPosts);
  const aesthetic = newAestheticNos(aestheticPosts);
  if (!thumb.length && !script.length && !aesthetic.length) return { thumb, script, aesthetic };

  const { user, canScript, canAesthetic } = await getStudyAccess();
  if (!user) return { thumb, script: [], aesthetic: [] };

  const fresh: StudyUnseen = { thumb, script: canScript ? script : [], aesthetic: canAesthetic ? aesthetic : [] };
  if (STUDY_KINDS.every((k) => !fresh[k].length)) return fresh;
  const seen = await readSeen(user.id, mark && fresh[mark.kind].includes(mark.no) ? member(mark.kind, mark.no) : null);
  const left = (kind: StudyKind) => fresh[kind].filter((no) => !seen.has(member(kind, no)));
  return { thumb: left("thumb"), script: left("script"), aesthetic: left("aesthetic") };
}
