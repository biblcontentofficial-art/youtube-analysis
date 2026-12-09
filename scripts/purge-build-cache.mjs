/**
 * Vercel 빌드 캐시(webpack) 한 번 비우기. 2026-12-06~09 배포가 복원된 캐시로
 * "WasmHash._updateWithBuffer … reading 'length'" 오류를 연속으로 내서 넣었다.
 * .next/cache 에 표시 파일을 남겨 KEY 마다 한 번만 비운다(이후 빌드는 캐시를 그대로 쓴다).
 * 다시 비워야 하면 KEY 만 바꾼다. 로컬 빌드(VERCEL 없음)에서는 아무것도 하지 않는다.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const KEY = "2026-12-09";
const marker = `.next/cache/.purged-${KEY}`;

if (process.env.VERCEL && !existsSync(marker)) {
  rmSync(".next/cache/webpack", { recursive: true, force: true });
  mkdirSync(".next/cache", { recursive: true });
  writeFileSync(marker, "");
  console.log(`[purge-build-cache] .next/cache/webpack 비움 (${KEY})`);
}
