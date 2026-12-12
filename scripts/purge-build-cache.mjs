/**
 * Vercel 빌드 캐시(webpack)를 빌드마다 비운다. 복원된 캐시로
 * "WasmHash._updateWithBuffer … reading 'length'" 오류가 되풀이돼서(2026-10-26, 12-06~09, 12-12) 넣었다.
 * 처음엔 KEY 마다 한 번만 비웠지만 며칠 뒤 다시 나서 2026-12-12 부터 늘 비운다(빌드가 조금 길어지는 대신 실패·재시도가 없다).
 * 로컬 빌드(VERCEL 없음)에서는 아무것도 하지 않는다.
 */
import { rmSync } from "node:fs";

if (process.env.VERCEL) {
  rmSync(".next/cache/webpack", { recursive: true, force: true });
  console.log("[purge-build-cache] .next/cache/webpack 비움");
}
