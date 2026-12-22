/**
 * 팀비블 결제 화면에서 받은 휴대폰 번호를 결제가 끝날 때까지만 들고 있는다. 서버 전용.
 * 토스는 카드 등록 화면으로 갔다가 돌아오므로 번호를 주소에 실을 수 없다(주소창·로그에 남는다).
 * Redis 에 30분만 두고, 결제 확인에서 꺼내면서 지운다. 표에는 저장하지 않는다.
 * Redis 가 없거나 느리면 번호 없이 진행한다(결제는 막지 않는다).
 */
const TTL_SEC = 30 * 60;
const WAIT_MS = 2000;

type ContactRedis = {
  set: (key: string, value: string, opts: { ex: number }) => Promise<unknown>;
  getdel: <T>(key: string) => Promise<T | null>;
};
let redis: ContactRedis | null | undefined;

async function getRedis(): Promise<ContactRedis | null> {
  if (redis !== undefined) return redis;
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return (redis = null);
  const { Redis } = await import("@upstash/redis");
  // 번호가 숫자로 바뀌어 앞의 0 이 사라지지 않게 자동 변환을 끈다
  redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
    automaticDeserialization: false,
  }) as unknown as ContactRedis;
  return redis;
}

const keyOf = (userId: string) => `teambibl:phone:${userId}`;

function within<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), WAIT_MS))]);
}

export async function holdPhone(userId: string, phone: string): Promise<boolean> {
  try {
    const r = await getRedis();
    if (!r) return false;
    await within(r.set(keyOf(userId), phone, { ex: TTL_SEC }));
    return true;
  } catch (e) {
    console.warn("[teambiblContact] 번호를 잠시 보관하지 못함:", String(e));
    return false;
  }
}

/** 꺼내면서 지운다. 없으면 "" */
export async function takePhone(userId: string): Promise<string> {
  try {
    const r = await getRedis();
    if (!r) return "";
    return (await within(r.getdel<string>(keyOf(userId)))) ?? "";
  } catch (e) {
    console.warn("[teambiblContact] 번호를 읽지 못함:", String(e));
    return "";
  }
}
