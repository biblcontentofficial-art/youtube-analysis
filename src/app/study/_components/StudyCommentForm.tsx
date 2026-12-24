"use client";

import { useMemo } from "react";
import CommentSection, { API_ACTIONS, postComment, type CommentActions } from "@/app/community/[board]/[id]/_components/CommentSection";
import type { CommunityComment } from "@/lib/community";
import type { StudyKind } from "@/lib/studyNew";

/** 커뮤니티 댓글 화면을 그대로 쓰고 등록 주소만 스터디로 바꾼다 */
export default function StudyCommentForm({
  kind,
  no,
  postId,
  comments,
  avatarMap,
  currentUserId,
  canModerate,
}: {
  kind: StudyKind;
  no: number;
  postId: string;
  comments: CommunityComment[];
  avatarMap: Record<string, string>;
  currentUserId: string;
  canModerate: boolean;
}) {
  const actions = useMemo<CommentActions>(
    () => ({
      submit: ({ content, parentId }) => postComment("/api/study/comments", { kind, no, content, parentId }),
      remove: API_ACTIONS.remove,
    }),
    [kind, no],
  );
  return (
    <CommentSection
      postId={postId}
      comments={comments}
      avatarMap={avatarMap}
      currentUserId={currentUserId}
      canModerate={canModerate}
      isLoggedIn
      actions={actions}
    />
  );
}
