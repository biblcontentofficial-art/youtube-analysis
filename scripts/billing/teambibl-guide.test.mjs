/**
 * 팀비블 시작 안내(단톡방 주소·참여 코드 읽기) 시험. 진짜 주소·코드는 저장소에 두지 않아 여기서는 지어낸 값을 쓴다.
 *
 *   node --test scripts/billing/teambibl-guide.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";

const { parseTeambiblGuide } = await import(new URL("../../src/lib/teambiblGuide.ts", import.meta.url).href);

test("주소와 참여 코드를 찾는다", () => {
  const text = "1. 강의 (https://example.com/classroom/a)\n2. 접속해주세요. https://open.kakao.com/o/gEXAMPLE (단톡방 참여 코드 1234) 입장 후";
  assert.deepEqual(parseTeambiblGuide(text), { chatUrl: "https://open.kakao.com/o/gEXAMPLE", chatCode: "1234" });
});

test("괄호·마침표·한글이 붙어 있어도 주소만 뗀다", () => {
  assert.equal(parseTeambiblGuide("(https://open.kakao.com/o/gEXAMPLE)").chatUrl, "https://open.kakao.com/o/gEXAMPLE");
  assert.equal(parseTeambiblGuide("https://open.kakao.com/o/gEXAMPLE. 끝").chatUrl, "https://open.kakao.com/o/gEXAMPLE");
  assert.equal(parseTeambiblGuide("https://open.kakao.com/o/gEXAMPLE로 오세요").chatUrl, "https://open.kakao.com/o/gEXAMPLE");
});

test("참여코드: 붙여 쓰기와 콜론도 읽고, 없으면 null", () => {
  assert.equal(parseTeambiblGuide("https://open.kakao.com/o/gA 참여코드: ab12").chatCode, "ab12");
  assert.equal(parseTeambiblGuide("https://open.kakao.com/o/gA").chatCode, null);
});

test("오픈채팅 주소가 없으면 안내를 만들지 않는다(다른 주소·http 는 쓰지 않는다)", () => {
  assert.equal(parseTeambiblGuide(""), null);
  assert.equal(parseTeambiblGuide("http://pf.kakao.com/_x/chat 참여 코드 1234"), null);
  assert.equal(parseTeambiblGuide("https://open.kakao.com.evil.example/o/a 참여 코드 1234"), null);
});
