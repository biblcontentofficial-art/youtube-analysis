import type { Metadata } from "next";
import { cx } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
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
  LEGAL_TABLE,
  LEGAL_TABLE_WRAP,
  LEGAL_TBODY,
  LEGAL_TD,
  LEGAL_TD_NOTE,
  LEGAL_TH,
} from "@/app/_components/LegalArticle";

export const metadata: Metadata = {
  title: "환불정책",
  description: "비블랩(bibl lab) 구독 환불정책. 구독 취소, 환불 조건, 환불 절차 및 유의사항을 안내합니다.",
  alternates: { canonical: "https://bibllab.com/refund" },
};

export default function RefundPage() {
  return (
    <LegalArticle>
        <h1 className={LEGAL_H1}>환불정책</h1>
        <p className={LEGAL_META}>최종 수정일: 2026년 3월 19일</p>

        <div className={LEGAL_BODY}>
          <section>
            <h2 className={LEGAL_H2}>구독 취소 및 환불 원칙</h2>
            <p>bibl lab은 월 구독 서비스를 제공합니다. 전자상거래 등에서의 소비자 보호에 관한 법률 및 콘텐츠산업 진흥법에 따라 다음과 같은 환불 정책을 운영합니다.</p>
            <p className="mt-2">팀비블 1:1 유튜브 컨설팅 멤버십은 아래 <a href="#teambibl" className={LEGAL_LINK}>팀비블 멤버십</a> 항목의 기준을 따릅니다.</p>
          </section>

          <section>
            <h2 className={LEGAL_H2}>구독 취소</h2>
            <ul className={LEGAL_LIST}>
              <li>구독은 언제든지 취소할 수 있습니다.</li>
              <li>취소 후에도 현재 결제 기간이 종료될 때까지 서비스를 계속 이용할 수 있습니다.</li>
              <li>다음 결제일 이후에는 자동 갱신이 중단되며, 요금이 청구되지 않습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>환불 기준</h2>
            <div className={LEGAL_TABLE_WRAP}>
              <table className={LEGAL_TABLE}>
                <thead>
                  <tr>
                    <th className={LEGAL_TH}>구분</th>
                    <th className={LEGAL_TH}>환불 기준</th>
                  </tr>
                </thead>
                <tbody className={LEGAL_TBODY}>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>결제 후 7일 이내<br /><span className={LEGAL_TD_NOTE}>서비스 미이용 시</span></td>
                    <td className={LEGAL_TD}>전액 환불</td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>결제 후 7일 이내<br /><span className={LEGAL_TD_NOTE}>서비스 이용 후</span></td>
                    <td className={LEGAL_TD}>사용 기간 공제 후 잔여 금액 환불<br /><span className={LEGAL_TD_NOTE}>잔여 금액 = 결제 금액 × (잔여 일수 / 30일)</span></td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>결제 후 7일 초과</td>
                    <td className={LEGAL_TD}>원칙적으로 환불 불가<br /><span className={LEGAL_TD_NOTE}>단, 회사 귀책사유로 인한 서비스 장애는 예외 적용</span></td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>회사 귀책사유<br /><span className={LEGAL_TD_NOTE}>서비스 장애·오류 등</span></td>
                    <td className={LEGAL_TD}>장애 기간에 해당하는 금액 전액 환불</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className={LEGAL_H2}>환불 신청 방법</h2>
            <p>환불은 아래 방법으로 신청할 수 있습니다.</p>
            <div className={cx(LEGAL_BOX, "mt-3 space-y-2")}>
              <p className="flex items-center gap-2">
                <CheckIcon size={16} className="text-fg-3" />
                이메일: <a href="mailto:bibl.content.official@gmail.com" className={LEGAL_LINK}>bibl.content.official@gmail.com</a>
              </p>
              <p className="flex items-center gap-2">
                <CheckIcon size={16} className="text-fg-3" />
                전화: <a href="tel:070-8027-2532" className={LEGAL_LINK}>070-8027-2532</a> (평일 10:00~18:00)
              </p>
            </div>
            <p className="mt-3">환불 신청 시 <span className="font-medium text-fg">가입 이메일, 구독 플랜, 환불 사유</span>를 함께 알려주시면 빠른 처리가 가능합니다.</p>
            <p className="mt-2">환불 처리는 영업일 기준 3~5일 이내에 완료되며, 카드 결제 취소 후 카드사 정책에 따라 실제 환불까지 추가 영업일이 소요될 수 있습니다.</p>
          </section>

          {/* 팀비블 멤버십(월 490,000원 정기결제, 2026-12-21). 초안: 최종 문구는 소유자·법률 검토 뒤 확정 */}
          <section id="teambibl" className="scroll-mt-24">
            <h2 className={LEGAL_H2}>팀비블 멤버십 정기결제·해지·환불</h2>
            <p>팀비블 1:1 유튜브 컨설팅 멤버십(이하 &quot;팀비블 멤버십&quot;)은 매주 1:1 컨설팅, 매월 오프라인 모임, VOD 강의실을 함께 제공하는 월 490,000원(부가세 포함) 정기결제 서비스입니다. 팀비블 멤버십에는 위의 bibl lab 구독 기준 대신 아래 기준을 적용합니다.</p>

            <h3 className="mb-2 mt-6 text-ui font-semibold text-fg">정기결제</h3>
            <ul className={LEGAL_LIST}>
              <li>카드를 등록한 날 첫 달 490,000원이 결제되고, 그날부터 한 달이 이용 기간입니다.</li>
              <li>이용 기간이 끝나는 날 등록한 카드로 같은 금액이 자동 결제되고, 이용 기간이 한 달 늘어납니다. 그 달에 같은 날이 없으면 그 달 말일에 결제됩니다.</li>
              <li>자동 결제가 되지 않으면 3일 동안 매일 다시 결제를 시도합니다. 그동안에는 서비스를 계속 이용할 수 있고, 3일이 지나도 결제되지 않으면 멤버십이 끝납니다.</li>
            </ul>

            <h3 className="mb-2 mt-6 text-ui font-semibold text-fg">해지</h3>
            <ul className={LEGAL_LIST}>
              <li>마이페이지의 팀비블 멤버십에서 언제든 해지할 수 있습니다.</li>
              <li>해지하면 다음 결제부터 청구되지 않고, 이미 결제한 이용 기간이 끝날 때까지 컨설팅과 VOD를 이용할 수 있습니다.</li>
              <li>이용 기간이 끝나기 전에는 해지를 취소해 그대로 이어서 이용할 수 있습니다.</li>
            </ul>

            <h3 className="mb-2 mt-6 text-ui font-semibold text-fg">환불 기준</h3>
            <div className={LEGAL_TABLE_WRAP}>
              <table className={LEGAL_TABLE}>
                <thead>
                  <tr>
                    <th className={LEGAL_TH}>구분</th>
                    <th className={LEGAL_TH}>환불 기준</th>
                  </tr>
                </thead>
                <tbody className={LEGAL_TBODY}>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>결제 후 7일 이내<br /><span className={LEGAL_TD_NOTE}>1:1 컨설팅·VOD 이용 전</span></td>
                    <td className={LEGAL_TD}>전액 환불(청약철회)</td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>이용 기간 중 환불 요청<br /><span className={LEGAL_TD_NOTE}>위의 경우가 아닐 때</span></td>
                    <td className={LEGAL_TD}>결제 금액에서 진행한 1:1 컨설팅 회차 금액을 뺀 나머지<br /><span className={LEGAL_TD_NOTE}>1회 금액 = 그달 결제 금액 ÷ 그달 예정 회차(보통 4회, 122,500원)</span></td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>이미 끝난 이용 기간</td>
                    <td className={LEGAL_TD}>환불 대상이 아닙니다</td>
                  </tr>
                  <tr>
                    <td className={cx(LEGAL_TD, "font-medium text-fg-1")}>회사 사정으로 진행하지 못한 회차</td>
                    <td className={LEGAL_TD}>그 회차 금액을 환불하거나, 회원과 협의해 일정을 다시 잡습니다</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3">예를 들어 그달 예정 4회 중 1회를 진행한 뒤 환불을 요청하면 490,000원 − 122,500원 = 367,500원을 돌려드립니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>VOD 시청과 오프라인 모임 참석은 환불 금액에서 따로 빼지 않습니다.</li>
              <li>환불하면 그 자리에서 멤버십이 끝나고 VOD 강의실이 닫히며, 다음 결제도 청구되지 않습니다.</li>
              <li>환불 신청은 위 &quot;환불 신청 방법&quot;과 같고, 신청을 확인한 날부터 영업일 3~5일 안에 카드 결제를 취소합니다. 실제 환불까지는 카드사 정책에 따라 영업일이 더 걸릴 수 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>청약철회 제한</h2>
            <p>다음의 경우 콘텐츠산업 진흥법 제27조 및 전자상거래 등에서의 소비자보호에 관한 법률 제17조에 따라 청약철회가 제한될 수 있습니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>이용자가 제공받은 디지털 콘텐츠(검색 결과, 분석 데이터 등)를 상당 부분 사용한 경우</li>
              <li>청약철회가 불가능한 사유를 고지하고 동의를 받은 경우</li>
            </ul>
          </section>

          <section>
            <h2 className={LEGAL_H2}>소비자 피해 구제</h2>
            <p>본 환불정책과 관련하여 분쟁이 발생한 경우, 다음 기관에 도움을 요청하실 수 있습니다.</p>
            <ul className={cx(LEGAL_LIST, "mt-3")}>
              <li>한국소비자원 (국번없이 1372)</li>
              <li>전자거래분쟁조정위원회 (www.ecmc.or.kr)</li>
              <li>공정거래위원회 소비자 상담센터 (국번없이 1372)</li>
            </ul>
          </section>
        </div>
    </LegalArticle>
  );
}
