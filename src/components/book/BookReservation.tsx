// components/book/BookReservation.tsx — หน้าการจองของลูกค้า: จ่าย (QR ยอดล็อก) / วอเชอร์ + สิ่งที่ต้องทำ / หมดเวลา / ยกเลิก / จบแล้ว (ภาพ 01ง · 07) · RUN TRIPS W1.2a
// แสดงผลเท่านั้น: สถานะ · ยอด · เวลา "โอนภายใน" · QR มาจากตัวโหลดทั้งหมด (ตัวโหลดตัดสินว่าออก QR ได้ไหม) — ไม่มีนาฬิกา/การคิดเงินในไฟล์นี้
// TRIPS L1.5b2 ▸ การจองเรือ (`vm.cabins` มีค่า · ภาพ 03ข ง): เคบิน · ช่วงวัน · งวดทุกงวดพร้อมสภาพ · ถ้อยคำเคบิน — เลยกำหนดไม่สื่อว่าเคบินหลุด (OQ282) · ไม่สัญญาเตือน (Q9) ◂
// ไม่สัญญาสิ่งที่ระบบทำไม่ได้: ไม่มี "ยืนยันอัตโนมัติ" · ไม่อ้างว่าส่งใบเสร็จแล้ว (OQ21)
import type { ReactNode } from "react";
import { formatYmd } from "@/components/trips/trips-shared";
import type { BookDepCancelVM, BookResDueVM, BookReservationVM } from "@/lib/platform/trips-book-core";
import type { BookLocale } from "@/lib/platform/trips-public-core";
import { BookCancelRows } from "./BookCheckout";
import { BookUntranslated } from "./BookContent";
import { BookFull } from "./BookFull"; // TRIPS W1.4a ▸ ◂
import { BookCabinLine, BookLaCancel, BookLines, BookShopBox, BookSteps, bookContactText, bookLaDeparts, bookReachText } from "./BookFlowParts";
import { bookMoney } from "./BookPrices";
import { BookShell } from "./BookShell";
import { bookDateNames, bookRangeText, bookT } from "./book-i18n";

type Frame = { locale: BookLocale; homeHref: string; langHrefs: { th: string; en: string } };
const BOX = "flex flex-col gap-3 rounded-2xl border bg-[color:var(--color-surface)] p-5";
const NOTE = "rounded-xl border px-4 py-3 text-sm";

/** ก้อน "การจองของฉัน" ของ W1.3a ที่หน้าประกอบมาแล้ว: `selfTop` = ยืนยันเบอร์/ยกเลิก (ใต้หัวการจอง) · `selfManage` = ก้อนจัดการ (ใต้สิ่งที่ต้องทำ) */
export function BookReservation({ vm, frame, selfTop, selfManage }: { vm: BookReservationVM; frame: Frame; selfTop?: ReactNode; selfManage?: ReactNode }) {
  const t = bookT(vm.locale);
  const names = bookDateNames(vm.locale);
  const pay = vm.pay;
  const cabins = vm.cabins;
  const la = cabins !== undefined;
  const ex = vm.expired ?? null;
  return (
    <BookShell brand={vm.brand} locale={vm.locale} homeHref={frame.homeHref} langHrefs={frame.langHrefs}>
      <div data-testid="book-res" data-state={vm.state} data-depcancel={vm.depCancel?.state} className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
        <BookSteps current={vm.state === "PAY" ? "pay" : "done"} locale={vm.locale} la={la} />
        <header className={BOX}>
          <p data-testid="book-res-code" className="text-xl font-semibold">
            {t("res.code", { code: vm.code })}
          </p>
          <div>
            <p className="break-words text-base font-semibold">{vm.product.title.text}</p>
            {vm.product.title.fallback ? <BookUntranslated locale={vm.locale} /> : null}
            {cabins ? (
              <>
                <p className="text-sm text-[color:var(--color-ink-soft)]">
                  <span data-testid="book-trip-dates">{bookRangeText(vm.date, vm.endDate ?? null, vm.locale, true)}</span> · {bookLaDeparts(vm.timeText, vm.locale)}
                </p>
                <BookCabinLine cabins={cabins} locale={vm.locale} testId="book-res-cabins" className="text-sm" />
              </>
            ) : (
              <p className="text-sm text-[color:var(--color-ink-soft)]">
                {formatYmd(vm.date, names)} · {vm.timeText}
              </p>
            )}
            {vm.link?.agentName ? (
              <p data-testid="book-res-agent" className="text-sm text-[color:var(--color-ink-soft)]">
                {t("res.agent", { agent: vm.link.agentName })}
              </p>
            ) : null}
          </div>
        </header>

        {selfTop ?? null}
        {vm.depCancel ? <BookDepCancel dc={vm.depCancel} vm={vm} /> : null}

        {vm.state === "PAY" ? (
          <section data-testid="book-pay" className={BOX}>
            <h1 className="text-lg font-semibold">{t("res.pay.title")}</h1>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-[color:var(--color-ink-soft)]">{t("res.total")}</span>
              <span data-testid="book-res-total" className="text-base font-semibold tabular-nums">
                {bookMoney(t, vm.totalSatang)}
              </span>
            </div>
            {pay && "amountSatang" in pay ? (
              <>
                <div className="flex items-baseline justify-between gap-3 border-t pt-3">
                  <span className="text-base font-semibold">{t("res.pay.amountNow")}</span>
                  <span data-testid="book-pay-amount" className="text-2xl font-semibold tabular-nums">
                    {bookMoney(t, pay.amountSatang)}
                  </span>
                </div>
                <img data-testid="book-pay-qr" src={pay.qrSvgDataUrl} alt={t("res.pay.amount", { amount: bookMoney(t, pay.amountSatang) })} className="mx-auto h-60 w-60 rounded-xl border bg-white p-2" />
                <p className="text-center text-sm">{t("res.pay.receiver", { name: pay.receiverName })}</p>
                {vm.payByLocal ? (
                  <p data-testid="book-pay-by" className="text-center text-base font-semibold text-[color:var(--color-danger)]">
                    {t("res.pay.payBy", { date: vm.payByDate ? formatYmd(vm.payByDate, names) : "", time: vm.payByLocal })}
                  </p>
                ) : null}
                <p className="text-sm text-[color:var(--color-ink-soft)]">{t("res.pay.note")}</p>
              </>
            ) : pay && pay.unavailable === "TOO_LATE" ? (
              <p data-testid="book-pay-too-late" role="alert" className={`${NOTE} border-[color:var(--color-danger)] text-[color:var(--color-danger)]`}>
                {t(la ? "la.payTooLate" : "res.pay.tooLate")}
              </p>
            ) : pay && pay.unavailable === "NOTHING_DUE" ? (
              <p data-testid="book-pay-nothing-due" className={NOTE}>
                {t("res.pay.nothingDue", { contact: bookContactText(vm.shop), code: vm.code })}
              </p>
            ) : pay && pay.unavailable === "AGENT_COLLECTS" ? (
              <p data-testid="book-pay-agent" className={NOTE}>
                {t("res.pay.agentCollects")}
              </p>
            ) : pay && pay.unavailable === "NOT_SHOP" ? (
              <p data-testid="book-pay-not-shop" className={NOTE}>
                {t("res.pay.notShop", { contact: bookContactText(vm.shop), code: vm.code })}
              </p>
            ) : (
              <p data-testid="book-pay-unavailable" className={NOTE}>
                {t("res.pay.unavailable")}
              </p>
            )}
            {vm.holdUntilLocal ? <p className="text-sm text-[color:var(--color-muted)]">{t(la ? "la.holdUntil" : "res.pay.holdUntil", { time: vm.holdUntilLocal })}</p> : null}
            <p className="text-sm text-[color:var(--color-muted)]">{t("checkout.receiptNote")}</p>
          </section>
        ) : null}

        {vm.state === "VOUCHER" && vm.voucher ? (
          <section data-testid="book-voucher" className={BOX}>
            <h1 className="text-lg font-semibold">{t("res.voucher.title")}</h1>
            <img data-testid="book-voucher-qr" src={vm.voucher.qrSvgDataUrl} alt={t("res.voucher.title")} className="mx-auto h-56 w-56 rounded-xl border bg-white p-2" />
            <p className="text-center text-sm text-[color:var(--color-ink-soft)]">{t("res.voucher.qrNote")}</p>
            <div className="flex items-baseline justify-between gap-3 border-t pt-3 text-sm">
              {/* มัดจำ 0% ของเรือ: ยังไม่มีเงิน ⇒ ไม่แสดง "จ่ายแล้ว ฿0.00" */}
              {la && vm.paidSatang === 0 ? null : <span>{t("res.pay.paid", { amount: bookMoney(t, vm.paidSatang) })}</span>}
              <span className="tabular-nums">{t("res.pay.outstanding", { amount: bookMoney(t, vm.outstandingSatang) })}</span>
            </div>
          </section>
        ) : null}

        {la && vm.dues && (vm.state === "PAY" || vm.state === "VOUCHER") && !vm.depCancel ? <BookResDues dues={vm.dues} vm={vm} /> : null}

        {vm.state === "EXPIRED" ? (
          <section data-testid="book-res-expired" role="status" className={BOX}>
            {/* TRIPS W1.4a ▸ เกิดอะไร · เงินอยู่ไหน · ทำอะไรต่อ (ใบสั่ง W1.4 §4.2 · ลิงก์ GET ไม่ต้องมี JS · ไม่สัญญาระยะเวลา OQ76) ◂ */}
            <h1 className="text-lg font-semibold">{t(la ? "la.expiredTitle" : ex ? "res.expiredTitle" : "res.expired")}</h1>
            {ex?.heldUntilLocal && ex.heldUntilDate ? <p data-testid="book-res-expired-when" className="text-base">{t(la ? "la.resExpiredWhen" : "res.expiredWhen", { time: ex.heldUntilLocal, date: formatYmd(ex.heldUntilDate, names) })}</p> : null}
            {ex && vm.paidSatang === 0 ? <p data-testid="book-res-expired-money" className="text-base">{t(la ? "la.resExpiredMoney" : "res.expiredMoney")}</p> : null}
            {/* TRIPS W1.4b2 Q3 ▸ มีก้อนเงินหลังหมดเวลา ⇒ ไม่บอกที่ว่างของรอบเดิม (ภาพ 25) ◂ */}
            {ex?.now && !ex.late && (ex.open || ex.now.state === "FULL" || ex.now.state === "CLOSED") ? (
              <p data-testid="book-res-expired-now" data-state={ex.now.state} className="text-base font-semibold">
                {ex.now.state === "CLOSED" ? t("res.expiredNowClosed") : ex.now.state === "FULL" ? t("res.expiredNowFull") : t(la ? "la.resNowOpen" : "res.expiredNowOpen", { n: ex.now.left })}
              </p>
            ) : null}
            {ex?.rehold ? (
              <div data-testid="book-res-rehold" className="flex flex-col gap-2">
                {ex.rehold.partial ? <p data-testid="book-res-rehold-partial" className={`${NOTE} border-[color:var(--color-danger)]`}>{t(la ? "la.resPartial" : "res.reholdPartial")}</p> : null}
                <a href={ex.rehold.href} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[color:var(--color-accent)] px-5 text-base font-semibold text-[color:var(--color-accent-fg)]">
                  {t(la ? "la.again" : "res.reholdSubmit")}
                </a>
                <p className="text-sm text-[color:var(--color-ink-soft)]">{t(la ? "la.resAgainNote" : "res.reholdNote")}</p>
              </div>
            ) : null}
            {/* TRIPS W1.4b2 ▸ ร้านรับเงินที่โอนหลังหมดเวลาแล้ว: ได้รับ · สถานะคืน · ติดต่อร้าน (แทนก้อน "โอนไปแล้ว?" · ไม่มีปุ่ม/ฟอร์ม · ไม่มีเลขอ้างอิง/เหตุ) ◂ */}
            {ex?.late ? (
              <div data-testid="book-res-late" role="status" className="flex flex-col gap-1.5 border-t pt-3">
                <h2 className="text-base font-semibold">{t("res.lateTitle")}</h2>
                <p data-testid="book-res-late-received" className="text-base">
                  {ex.late.status === "QUOTED" || ex.late.status === "APPROVED" ? t("res.lateRefund", { amount: bookMoney(t, ex.late.heldSatang) }) : t("res.lateReceived", { amount: bookMoney(t, ex.late.receivedSatang) })}
                </p>
                {ex.late.status ? (
                  <p data-testid="book-res-late-status" data-status={ex.late.status} className="text-base font-semibold">
                    {ex.late.status === "QUOTED" ? t("res.lateQuoted") : ex.late.status === "APPROVED" ? t("res.lateApproved") : t("res.lateDone", { amount: bookMoney(t, ex.late.refundedSatang) })}
                  </p>
                ) : null}
                <p data-testid="book-res-late-ask" className="text-sm text-[color:var(--color-ink-soft)]">
                  {bookReachText(vm.shop) ? t("res.lateAsk", { contact: bookReachText(vm.shop), code: vm.code }) : t("res.lateAskNoContact", { code: vm.code })}
                </p>
              </div>
            ) : (
            <div data-testid="book-res-expired-paid" className="flex flex-col gap-1 border-t pt-3">
              {ex ? <h2 className="text-base font-semibold">{t("res.expiredPaidTitle")}</h2> : null}
              <p data-testid="book-expired-contact" className="text-base">
                {t("res.expiredPaid", { contact: bookContactText(vm.shop), code: vm.code })}
              </p>
              {ex && !ex.agency ? <p className="text-sm text-[color:var(--color-ink-soft)]">{t("res.expiredPaidHow")}</p> : null}
            </div>
            )}
          </section>
        ) : null}
        {vm.state === "EXPIRED" && vm.expired?.full ? <BookFull full={vm.expired.full} locale={vm.locale} /> : null}
        {vm.state === "CANCELLED" && !vm.depCancel ? (
          <section data-testid="book-res-cancelled" role="status" className={BOX}>
            <h1 className="text-lg font-semibold">{t("res.cancelled")}</h1>
          </section>
        ) : null}
        {vm.state === "ENDED" ? (
          <section data-testid="book-res-ended" role="status" className={BOX}>
            <h1 className="text-lg font-semibold">{t("res.ended")}</h1>
          </section>
        ) : null}

        {(vm.state === "PAY" || vm.state === "VOUCHER") && !vm.depCancel ? (
          <section data-testid="book-todo" className={BOX}>
            <h2 className="text-base font-semibold">{t("todo.title")}</h2>
            <ul className="flex flex-col divide-y">
              {vm.todo.map((x) => (
                <li key={x.key} data-testid={`book-todo-${x.key}`} data-done={x.done ? "true" : "false"} className="flex items-center gap-3 py-2.5 text-sm">
                  <span aria-hidden="true" className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${x.done ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : ""}`}>
                    {x.done ? "✓" : ""}
                  </span>
                  <span className="min-w-0 flex-1">{"count" in x ? t(`todo.${x.key}`, { count: x.count, total: x.total }) : t(`todo.${x.key}`)}</span>
                  <span className="sr-only">{x.done ? t("todo.done") : t("todo.pending")}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-[color:var(--color-muted)]">{t("todo.later")}</p>
          </section>
        ) : null}

        {selfManage ?? null}

        <section className={BOX}>
          <h2 className="text-base font-semibold">{t("res.lines")}</h2>
          <BookLines lines={vm.lines} locale={vm.locale} la={la} />
          <div className="flex items-baseline justify-between gap-3 border-t pt-3">
            <span className="text-base font-semibold">{t("summary.total")}</span>
            <span className="text-lg font-semibold tabular-nums">{bookMoney(t, vm.totalSatang)}</span>
          </div>
        </section>

        {/* TRIPS W1.4b2 Q-B4 ▸ มีเงินหลังหมดเวลา ⇒ ไม่แสดงตาราง % คืน (ไม่ใช่กติกาของเงินนี้) ◂ */}
        {vm.expired?.late || vm.depCancel || (la && !vm.cancelRows.length && !vm.cancelUntil.length) ? null : (
        <section className={BOX}>
          {la ? <BookLaCancel rows={vm.cancelRows} locale={vm.locale} bare /> : <BookCancelRows rows={vm.cancelRows} locale={vm.locale} />}
          {vm.cancelUntil.length ? (
            <ul data-testid="book-cancel-until" className="flex flex-col gap-1 text-sm">
              {vm.cancelUntil.map((c, i) => (
                <li key={i}>{t(la ? "la.cancelUntil" : "cancel.until", { date: formatYmd(c.date, names), pct: c.pct })}</li>
              ))}
            </ul>
          ) : null}
        </section>
        )}

        <BookShopBox shop={vm.shop} locale={vm.locale} />
      </div>
    </BookShell>
  );
}

// TRIPS T1.6b ▸ ร้านยกเลิกรอบ (ใบสั่ง T1.6b §5.4 · J6 · ภาพ 07ง จอ 4): สถานะ + เส้นตายเท่านั้น — ลูกค้าเลือกเองไม่ได้ (OQ80) ⇒ ไม่มีฟอร์ม/ปุ่ม · SSR ใช้ได้เมื่อปิด JS
//   เหตุ = ข้อความมาตรฐานตามประเภท (OQ100 · ไม่ใช่ข้อความที่ร้านพิมพ์) · ไม่มีเลขคำขอ/ชื่อพนักงาน · ไม่สัญญาระยะเวลา (N14) ◂
/** ข้อความเหตุตามประเภท (คีย์ตายตัว · OQ100) ◂ */
const DC_KIND_KEY: Record<BookDepCancelVM["kind"], string> = { EXTERNAL: "res.depCancel.kind.EXTERNAL", MIN_NOT_MET: "res.depCancel.kind.MIN_NOT_MET", SHOP_FAULT: "res.depCancel.kind.SHOP_FAULT" };
function BookDepCancel({ dc, vm }: { dc: BookDepCancelVM; vm: BookReservationVM }) {
  const t = bookT(vm.locale);
  const names = bookDateNames(vm.locale);
  const reach = bookReachText(vm.shop);
  const money = dc.heldSatang > 0;
  const k = (key: string, vars?: Record<string, string | number>) => t(`res.depCancel.${key}`, vars);
  const contact = { contact: bookContactText(vm.shop), code: vm.code };
  const status = dc.state === "OVERDUE" ? (money ? "overdue" : "overdueNoMoney") : ({ REFUND_REVIEW: "review", REFUND_APPROVED: "approved", REFUND_DONE: "done", CLOSED: "closed", AGENT: "agent" } as Record<string, string>)[dc.state];
  const move = money ? "nextMove" : "nextMoveNoMoney";
  const next = dc.state !== "PENDING" ? null : dc.canMove ? (reach ? move : `${move}NoContact`) : money ? "nextRefund" : null; // มติรอบ 10 L8: ไม่มีเงิน + ไม่มี MOVE_DATE ⇒ ไม่มี -next · r4 V4: ไม่มีช่องทางติดต่อ (เงื่อนไขเดียวกับ ask) ⇒ คีย์ NoContact
  return (
    <section data-testid="book-res-depcancel" data-state={dc.state} data-kind={dc.kind} role="status" className={`${BOX} border-[color:var(--color-danger)]`}>
      <h1 data-testid="book-res-depcancel-title" className="flex items-start gap-2 text-lg font-semibold">
        <span aria-hidden="true" className="text-[color:var(--color-danger)]">⚠</span>
        <span className="min-w-0 break-words">{k("title", { date: formatYmd(vm.date, names) })}</span>
      </h1>
      <p data-testid="book-res-depcancel-reason" data-kind={dc.kind} className="text-base">{t(DC_KIND_KEY[dc.kind])}</p>
      {dc.state === "PENDING" || dc.state === "OVERDUE" ? <p data-testid="book-res-depcancel-money" className="text-base font-semibold">{money ? k("money", { amount: bookMoney(t, dc.heldSatang) }) : k("noMoney")}</p> : null}
      {next ? <p data-testid="book-res-depcancel-next" className="text-base">{k(next, contact)}</p> : null}
      {dc.state === "PENDING" ? <p data-testid="book-res-depcancel-deadline" className={`${NOTE} border-[color:var(--color-danger)]`}>{k(money ? "deadline" : "deadlineNoMoney", { date: dc.decideByDate ? formatYmd(dc.decideByDate, names) : "" })}</p> : null}
      {status ? (
        <p data-testid="book-res-depcancel-status" data-state={status} className="text-base font-semibold">
          {k(status, { amount: bookMoney(t, dc.refundSatang ?? 0) })}
        </p>
      ) : null}
      {dc.state !== "AGENT" ? <p data-testid="book-res-depcancel-ask" className="text-sm text-[color:var(--color-ink-soft)]">{reach ? k("ask", { contact: reach, code: vm.code }) : k("askNoContact", { code: vm.code })}</p> : null}
    </section>
  );
}

/** สภาพงวด → ข้อความ (คีย์ตรงตัว · สภาพที่ไม่รู้จัก ⇒ ไม่แสดง) */
const DUE_STATE_KEY: Record<string, string> = { PAID: "la.duePaid", OPEN: "la.dueOpen", PARTLY_PAID: "la.duePart", OVERDUE: "la.dueOverdue", WAIVED: "la.dueWaived" };
const DUE_OWING = new Set(["OPEN", "PARTLY_PAID", "OVERDUE"]);
/** TRIPS L1.5b2 ▸ กำหนดจ่ายของการจองเรือ: งวดจริงของการจอง (ยอด · จ่ายแล้ว · สภาพ จาก VM) · งวดยอด 0 ไม่แสดง · ยังไม่มีปุ่ม/QR จ่ายงวดถัดไป (L1.6) ⇒ บอกให้จ่ายกับร้าน ◂ */
function BookResDues({ dues, vm }: { dues: BookResDueVM[]; vm: BookReservationVM }) {
  const t = bookT(vm.locale);
  const names = bookDateNames(vm.locale);
  const full = !dues.some((d) => d.kind === "DEPOSIT"); // ดูจากข้อมูลดิบ (มัดจำ 0% ยังมีแถว DEPOSIT ⇒ ยอดนี้คือ "ส่วนที่เหลือ" ไม่ใช่จ่ายเต็ม)
  const shown = dues.filter((d) => (d.amountSatang > 0));
  if (!shown.length) return null;
  const owing = shown.some((d) => DUE_OWING.has(d.state));
  const reach = bookReachText(vm.shop);
  return (
    <section data-testid="book-res-dues" className={BOX}>
      <h2 className="text-lg font-semibold">{t("la.schedule")}</h2>
      <ul className="flex flex-col gap-3 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5">
        {shown.map((d, i) => {
          const balance = d.kind !== "DEPOSIT" && !full;
          const key = DUE_STATE_KEY[d.state];
          const tone = d.state === "PAID" ? "text-[color:var(--color-tag-green)]" : d.state === "OVERDUE" ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink-soft)]";
          const paid = t("la.duePart", { paid: bookMoney(t, d.paidSatang) });
          return (
            <li key={i} data-testid={`book-res-due-${i}`} data-kind={d.kind} data-state={d.state} className="flex items-baseline justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div>{t(balance ? "la.balance" : full ? "la.dueFull" : "la.dueDeposit")}</div>
                {balance ? <div className="text-[color:var(--color-muted)]">{t("la.dueBy", { date: formatYmd(d.dueLocal, names, false) })}</div> : null}
                {d.state === "OVERDUE" && d.paidSatang > 0 ? <div className="font-semibold tabular-nums text-[color:var(--color-ink-soft)]">{paid}</div> : null}
                {key ? <div className={`font-semibold tabular-nums ${tone}`}>{d.state === "PARTLY_PAID" ? paid : t(key)}</div> : null}
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{bookMoney(t, d.amountSatang)}</span>
            </li>
          );
        })}
      </ul>
      {vm.state === "VOUCHER" && owing ? (
        <p data-testid="book-res-balance-how" className="break-words text-sm">
          {reach ? t("la.balanceHow", { contact: reach, code: vm.code }) : t("la.balanceHowBare", { code: vm.code })}
        </p>
      ) : null}
    </section>
  );
}
