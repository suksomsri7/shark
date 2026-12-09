// components/book/BookProduct.tsx — หน้าสินค้าทัวร์ `/book/[shop]/t/[productSlug]` (ภาพ 19 จอใหญ่ · ภาพ 01ก มือถือ) · RUN TRIPS W1.1a
// แสดงผลเท่านั้น: ปฏิทินที่ว่างจริง · วันที่เลือก · ตารางราคาต่อหน่วย · เนื้อหาร้าน · (W1.2) แผงเลือกคน/รับส่ง/เสริม + สรุป + ถือที่ เมื่อปุ่มจองเปิด
// จอใหญ่ (xl ขึ้นไป) = สองคอลัมน์ + แผงสรุปติดจอ 430 · เล็กกว่านั้น = คอลัมน์เดียว + แถบล่างติดจอ · ไม่มีตรรกะธุรกิจ/นาฬิกา/การคิดเงินในไฟล์นี้
// วันเดียวหลายรอบ: หัวหน้า · ตารางราคา · ราคาเริ่มต้น อ้างรอบที่ VM ทำเครื่องหมาย selected รอบเดียวเสมอ — รอบอื่นเลือกด้วยลิงก์ `?t=` (ตัวอ้างเวลา ไม่ใช่ id)
import { formatYmd } from "@/components/trips/trips-shared";
import { bookSelectHref } from "@/lib/platform/trips-book-core";
import { bookHref, type BookCarry, type BookProductVM } from "@/lib/platform/trips-public-core";
import { BookCalendar } from "./BookCalendar";
import { BookFull } from "./BookFull"; // TRIPS W1.4a ▸ ◂
import { BookSection, BookUntranslated, shopLang } from "./BookContent";
import { BookCancel, BookPrices, bookMoney } from "./BookPrices";
import { BookSelectAnchor, BookSelectBottom, BookSelectPanel, BookSummaryPanel, type BookSelectData } from "./BookSelect";
import { BookShell } from "./BookShell";
import { bookDateNames, bookGmtOffset, bookLiveText, bookT } from "./book-i18n";
import { BookLive, BookTzDevice, type BookLiveProps as LiveProps } from "./BookLive"; // TRIPS W1.5b ▸ ◂

const CTA = "inline-flex min-h-12 items-center justify-center rounded-xl bg-[color:var(--color-accent)] px-5 text-base font-semibold text-[color:var(--color-accent-fg)] disabled:cursor-not-allowed disabled:opacity-50";
const BADGE = "inline-flex w-fit items-center rounded-lg border px-2.5 py-1 text-sm font-medium group-data-[state=LOW]:border-dashed group-data-[state=LOW]:border-[color:var(--color-danger)] group-data-[state=LOW]:text-[color:var(--color-danger)]";

const SLOT = "group flex flex-col gap-1.5 rounded-xl border p-3 data-[selected=true]:border-2 data-[selected=true]:border-[color:var(--book-accent-line,var(--color-accent))]";
const PICK = "inline-flex min-h-11 w-fit max-w-full items-center rounded-lg border px-3 text-sm font-medium text-[color:var(--book-accent-ink,var(--color-accent))] hover:border-[color:var(--color-accent)]";

/**
 * select = แผงเลือกคน/รับส่ง/เสริม + สรุป + ถือที่ (W1.2 · มีเมื่อปุ่มจองเปิด) · ไม่มี ⇒ หน้าอ่านอย่างเดียวแบบ W1.1
 * closed = platform ปิดการถือของร้านนี้ (เวลาถือสั้นเกิน · มติ Y1) ⇒ แสดงแบบปิดจอง "ติดต่อร้าน"
 */
export function BookProduct({ vm, carry, select, closed: closedByHold, live, agent }: { vm: BookProductVM; carry: BookCarry; select?: BookSelectData | null; closed?: boolean; live?: Omit<LiveProps, "text"> | null; agent?: { name: string } | null /* TRIPS A1.8b ◂ */ }) {
  const t = bookT(vm.locale);
  const names = bookDateNames(vm.locale);
  const shop = vm.shop.slug;
  const slug = vm.product.slug;
  const sel = vm.selected;
  const chosen = sel?.slots.find((s) => s.selected) ?? null;
  const price = sel?.price ?? null;
  /** วันนั้นมีมากกว่า 1 รอบ ⇒ แสดงตัวเลือกรอบ (รอบที่ขายได้ทุกรอบกดเลือกได้ · W1.5b r6 T2) และพาตัวอ้างรอบไปกับลิงก์สลับภาษา */
  const multi = (sel?.slots.length ?? 0) > 1;
  // TRIPS W1.5b r6 T2 ▸ ลิงก์ปัก `t` ของรอบที่ขายไม่ได้ ⇒ ข้อความใต้ปุ่มตามสภาพจริงของรอบนั้น (ไม่ใช่ "ยังไม่เปิดจองออนไลน์") ◂
  const pinned = chosen && !chosen.selectable && (chosen.state === "FULL" || chosen.state === "CLOSED" || chosen.state === "NOT_RUNNING") ? chosen : null;
  const PINNED = { FULL: "cta.pinned.FULL", CLOSED: "cta.pinned.CLOSED", NOT_RUNNING: "cta.pinned.NOT_RUNNING" } as const;
  const pinnedNote = pinned ? t(PINNED[pinned.state as keyof typeof PINNED], { time: pinned.timeText, next: t(sel?.slots.some((s) => s.selectable) ? "cta.pinned.other" : "cta.pinned.date") }) : null;
  /** ร้านปิดปุ่มจองออนไลน์ / สินค้าที่ร้านต้องยืนยันก่อน (มติ R7 R8) ⇒ บอกให้ติดต่อร้าน */
  const closed = closedByHold === true || vm.cta.reason === "BOOKING_OFF" || vm.cta.reason === "SHOP_CONFIRMS";
  const view = { a: carry.a, s: carry.s ?? null, m: vm.month, d: sel?.date ?? null, t: multi ? (chosen?.token ?? null) : null };
  // TRIPS W1.4a ▸ มีก้อนรอบเต็ม ⇒ ลิงก์สลับภาษาคงวันที่ขอและจำนวนคน (มติ E6) · แถบสรุปบอกวันที่ของรอบที่จะถือ (E1 · หน้าอาจเลือกวันอื่นแทนวันที่เต็ม) ◂
  const full = vm.full;
  const fullLang = (lang: "th" | "en") => bookSelectHref(shop, { productSlug: slug, query: { lang, m: vm.month, d: full?.date ?? "", ...(full?.keep ?? {}) } });
  const holdDate = full && select?.summary ? <p data-testid="book-hold-date" className="text-sm font-semibold">{t("full.holdDate", { date: formatYmd(select.summary.date, names) })}</p> : null;
  /** "YYYY-MM-DD HH:MM" (เวลาร้านจาก VM) ⇒ วันแบบอ่านง่าย + เวลา */
  const closeText = (cutoffLocal: string): string => {
    const [ymd, hm] = cutoffLocal.split(" ");
    return `${formatYmd(ymd ?? "", names)} ${hm ?? ""}`.trim();
  };

  return (
    <BookShell
      brand={vm.shop}
      locale={vm.locale}
      agent={agent ?? null}
      homeHref={bookHref(shop, null, { lang: carry.lang, a: carry.a, s: carry.s ?? null })}
      langHrefs={full ? { th: fullLang("th"), en: fullLang("en") } : { th: bookHref(shop, slug, { ...view, lang: "th" }), en: bookHref(shop, slug, { ...view, lang: "en" }) }}
      bottomBar
    >
      <article data-testid="book-product" className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_430px] xl:gap-10">
        <div className="flex min-w-0 flex-col gap-5">
          <header className="flex flex-col gap-2">
            <h1 data-testid="book-title" lang={vm.product.title.fallback ? "th" : vm.locale} className="break-words text-2xl font-semibold lg:text-3xl">
              {vm.product.title.text}
            </h1>
            {vm.product.title.fallback ? <BookUntranslated locale={vm.locale} /> : null}
            {chosen ? (
              <p data-testid="book-meta" className="flex flex-wrap gap-x-3 gap-y-1 text-base text-[color:var(--color-ink-soft)]">
                <span>{chosen.timeText}</span>
                {chosen.optionName.text ? <span lang={shopLang(chosen.optionName, vm.locale)}>{chosen.optionName.text}</span> : null}
                <span>{t("product.capacity", { n: chosen.capacity })}</span>
              </p>
            ) : null}
            {vm.product.summary.text ? (
              <p lang={shopLang(vm.product.summary, vm.locale)} className="whitespace-pre-line break-words text-base text-[color:var(--color-ink-soft)]">
                {vm.product.summary.text}
              </p>
            ) : null}
            {vm.product.summary.text && vm.product.summary.fallback && !vm.product.title.fallback ? <BookUntranslated locale={vm.locale} /> : null}
          </header>

          {vm.requestedUnavailable ? (
            <p data-testid="book-requested-unavailable" role="status" className="rounded-xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-danger)]">
              {t("unavailable.requested")}
            </p>
          ) : null}

          {/* TRIPS W1.4a ▸ ก้อนรอบเต็มของวันที่ขอ (ทางเลือกเป็นลิงก์ · ไม่ต้องมี JS) ◂ · W1.5a G1: มีก้อน + แผงเลือก ⇒ #book-select ครอบตั้งแต่ก้อน */}
          <BookSelectAnchor on={!!(vm.full && select)}>
            {vm.full ? <BookFull full={vm.full} locale={vm.locale} /> : null}
            <BookCalendar vm={vm} carry={carry} />
            {live ? <BookLive {...live} text={bookLiveText(vm.locale)} /> : null}
            {select ? <BookSelectPanel data={select} locale={vm.locale} anchor={!vm.full} /> : null}
          </BookSelectAnchor>
          {sel ? <BookPrices price={price} locale={vm.locale} /> : null}
          <BookSection testId="book-itinerary" title={t("product.itinerary")} value={vm.product.itinerary} locale={vm.locale} />
          <BookSection testId="book-includes" title={t("product.includes")} value={vm.product.includes} locale={vm.locale} />
          <BookSection testId="book-meeting" title={t("product.meeting")} value={vm.product.meeting} locale={vm.locale} />
        </div>

        <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <div data-testid="book-selected" className="flex flex-col gap-4 rounded-2xl border bg-[color:var(--color-surface)] p-5">
            <h2 className="text-lg font-semibold">{t("product.summary")}</h2>
            {sel ? (
              <div className="flex flex-col gap-3">
                <p data-testid="book-selected-date" className="text-xl font-semibold">
                  {formatYmd(sel.date, names)}
                </p>
                {multi ? <h3 className="text-base font-semibold">{t("slot.title")}</h3> : null}
                <ul className="flex flex-col gap-3">
                  {sel.slots.map((s, i) => (
                    <li key={i} data-testid={`book-slot-${i}`} data-state={s.state} data-selected={multi && s.selected ? "true" : "false"} className={SLOT}>
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-base font-semibold">{s.timeText}</span>
                        <span className={BADGE}>{t(`slotState.${s.state}`, { n: s.left ?? 0 })}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[color:var(--color-ink-soft)]">
                        {s.optionName.text ? <span lang={shopLang(s.optionName, vm.locale)}>{s.optionName.text}</span> : null}
                        <span>{t("product.capacity", { n: s.capacity })}</span>
                      </div>
                      {s.optionName.text && s.optionName.fallback ? <BookUntranslated locale={vm.locale} /> : null}
                      {s.guaranteed ? <div className="text-sm font-medium">{t("slot.guaranteed")}</div> : null}
                      <div className="text-sm text-[color:var(--color-ink-soft)]">{t("slot.closesAt", { at: closeText(s.cutoffLocal) })}</div>
                      {s.from ? <div className="text-sm font-medium tabular-nums">{s.from.unitSatang === 0 ? t("pax.free") : t("slot.from", { amount: bookMoney(t, s.from.unitSatang) })}</div> : null}
                      {multi && s.selected ? (
                        <div aria-current="true" className="text-sm font-semibold text-[color:var(--book-accent-ink,var(--color-accent))]">
                          {t("slot.chosen")}
                        </div>
                      ) : null}
                      {multi && !s.selected && s.selectable && s.token ? (
                        <a href={bookHref(shop, slug, { lang: carry.lang, a: carry.a, s: carry.s ?? null, m: vm.month, d: sel.date, t: s.token })} aria-label={t("slot.choose", { time: s.timeText })} className={PICK}>
                          {t("slot.pick")}
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {sel.moreSlots > 0 ? <p className="text-sm text-[color:var(--color-muted)]">{t("slot.more", { n: sel.moreSlots })}</p> : null}
                {price?.headline ? (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t pt-3">
                    <span className="text-sm text-[color:var(--color-ink-soft)]">{t("price.from")}</span>
                    <span className="text-xl font-semibold tabular-nums">{bookMoney(t, price.headline.unitSatang)}</span>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-base text-[color:var(--color-ink-soft)]">{t("product.noDates")}</p>
            )}
            {select ? (
              <div className="border-t pt-4">
                {holdDate}
                <BookSummaryPanel data={select} locale={vm.locale} />
              </div>
            ) : (
              <>
                <button data-testid="book-cta" type="button" disabled className={`${CTA} w-full`}>
                  {t("cta.continue")}
                </button>
                {closed ? (
                  <p data-testid="book-closed" role="status" className="text-sm font-medium text-[color:var(--color-ink-soft)]">
                    {t("select.closed")}
                  </p>
                ) : (
                  <p data-testid="book-cta-note" className="text-sm text-[color:var(--color-ink-soft)]">
                    {pinnedNote ?? t("cta.notYet")}
                  </p>
                )}
              </>
            )}
            {price ? (
              <div className="border-t pt-4">
                <BookCancel ladder={price.cancelLadder} locale={vm.locale} />
              </div>
            ) : null}
            <p data-testid="book-tz-note" className="break-words border-t pt-4 text-sm text-[color:var(--color-muted)]">
              {t("tz.note", { zone: vm.tz.name, offset: bookGmtOffset(vm.tz.offsetMin) })}
              {live ? <BookTzDevice departAtMs={live.departAtMs} offsetMin={vm.tz.offsetMin} text={t("tz.device")} /> : null}
            </p>
          </div>
        </aside>
      </article>

      {/* แถบล่างติดจอ (จอเล็กกว่า xl): ราคาเริ่มต้นต่อคน + ปุ่มหลัก (ยังปิด) — เปลือกเว้นท้ายหน้าไว้แล้ว ไม่บังเนื้อหา */}
      <div data-testid="book-bottom-bar" data-book-bottombar className="fixed inset-x-0 bottom-0 z-10 border-t bg-[color:var(--color-surface)] px-4 py-3 xl:hidden">
        {select ? <>{holdDate}<BookSelectBottom data={select} locale={vm.locale} /></> : (
        <div className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3">
          <div className="min-w-0">
            {price?.headline ? (
              <div className="flex flex-col">
                <span className="text-sm text-[color:var(--color-ink-soft)]">{t("price.from")}</span>
                <span className="text-lg font-semibold tabular-nums">{bookMoney(t, price.headline.unitSatang)}</span>
              </div>
            ) : (
              <span className="text-sm text-[color:var(--color-ink-soft)]">{t("cta.notYet")}</span>
            )}
          </div>
          <button type="button" disabled className={`${CTA} shrink-0`}>
            {t("cta.continue")}
          </button>
        </div>
        )}
      </div>
    </BookShell>
  );
}
