// components/book/BookFlowParts.tsx — ชิ้นส่วนร่วมของเส้นจอง (ขั้นตอน · ผู้ขาย · บรรทัดราคา · กล่องผิดพลาด · ช่องซ่อนของฟอร์ม) · RUN TRIPS W1.2a
// แสดงผลเท่านั้น: ทุกยอดเป็นสตางค์จำนวนเต็มจาก VM (บริการราคา/snapshot) จัดรูปด้วย formatBaht ผ่าน bookMoney — ไฟล์นี้ไม่บวก/คูณ/ปัดเงิน
import type { BookCabinLineVM, BookDueVM, BookErrorCode, BookFormField, BookLineVM, BookShopInfo, BookSummaryVM } from "@/lib/platform/trips-book-core";
import type { BookLocale } from "@/lib/platform/trips-public-core";
import { shopLang } from "./BookContent";
import { bookMoney } from "./BookPrices";
import { formatYmd } from "@/components/trips/trips-shared";
import { bookDateNames, bookNights, bookRangeText, bookT } from "./book-i18n";

export const BOOK_STEP_KEYS = ["select", "details", "pay", "done"] as const;
export type BookStepKey = (typeof BOOK_STEP_KEYS)[number];

/** แถบขั้นตอน 4 ขั้น (ภาพ 01) — ขั้นปัจจุบันมี aria-current · `la` = ทางเรือ (ขั้นแรก "เลือกเคบิน") */
export function BookSteps({ current, locale, la }: { current: BookStepKey; locale: BookLocale; la?: boolean }) {
  const t = bookT(locale);
  const at = BOOK_STEP_KEYS.indexOf(current);
  return (
    <nav data-testid="book-steps" aria-label={t("steps.label")}>
      <ol className="grid grid-cols-4 gap-1.5">
        {BOOK_STEP_KEYS.map((k, i) => (
          <li key={k} aria-current={i === at ? "step" : undefined} className="flex flex-col gap-1">
            <span className={`h-1 rounded-full ${i <= at ? "bg-[color:var(--color-ink)]" : "bg-[color:var(--color-surface-3,#e5e7eb)]"}`} />
            <span className={`text-sm ${i === at ? "break-words font-semibold" : "truncate text-[color:var(--color-muted)]"}`}>{la && k === "select" ? t("la.stepSelect") : t(`steps.${k}`)}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** ผู้ขาย (มติ R13): ชื่อร้าน + ช่องทางติดต่อที่ร้านตั้ง (ว่าง = ไม่แสดง) + เลขใบอนุญาต (ถ้ามี) */
export function BookShopBox({ shop, licenseNo, locale }: { shop: BookShopInfo; licenseNo?: string | null; locale: BookLocale }) {
  const t = bookT(locale);
  return (
    <section data-testid="book-shop" className="rounded-2xl border bg-[color:var(--color-surface)] p-4 text-sm">
      <h2 className="text-sm font-semibold text-[color:var(--color-ink-soft)]">{t("shop.title")}</h2>
      <p className="mt-1 break-words text-base font-semibold">{shop.name}</p>
      <ul className="mt-1 flex flex-col gap-0.5 text-[color:var(--color-ink-soft)]">
        {shop.contact.phone ? <li className="break-words">{t("shop.phone", { v: shop.contact.phone })}</li> : null}
        {shop.contact.line ? <li className="break-words">{t("shop.line", { v: shop.contact.line })}</li> : null}
        {shop.address ? <li className="break-words">{t("shop.address", { v: shop.address })}</li> : null}
        {licenseNo ? <li className="break-words">{t("checkout.license", { no: licenseNo })}</li> : null}
      </ul>
    </section>
  );
}

/** ข้อความติดต่อร้านบรรทัดเดียว (ชื่อ · เบอร์ · LINE) */
/** T0.4d G4: ทางติดต่อร้านของ SLOT_BUSY — ไม่มีทั้งเบอร์และ LINE (X30) ⇒ "" (BookError ตัดวลีติดต่อ · ไม่ส่งชื่อร้านลอย ๆ) */
export const bookReachText = (shop: BookShopInfo): string => (shop.contact.phone || shop.contact.line ? bookContactText(shop) : "");
export function bookContactText(shop: BookShopInfo): string {
  return [shop.name, shop.contact.phone, shop.contact.line ? `LINE ${shop.contact.line}` : null].filter((x): x is string => typeof x === "string" && x !== "").join(" · ");
}

/** บรรทัดราคา (ใบเสนอราคา/snapshot) — บรรทัด VAT ใช้ป้ายจากไฟล์ภาษา · เงินเก็บแทนมีป้ายกำกับ */
export function BookLines({ lines, locale, la }: { lines: BookLineVM[]; locale: BookLocale; /** หน้าเรือ: มัดจำอาจไม่รวมเงินเก็บแทน ⇒ ป้ายไม่บอกเวลาจ่าย */ la?: boolean }) {
  const t = bookT(locale);
  return (
    <ul className="flex flex-col divide-y">
      {lines.map((l, i) =>
        l.kind === "AGENT_DISCOUNT" ? (
          // TRIPS A1.8b ▸ ส่วนลดจากคอมฯ ของลิงก์ (D2: ไม่แสดงชื่อ ⇒ "ส่วนลดพิเศษ") — ยอดติดลบจากตัวโหลด · ไม่มีอัตราคอมฯ ◂
          <li key={i} data-testid="book-agent-discount" data-kind={l.kind} className="-mx-2 flex items-baseline justify-between gap-3 rounded-lg bg-[color:var(--color-surface-2)] px-2 py-2 text-sm">
            <span lang={l.label.text ? shopLang(l.label, locale) : locale} className="min-w-0 break-words">
              {l.label.text ? t("summary.agentDiscount", { agent: l.label.text }) : t("summary.agentDiscountAnon")}
            </span>
            <span className="shrink-0 font-medium tabular-nums">−{bookMoney(t, l.discountSatang ?? 0)}</span>
          </li>
        ) : (
        <li key={i} data-testid={`book-summary-line-${i}`} data-kind={l.kind} className="flex items-baseline justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <span lang={l.kind === "VAT" ? locale : shopLang(l.label, locale)} className="break-words">
              {l.kind === "VAT" ? t("summary.vat") : (l.label.text ?? "")}
            </span>
            {l.kind !== "VAT" && l.qty > 1 ? <span className="ml-1 text-[color:var(--color-muted)] tabular-nums">{t("summary.lineQty", { qty: l.qty, unit: bookMoney(t, l.unitSatang) })}</span> : null}
            {l.passThrough ? <div className="text-sm text-[color:var(--color-muted)]">{t(la ? "la.passThrough" : "price.passThrough")}</div> : null}
          </div>
          <span className="shrink-0 font-medium tabular-nums">{l.amountSatang === 0 ? t("pax.free") : bookMoney(t, l.amountSatang)}</span>
        </li>
        ),
      )}
    </ul>
  );
}

/** กล่องผิดพลาด (รหัสในรายการเท่านั้น · ข้อความจากไฟล์ภาษา · ไม่มีรหัสดิบบนจอ) */
export function BookError({ id, code, fields, locale, wait, contact, la }: { id?: string; code: BookErrorCode; fields?: readonly BookFormField[]; locale: BookLocale; wait?: number; contact?: string; /** หน้าเรือ: ถ้อยคำกลาง ไม่บอกว่ามีคนถือ */ la?: boolean }) {
  const t = bookT(locale);
  // T0.4d D1/G4: SLOT_BUSY = นาทีที่รอ (พารามิเตอร์ r ที่ตรวจแล้ว · ไม่มี ⇒ ไม่มีนาที) + ทางติดต่อร้าน (ไม่มีเบอร์/LINE ⇒ ตัดวลีติดต่อทั้งวลี)
  const busyKey = contact ? (wait ? "err.SLOT_BUSY" : "err.slotBusyLater") : wait ? "err.slotBusyBare" : "err.slotBusyLaterBare";
  const laKey = code === "SLOT_BUSY" ? (contact ? (wait ? "la.busy" : "la.busyLater") : wait ? "la.busyBare" : "la.busyLaterBare") : code === "SOLD_OUT" ? "la.soldOut" : null;
  const msg = la && laKey ? t(laKey, { minutes: wait ?? "", contact: contact ?? "" }) : code === "DONE" ? t("err.BUSY") : code === "SLOT_BUSY" ? t(busyKey, { minutes: wait ?? "", contact: contact ?? "" }) : t(`err.${code}`);
  return (
    <div id={id} data-testid="book-error" data-code={code} role="alert" className="rounded-xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-danger)]">
      <p>{msg}</p>
      {fields && fields.length ? <p className="mt-1 font-medium">{fields.map((f) => t(`field.${f}`)).join(" · ")}</p> : null}
    </div>
  );
}

/** ช่องซ่อนของฟอร์ม (ค่าที่ตรวจรูปแล้วจาก VM/พารามิเตอร์ของหน้า) */
export function BookHidden({ q }: { q: Record<string, string> }) {
  return (
    <>
      {Object.entries(q).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
    </>
  );
}

/** งวดที่มียอดจริง (ร้านตั้งมัดจำ 0% ⇒ บริการส่งงวดวันนี้ยอด 0 มาด้วย — ไม่แสดง) */
const realDues = (schedule: BookSummaryVM["schedule"]): BookDueVM[] => (schedule ?? []).filter((d) => (d.amountSatang > 0));
/** งวดที่ต้องจ่ายวันนี้ (ไม่มีวันครบ = จ่ายตอนจอง) — ไม่มี/ยอด 0 ⇒ null */
const todayDue = (schedule: BookSummaryVM["schedule"]): BookDueVM | null => realDues(schedule).find((d) => d.dueLocal === null) ?? null;

/** กำหนดจ่ายของหน้าเรือ (งวดจากใบเสนอของบริการตรงตัว · งวดเดียว = จ่ายเต็มวันนี้) */
export function BookSchedule({ schedule, locale }: { schedule: BookSummaryVM["schedule"]; locale: BookLocale }) {
  const t = bookT(locale);
  const names = bookDateNames(locale);
  const dues = realDues(schedule);
  if (!dues.length) return null;
  return (
    <section data-testid="book-schedule" className="flex flex-col gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5">
      <h3 className="text-sm font-semibold">{t("la.schedule")}</h3>
      <ul className="flex flex-col gap-2">
        {dues.map((d, i) => (
          <li key={i} data-testid={`book-due-${i}`} data-kind={d.kind} className="flex items-baseline justify-between gap-3 text-sm">
            <div className="min-w-0">
              <div className={d.dueLocal === null ? "font-semibold" : undefined}>{d.dueLocal !== null ? t("la.balance") : t(d.kind === "DEPOSIT" ? "la.depositToday" : "la.fullToday")}</div>
              {d.dueLocal !== null ? <div className="text-[color:var(--color-muted)]">{t("la.dueBy", { date: formatYmd(d.dueLocal, names, false) })}</div> : null}
            </div>
            <span className="shrink-0 font-semibold tabular-nums">{bookMoney(t, d.amountSatang)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** มียอดต้องจ่ายวันนี้ไหม (มัดจำ 0% ⇒ ไม่มี — ปุ่มยืนยันต้องไม่พูดว่าไปหน้าจ่ายเงิน) */
export const bookPaysToday = (summary: BookSummaryVM): boolean => todayDue(summary.schedule) !== null;

/** ยอดของแถบล่างหน้าเรือ: ที่ต้องจ่ายวันนี้ + ยอดรวม · ไม่มีงวดวันนี้ ⇒ ยอดรวม · `row` = แถวเหนือปุ่มของหน้ายืนยัน (ภาพ 03ข) */
export function BookPayNow({ summary, locale, row }: { summary: BookSummaryVM; locale: BookLocale; row?: boolean }) {
  const t = bookT(locale);
  const due = todayDue(summary.schedule);
  return (
    <div className={row ? "flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5" : "flex flex-col"}>
      <span data-testid="book-bar-label" className="text-sm text-[color:var(--color-ink-soft)]">
        {!due ? t("summary.total") : due.kind === "DEPOSIT" ? t("la.barDeposit", { total: bookMoney(t, summary.totalSatang) }) : t("la.barFull")}
      </span>
      <span data-testid="book-bar-amount" className="text-lg font-semibold tabular-nums">{due ? bookMoney(t, due.amountSatang) : bookMoney(t, summary.totalSatang)}</span>
    </div>
  );
}

/** "4 คืน · ออกเรือ 08:00" ของทริปเรือ */
export function bookLaTimes(date: string, endDate: string | null, timeText: string, locale: BookLocale): string {
  const t = bookT(locale);
  const nights = bookNights(date, endDate);
  return [nights ? t("la.nights", { n: nights }) : "", bookLaDeparts(timeText, locale)].filter(Boolean).join(" · ");
}
/** "ออกเรือ 08:00" (ส่วนก่อน "–" ของช่วงเวลา) */
export const bookLaDeparts = (timeText: string, locale: BookLocale): string => bookT(locale)("la.departs", { time: timeText.split("–")[0] ?? timeText });

/** "เคบิน D1, D3 · ดีลักซ์" (หนึ่งการจอง = ประเภทเดียว) — ไม่มีเคบิน ⇒ ไม่แสดง */
export function BookCabinLine({ cabins, locale, testId, className }: { cabins: BookCabinLineVM[]; locale: BookLocale; testId?: string; className: string }) {
  const t = bookT(locale);
  const first = cabins[0];
  if (!first) return null;
  return (
    <p data-testid={testId} lang={shopLang(first.typeName, locale)} className={`break-words ${className}`}>
      {t("la.cabinLine", { codes: cabins.map((c) => c.code).join(", "), type: first.typeName.text ?? "" })}
    </p>
  );
}

/** การ์ด "เคบินที่ถือไว้ให้คุณ" ของหน้ายืนยัน + ปุ่มเปลี่ยน — ฟอร์มแยกจากฟอร์มผู้จอง: ปล่อยที่ถือก่อนแล้วกลับหน้าเลือกเคบิน (ใช้ได้เมื่อปิด JS) */
export function BookHeldCabin({ cabins, date, endDate, locale, change }: { cabins: BookCabinLineVM[]; date: string; endDate: string | null; locale: BookLocale; change: (formData: FormData) => void | Promise<void> }) {
  const t = bookT(locale);
  return (
    <section data-testid="book-held" className="flex flex-col gap-3 rounded-2xl border bg-[color:var(--color-surface)] p-5">
      <h2 className="text-base font-semibold">{t("la.heldTitle")}</h2>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <div className="min-w-0">
          <BookCabinLine cabins={cabins} locale={locale} className="text-lg font-semibold" />
          <p className="text-sm text-[color:var(--color-ink-soft)]">{bookRangeText(date, endDate, locale, true)}</p>
        </div>
        <form action={change}>
          <BookHidden q={{ lang: locale }} />
          <button data-testid="book-change-cabin" type="submit" aria-describedby="book-change-note" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border bg-[color:var(--color-surface)] px-5 text-base font-semibold">
            {t("la.change")}
          </button>
        </form>
      </div>
      <p id="book-change-note" className="text-sm text-[color:var(--color-muted)]">{t("la.changeNote")}</p>
    </section>
  );
}

/** ตารางยกเลิกของหน้าเรือ (ถ้อยคำ "ของยอดที่จ่ายแล้ว") — ไม่มีบรรทัด ⇒ ไม่แสดงทั้งส่วน · `bare` = อยู่ในกล่องของตัวเอง (ไม่มีเส้นคั่น) */
export function BookLaCancel({ rows, locale, bare }: { rows: BookSummaryVM["cancelRows"]; locale: BookLocale; bare?: boolean }) {
  const t = bookT(locale);
  if (!rows.length) return null;
  return (
    <section data-testid="book-cancel" className={bare ? undefined : "border-t pt-4"}>
      <h2 className="text-base font-semibold">{t("cancel.title")}</h2>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm text-[color:var(--color-ink-soft)]">
        {rows.map((r, i) => (
          <li key={i}>{r.kind === "FROM_DAYS" ? t("la.cancelRow", { days: r.days, pct: r.pct }) : r.kind === "LATER_PCT" ? t("la.cancelLast", { pct: r.pct }) : t("cancel.noRefund")}</li>
        ))}
      </ul>
    </section>
  );
}
