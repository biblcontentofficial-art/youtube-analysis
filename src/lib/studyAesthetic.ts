/**
 * 미감 스터디 자료(로그인 회원, 소유자 요청 2026-12-23·24). 서버에서만 읽는다. 저장 위치와 캐시는 src/lib/studyPrivate.ts.
 * 비블 허브 `미감/sync_site.py` 가 매일 만드는 호(미감/호/<날짜>.json) 가운데 한 주에 하나를 골라 회원용 문장으로 올린다.
 */
import "server-only";
import { privateStudy } from "@/lib/studyPrivate";

export interface AestheticItem {
  url: string;
  site: string;
  /** '한국어 영상' · '영어' */
  lang: string;
  min: number;
  title: string;
  /** 하나만 본다면 이것 */
  pick?: boolean;
  what: string;
  why: string;
  /** 유튜브 영상이면 그 자리에서 재생한다 */
  videoId?: string;
  /** 기사 대표 사진(og:image). 복사해 두지 않고 원문 서버에서 바로 불러온다. 주소는 next.config.mjs 의 STUDY_PHOTO_HOSTS 안에 있어야 한다 */
  image?: { src: string; w: number; h: number };
}

export interface AestheticStudy {
  no: number;
  /** '2026.12.23' */
  date: string;
  /** 타이포그래피, 사진과 라이팅, 브랜드처럼 그 회차의 주제 */
  axis: string;
  lead: string;
  items: AestheticItem[];
  go?: { url: string; title: string; text: string; site?: string; image?: AestheticItem["image"] };
}

const store = privateStudy<AestheticStudy>("aesthetics");

export const getAestheticPosts = store.getPosts;
/** 최신 회차가 맨 앞. 읽지 못하면 빈 목록 */
export const getAestheticStudies = store.getAll;
