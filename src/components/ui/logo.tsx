/**
 * 비블랩 로고: 손글씨 "bibl" 로고 + " lab"(silver). 링크는 쓰는 곳에서 감싼다.
 * 2026-12-09 소유자 요청으로 실버 판 B 마크 → 손글씨 bibl 로고(파비콘·앱 아이콘과 같은 글씨).
 *
 *   <Link href="/" className="inline-flex h-11 items-center rounded-md"><Logo /></Link>   네비(header, 로고 40px)
 *   <Logo variant="footer" />                                                            푸터(로고 34px)
 *   <Logo variant="paper" />                                                             흰 바탕 문서·이미지(검정 글씨)
 *   <LogoMark />                                                                         손글씨 bibl 만
 *
 * - 로고 그림은 public/bibl-script-white.png(어두운 바탕) · bibl-script-ink.png(흰 바탕), 132px 정사각(3배).
 * - 접근 이름은 숨긴 글자 "bibl" + 보이는 " lab" = "bibl lab".
 */
import { cx } from "./button";

export type LogoVariant = "header" | "footer" | "paper";
/** 옛 크기 이름(md = header, sm = footer). 새 코드는 variant 를 쓴다 */
export type LogoSize = "sm" | "md";

const MARK_PX: Record<LogoVariant, number> = { header: 40, footer: 34, paper: 40 };

const WORDMARK_SIZE: Record<LogoVariant, string> = {
  header: "text-[17px]",
  footer: "text-body-sm",
  paper: "text-[17px]",
};

function resolve(variant?: LogoVariant, size?: LogoSize): LogoVariant {
  if (variant) return variant;
  return size === "sm" ? "footer" : "header";
}

/** 손글씨 bibl 로고 그림만. 장식이라 스크린 리더에서 숨긴다 */
export function LogoMark({
  variant,
  size,
  className,
}: {
  variant?: LogoVariant;
  /** @deprecated variant 를 쓴다 */
  size?: LogoSize;
  className?: string;
}) {
  const v = resolve(variant, size);
  const px = MARK_PX[v];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={v === "paper" ? "/bibl-script-ink.png" : "/bibl-script-white.png"}
      alt=""
      aria-hidden="true"
      width={px}
      height={px}
      decoding="async"
      className={cx("shrink-0 select-none", className)}
      draggable={false}
    />
  );
}

/** 손글씨 bibl + " lab". 접근 이름은 "bibl lab" */
export function Logo({
  variant,
  size,
  className,
}: {
  variant?: LogoVariant;
  /** @deprecated variant 를 쓴다(sm = footer, md = header) */
  size?: LogoSize;
  className?: string;
}) {
  const v = resolve(variant, size);
  return (
    <span className={cx("inline-flex items-center gap-1", className)}>
      <LogoMark variant={v} />
      <span className={cx("font-bold tracking-tight", WORDMARK_SIZE[v], v === "paper" ? "text-paper-muted" : "text-silver")}>
        <span className="sr-only">bibl</span>
        <span className="sr-only"> </span>lab
      </span>
    </span>
  );
}
