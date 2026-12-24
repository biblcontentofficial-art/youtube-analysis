/**
 * 스터디 회차 댓글(소유자 요청 2026-12-24). 본문 아래, '전체 회차' 목록 위에 둔다.
 * 볼 권한은 페이지가 이미 확인했다. 댓글을 읽는 동안 본문이 늦게 뜨지 않게 Suspense 로 따로 그린다.
 */
import { Suspense } from "react";
import type { AuthUser } from "@/lib/auth";
import { canModerateCommunity } from "@/lib/community";
import { getAvatarMap, getComments } from "@/lib/communityDb";
import type { StudyKind } from "@/lib/studyNew";
import { studyPostId } from "@/lib/studyComments";
import StudyCommentForm from "./StudyCommentForm";

type Props = { kind: StudyKind; no: number; user: AuthUser };

async function Loaded({ kind, no, user }: Props) {
  const postId = studyPostId(kind, no);
  const comments = await getComments(postId);
  const avatarMap = await getAvatarMap(comments.map((c) => c.author_id));
  return (
    <StudyCommentForm
      // 회차를 옮기면 쓰던 글과 답글 창을 비운다
      key={postId}
      kind={kind}
      no={no}
      postId={postId}
      comments={comments}
      avatarMap={avatarMap}
      currentUserId={user.id}
      canModerate={canModerateCommunity(user)}
    />
  );
}

/** 회차 화면 아래에 붙이는 댓글 */
export default function StudyComments(props: Props) {
  return (
    <div id="comments" className="max-w-reading scroll-mt-24 pt-16 md:pt-24">
      <Suspense fallback={<p className="border-t border-line pt-8 text-body-sm text-fg-3">댓글을 불러오고 있습니다.</p>}>
        <Loaded {...props} />
      </Suspense>
    </div>
  );
}
