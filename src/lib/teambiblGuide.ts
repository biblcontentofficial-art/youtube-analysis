/**
 * 팀비블 시작 안내(단톡방 주소·참여 코드 읽기 + 화면 문구). 결제 완료 화면과 마이페이지 멤버십 카드가 같이 쓴다.
 * (소유자 요청 2026-12-23: 카카오톡 자동 발송 대신, 결제하면 화면에서 바로 단톡방에 들어올 수 있게)
 *
 * 단톡방 주소와 참여 코드는 이 저장소(공개)에 두지 않는다. 구매 안내 메일과 같은 환경변수 TEAMBIBL_WELCOME_TEXT 에서
 * 읽으므로(teambiblWelcome.ts teambiblGuide), 그 값만 바꾸면 메일과 화면이 같이 바뀐다.
 * 이 파일은 순수 함수와 문구만 둔다. 멤버십이 유효한 회원에게만 넘기는 일은 부르는 쪽(서버)이 맡는다.
 */

export interface TeambiblGuide {
  /** 카카오톡 오픈채팅 주소(https://open.kakao.com/...) */
  chatUrl: string;
  /** 단톡방 참여 코드. 안내문에 없으면 null */
  chatCode: string | null;
}

/** 안내문에서 단톡방 주소와 참여 코드를 찾는다. 오픈채팅 주소가 없으면 null(화면에 안내를 그리지 않는다) */
export function parseTeambiblGuide(text: string): TeambiblGuide | null {
  const url = /https:\/\/open\.kakao\.com\/[A-Za-z0-9/_-]+/.exec(text)?.[0];
  if (!url) return null;
  const code = /참여\s*코드\s*[:：]?\s*([A-Za-z0-9]{2,20})/.exec(text)?.[1] ?? null;
  return { chatUrl: url, chatCode: code };
}

export const GUIDE_CHAT_TITLE = "팀비블 단톡방 입장";
export const GUIDE_CHAT_BUTTON = "단톡방 입장하기";
export const GUIDE_CHAT_RULES = [
  "입장한 뒤 공지사항을 꼭 확인해 주세요.",
  "닉네임은 '성함/연락처 뒤 4자리/기수'로 바꿔 주세요. 성함을 확인할 수 없으면 퇴장 처리될 수 있습니다.",
] as const;
export const GUIDE_MEETING_TITLE = "1:1 미팅 예약";
export const GUIDE_MEETING_TEXT = "30분 1:1 미팅은 단톡방에서 예약하실 수 있습니다. 매주 수요일~토요일 안에 안내드립니다.";
export const GUIDE_CLASS_TITLE = "강의 수강";
export const GUIDE_CLASS_TEXT = "지금 로그인한 계정으로 팀비블 강의실에서 바로 보실 수 있습니다.";
