/**
 * 콘텐츠 스터디 댓글(소유자 요청 2026-12-24: "로그인 한 분들이 댓글 달 수 있는 창을 하단에"). 서버 전용.
 *
 * 새 표를 만들지 않고 커뮤니티 댓글 표를 쓴다. 회차마다 보이지 않는 연결용 글(status 'study')을 하나 두고 댓글을 단다.
 * 커뮤니티 목록·검색·사이트맵·첨부는 모두 status 'published' 만 읽으므로 이 글은 어디에도 나오지 않는다.
 * 연결용 글과 게시판은 그 회차의 첫 댓글이 달릴 때 만든다. 번호는 회차에서 계산하므로 몇 번 만들어도 하나다.
 * 삭제는 커뮤니티와 같은 /api/community/comments/[id] (쓴 사람과 운영진).
 */
import "server-only";
import { createHash } from "node:crypto";
import { getEpisodes } from "@/lib/study";
import { getStudyAccess } from "@/lib/studyAccess";
import { getAestheticPosts } from "@/lib/studyAesthetic";
import { getScriptPosts } from "@/lib/studyScript";
import type { StudyKind } from "@/lib/studyNew";
import { addComment, type AddCommentResult } from "@/lib/communityDb";
import { authorNameFor } from "@/lib/community";
import { getSupabase } from "@/lib/supabase";

const LABEL: Record<StudyKind, string> = { thumb: "썸네일 스터디", script: "원고 스터디", aesthetic: "미감 스터디" };

/** 이름에서 늘 같은 uuid 를 만든다 */
function uuidFor(name: string): string {
  const h = createHash("sha256").update(`bibllab:study-comments:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const BOARD_ID = uuidFor("board");

/** 회차의 연결용 글 번호 */
export const studyPostId = (kind: StudyKind, no: number): string => uuidFor(`${kind}:${no}`);

/** 연결용 글이 없으면 만든다. 실패하면 false */
async function ensurePost(kind: StudyKind, no: number): Promise<boolean> {
  const db = getSupabase();
  if (!db) return false;
  const id = studyPostId(kind, no);
  const { data } = await db.from("community_posts").select("id").eq("id", id).maybeSingle();
  if (data) return true;

  const board = await db.from("community_boards").upsert(
    {
      id: BOARD_ID,
      slug: "study-comments",
      name: "스터디 댓글 (지우지 마세요)",
      description: "콘텐츠 스터디 댓글이 여기에 저장됩니다. 완전 삭제하면 스터디 댓글이 모두 사라집니다.",
      group_name: "시스템",
      sort_order: 999,
      read_role: "member",
      write_role: "staff",
      is_active: false,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (board.error) {
    console.error("[study:comments:board]", board.error.message);
    return false;
  }
  const post = await db
    .from("community_posts")
    .upsert(
      { id, board_id: BOARD_ID, author_name: "비블 스터디", title: `${LABEL[kind]} ${no}회`, status: "study" },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (post.error) {
    console.error("[study:comments:post]", post.error.message);
    return false;
  }
  return true;
}

async function episodeExists(kind: StudyKind, no: number): Promise<boolean> {
  const posts = kind === "thumb" ? getEpisodes() : kind === "script" ? await getScriptPosts() : await getAestheticPosts();
  return posts.some((p) => p.no === no);
}

/** 스터디를 볼 수 있는 회원만 그 스터디에 댓글을 단다(원고 스터디는 유료 회원) */
export async function addStudyComment(input: {
  kind: StudyKind;
  no: number;
  content: unknown;
  parentId?: unknown;
}): Promise<AddCommentResult> {
  const { user, canScript } = await getStudyAccess();
  if (!user) return { status: 401, message: "로그인이 필요합니다." };
  if (input.kind === "script" && !canScript) return { status: 403, message: "댓글을 쓸 권한이 없습니다." };
  if (!(await episodeExists(input.kind, input.no))) return { status: 404, message: "회차를 찾을 수 없습니다." };
  if (!String(input.content ?? "").trim()) return { status: 400, message: "댓글 내용을 입력해주세요." };
  if (!(await ensurePost(input.kind, input.no))) return { status: 500, message: "댓글 작성에 실패했습니다." };

  return addComment({
    postId: studyPostId(input.kind, input.no),
    content: input.content,
    parentId: input.parentId,
    authorId: user.id,
    authorName: authorNameFor(user, user.firstName),
  });
}
