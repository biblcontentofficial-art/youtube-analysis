import type { Metadata } from "next";
import { cx } from "@/components/ui/button";
import {
  LegalArticle,
  LEGAL_BODY,
  LEGAL_H1,
  LEGAL_H2,
  LEGAL_LINK,
  LEGAL_LIST,
  LEGAL_META,
  LEGAL_NOTICE,
  LEGAL_BOX,
} from "@/app/_components/LegalArticle";

export const metadata: Metadata = {
  title: "이용약관",
  description: "비블랩(bibl lab) 서비스 이용약관. 회원가입, 서비스 이용, 결제, 환불 등에 관한 권리와 의무를 안내합니다.",
  alternates: { canonical: "https://bibllab.com/terms" },
};

export default function TermsPage() {
  return (
    <LegalArticle>
        <h1 className={LEGAL_H1}>이용약관</h1>
        <p className={LEGAL_META}>최종 수정일: 2026년 5월 16일 &nbsp;|&nbsp; 시행일: 2026년 5월 16일</p>

        <div className={LEGAL_BODY}>
          <section>
            <h2 className={LEGAL_H2}>제1조 (목적)</h2>
            <p>이 약관은 세모골프(이하 "회사")가 운영하는 bibl lab 서비스(이하 "서비스")의 이용과 관련하여 회사와 이용자의 권리·의무 및 책임 사항을 규정함을 목적으로 합니다.</p>
          </section>

          <section className={LEGAL_NOTICE}>
            <h2 className={LEGAL_H2}>제1조의2 (YouTube API Services 이용 동의)</h2>
            <p>본 서비스는 YouTube API Services를 사용하여 YouTube에서 제공하는 공개 데이터를 조회·표시합니다. 이용자는 본 서비스를 이용함으로써 다음 사항에 동의하는 것으로 간주됩니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>이용자는 본 서비스를 사용함으로써 <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>YouTube 서비스 약관(YouTube Terms of Service)</a>에 구속되는 것에 동의합니다.</li>
              <li>본 서비스는 YouTube API Services를 통해 조회한 데이터를 표시하며, 이용자는 해당 데이터를 YouTube의 정책 및 약관에 따라 이용해야 합니다.</li>
              <li>이용자는 <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>Google 개인정보처리방침(Google Privacy Policy)</a>을 함께 검토하시기 바랍니다.</li>
              <li>YouTube API Services의 정책 변경, 서비스 중단, 데이터 정확성 변경 등으로 인해 발생하는 손해에 대해 회사는 책임을 지지 않습니다.</li>
              <li>이용자는 언제든 <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>Google 보안 설정 페이지</a>에서 본 서비스의 데이터 접근 권한을 철회할 수 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제2조 (정의)</h2>
            <ul className={LEGAL_LIST}>
              <li>"서비스"란 회사가 제공하는 유튜브 데이터 분석 및 관련 부가 서비스를 의미합니다.</li>
              <li>"이용자"란 이 약관에 따라 회사가 제공하는 서비스를 받는 회원 및 비회원을 말합니다.</li>
              <li>"회원"이란 회사의 서비스에 접속하여 이 약관에 따라 회사와 이용계약을 체결하고 회원 자격을 부여받은 자를 말합니다.</li>
              <li>"유료회원"이란 월정액 구독 서비스(Starter, Pro, Business)를 구독한 회원을 말합니다.</li>
              <li>&quot;팀비블 멤버십&quot;이란 제5조의2에 따라 매달 자동 결제되는 1:1 유튜브 컨설팅 서비스를 말합니다.</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제3조 (약관의 효력 및 변경)</h2>
            <p>이 약관은 서비스를 이용하고자 하는 모든 이용자에게 적용됩니다. 회사는 필요한 경우 약관을 변경할 수 있으며, 변경 시 최소 7일 전에 서비스 내 공지합니다. 변경된 약관에 동의하지 않는 경우 서비스 이용을 중단하고 탈퇴할 수 있습니다.</p>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제4조 (서비스 제공)</h2>
            <p>회사는 다음과 같은 서비스를 제공합니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>유튜브 키워드 검색 및 영상 분석</li>
              <li>YouTube API Services를 통한 영상·채널 공개 데이터 조회 및 표시</li>
              <li>검색 기록 저장 및 관리</li>
              <li>기타 회사가 추가 개발하거나 다른 회사와의 제휴 계약 등을 통해 이용자에게 제공하는 일체의 서비스</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제5조 (구독 및 결제)</h2>
            <ul className={LEGAL_LIST}>
              <li>유료 서비스는 월 단위로 자동 갱신되는 구독 방식으로 제공됩니다.</li>
              <li>구독료는 구독 시작일로부터 매월 동일한 날짜에 자동 결제됩니다.</li>
              <li>결제 수단은 신용카드/체크카드를 지원합니다.</li>
              <li>구독 요금은 다음과 같습니다: Starter ₩15,000/월, Pro ₩39,000/월, TEAM BIBL ₩490,000/월</li>
              <li>결제는 토스페이먼츠 및 포트원을 통해 안전하게 처리됩니다.</li>
            </ul>
          </section>

          {/* 팀비블 멤버십(월 490,000원 정기결제, 2026-12-21). 초안: 최종 문구는 소유자·법률 검토 뒤 확정 */}
          <section id="teambibl" className="scroll-mt-24">
            <h2 className={LEGAL_H2}>제5조의2 (팀비블 멤버십)</h2>
            <ul className={LEGAL_LIST}>
              <li>팀비블 멤버십은 매주 1회 1:1 유튜브 컨설팅, 매월 오프라인 모임, VOD 강의실 이용을 함께 제공합니다. 자세한 내용은 <a href="/teambibl" className={LEGAL_LINK}>팀비블 안내 페이지</a>에 적힌 대로입니다.</li>
              <li>요금은 월 490,000원(부가세 포함)입니다. 카드를 등록한 날 첫 달이 결제되고, 그 뒤 이용 기간이 끝나는 날마다 등록한 카드로 같은 금액이 자동 결제됩니다.</li>
              <li>회사는 결제 전에 결제 화면에서 금액, 결제 주기, 해지 방법, 환불 기준을 알리고 회원의 동의를 받습니다.</li>
              <li>회원은 마이페이지에서 언제든 해지할 수 있습니다. 해지해도 이미 결제한 이용 기간이 끝날 때까지 이용할 수 있고, 그 뒤로는 결제되지 않습니다.</li>
              <li>자동 결제가 3일 동안 되지 않으면 멤버십이 끝납니다.</li>
              <li>회사가 요금을 올릴 때는 적용하기 30일 전까지 바뀌는 금액, 적용 날짜, 해지 방법을 알리고 동의를 받습니다. 회원이 동의하지 않으면 올린 요금으로 결제하지 않습니다.</li>
              <li>VOD 강의는 멤버십 이용 기간(또는 회사가 따로 정한 수강 기간) 동안만 볼 수 있습니다. 강의 영상과 그 주소를 다른 사람에게 공유하거나, 녹화·복제·배포해서는 안 되며, 이를 어기면 회사는 이용을 제한할 수 있습니다.</li>
              <li>환불은 <a href="/refund#teambibl" className={LEGAL_LINK}>환불정책의 팀비블 멤버십 기준</a>을 따릅니다.</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제6조 (이용자의 의무)</h2>
            <p>이용자는 다음 행위를 하여서는 안 됩니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>신청 또는 변경 시 허위 내용의 등록</li>
              <li>타인의 정보 도용</li>
              <li>회사가 게시한 정보의 변경</li>
              <li>회사가 정한 정보 이외의 정보(컴퓨터 프로그램 등) 등의 송신 또는 게시</li>
              <li>회사와 기타 제3자의 저작권 등 지식재산권에 대한 침해</li>
              <li>회사 및 기타 제3자의 명예를 손상시키거나 업무를 방해하는 행위</li>
              <li>서비스를 이용하여 얻은 정보를 회사의 사전 승낙 없이 복제·유통·조장하거나 상업적으로 이용하는 행위</li>
              <li>크롤링, 스크래핑 등 자동화된 방법으로 서비스를 이용하는 행위</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제7조 (서비스 이용 제한)</h2>
            <p>회사는 이용자가 이 약관의 의무를 위반하거나 서비스의 정상적인 운영을 방해한 경우, 경고·일시정지·영구이용정지 등으로 서비스 이용을 단계적으로 제한할 수 있습니다. 회사는 전항에도 불구하고 주민등록법을 위반한 명의도용 및 결제도용, 저작권법 위반, 음란물 유포 등 관련 법령을 위반한 경우에는 즉시 영구이용정지를 할 수 있습니다.</p>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제8조 (책임 제한)</h2>
            <p>회사는 천재지변 또는 이에 준하는 불가항력으로 인하여 서비스를 제공할 수 없는 경우에는 서비스 제공에 관한 책임이 면제됩니다. 회사는 이용자의 귀책사유로 인한 서비스 이용의 장애에 대해서는 책임을 지지 않습니다. 유튜브 API 정책 변경 또는 서비스 중단으로 인해 발생하는 데이터 불일치에 대해 회사는 책임을 지지 않습니다.</p>
          </section>

          <section>
            <h2 className={LEGAL_H2}>제9조 (분쟁 해결)</h2>
            <p>이 약관은 대한민국 법률에 따라 규율되고 해석됩니다. 서비스 이용으로 발생한 분쟁에 대해 소송이 제기될 경우, 회사의 본사 소재지를 관할하는 법원을 전속 관할법원으로 합니다.</p>
          </section>

          <section>
            <h2 className={LEGAL_H2}>부칙</h2>
            <p>이 약관은 2024년 1월 1일부터 시행됩니다.</p>
            <div className={cx(LEGAL_BOX, "mt-4 space-y-1 text-caption leading-[1.7] text-fg-3")}>
              <p className="font-semibold text-fg-2">사업자 정보</p>
              <p>상호: 세모골프 &nbsp;|&nbsp; 대표자: 김태민</p>
              <p>사업자등록번호: 315-47-01018</p>
              <p>통신판매업신고번호: 2023-수원권선-1549</p>
              <p>주소: 경기도 수원시 권선구 세화로 151번길 29-2 1층</p>
              <p>이메일: <a href="mailto:bibl.content.official@gmail.com" className={LEGAL_LINK}>bibl.content.official@gmail.com</a> &nbsp;|&nbsp; 전화: <a href="tel:070-8027-2532" className={LEGAL_LINK}>070-8027-2532</a></p>
            </div>
          </section>
        </div>
    </LegalArticle>
  );
}
