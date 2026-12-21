/**
 * 강의실 잠김 안내 문구(소유자 요청 2026-12-21: 강의실은 팀비블 멤버만, 멤버가 아니면 1:1 유튜브 컨설팅으로 안내).
 * 강의실 페이지의 잠김 안내(AccessGate.tsx)와 전역 네비 '강의듣기' 안내 창(ClassroomGateDialog.tsx)이 같이 쓴다.
 * 서버·클라이언트 공용이라 "use client" 를 두지 않는다. 강의 수는 넣지 않는다(강의가 늘어도 문구를 고치지 않게).
 */

/** 실버 라벨(DESIGN 6.4, 스터디 입장 안내와 같은 모양) */
export const GATE_LABEL_CLASS = "text-sm font-black leading-5 tracking-[0.25em] text-silver";

export const CLASSROOM_GATE = {
  label: "MEMBERS ONLY",
  title: "팀비블 멤버 전용 강의실입니다",
  body: "강의는 팀비블 1:1 유튜브 컨설팅 멤버에게만 열려 있습니다. 멤버십을 시작하면 VOD 강의를 바로 볼 수 있습니다.",
  liveklassNote: "라이브클래스에서 수강하신 분은 그때 쓰신 이메일과 같은 카카오·구글 계정으로 로그인하면 바로 열립니다.",
  emailPrefix: "지금 로그인한 이메일",
  ctaLabel: "1:1 유튜브 컨설팅 알아보기",
  ctaHref: "/teambibl",
  closeLabel: "닫기",
} as const;
