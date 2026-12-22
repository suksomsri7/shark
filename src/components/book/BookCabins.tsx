// components/book/BookCabins.tsx — หน้าเรือ `/book/[shop]/l/[productSlug]` (ภาพ 03ก): รอบ → ผังเคบิน → ราคาต่อประเภท → จำนวนคน → สรุป/กำหนดจ่าย → ถือเคบิน · RUN TRIPS L1.5b1
// ใช้ได้โดยไม่มี JS: รอบ/เคบิน/เดือน = ลิงก์ · ปุ่ม − + = ฟอร์ม GET · ถือเคบิน = <form action={server action}> (nonce + ยอดที่เห็น)
// 🔴 ลูกค้าเห็นแค่ ว่าง/เลือกแล้ว/ไม่ว่าง (ปิด/ถือ/ขาย = รูปเดียว) · ยอดทุกตัวจาก VM/ใบเสนอ — ไฟล์นี้ไม่คิดเงิน (งวดจ่ายอยู่ที่ BookFlowParts)
import { bookHref, type BookText } from "@/lib/platform/trips-public-core";
import { bookSelectHref, selectionQuery, selectionWithPax, type BookCabinVM, type BookErrorCode, type BookFormField, type BookLaDepartureVM, type BookLiveaboardVM, type BookSummaryVM } from "@/lib/platform/trips-book-core";
import { cabinOpen, cabinQuery, cabinToggle, type BookCabinPick } from "./BookCabinPick";
import { BookSection, BookUntranslated, shopLang } from "./BookContent";
import { BookError, BookHidden, BookLaCancel, BookLines, BookPayNow, BookSchedule, bookContactText, bookReachText } from "./BookFlowParts";
import { bookMoney } from "./BookPrices";
import { BookShell } from "./BookShell";
import { bookGmtOffset, bookMonthTitle, bookNights, bookRangeText, bookT, type BookT } from "./book-i18n";

export type BookCabinsData = {
  vm: BookLiveaboardVM;
  productSlug: string;
  /** ภาษาจากลิงก์ (null = ตามเครื่อง) + รหัสพนักงานขาย — พาไปทุกลิงก์ของหน้า */
  carry: { lang: string | null; s: string | null };
  pick: BookCabinPick;
  summary: BookSummaryVM | null;
  nonce: string | null;
  error: { code: BookErrorCode; fields: BookFormField[]; holdLimited?: true; wait?: number } | null;
  /** เคบินไม่ว่างเพราะการกดถือเมื่อครู่ไม่สำเร็จ (`e=CABIN_TAKEN`) — ไม่ใช่แค่เปิดลิงก์ (ลูกค้าอาจกำลังถือเคบินนี้เองอยู่) */
  holdFailed: boolean;
  /** เดือนก่อน/ถัดไปที่ยังอยู่ในช่วงที่ดูได้ (สุดช่วง ⇒ null) */
  months: { prev: string | null; next: string | null };
  /** วันที่ในลิงก์ไม่มีรอบ ⇒ แสดงรอบอื่นแทน */
  badDate: boolean;
  holdAction: (formData: FormData) => void | Promise<void>;
};

const CARD = "rounded-2xl border bg-[color:var(--color-surface)] p-4 sm:p-5";
const HINT = "mt-1 text-sm text-[color:var(--color-ink-soft)]";
const RULE = "mt-3 border-t pt-3 text-sm text-[color:var(--color-ink-soft)]";
const NAV = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border bg-[color:var(--color-surface)] text-xl leading-none";
const CTA = "inline-flex min-h-12 items-center justify-center rounded-xl bg-[color:var(--color-accent)] px-5 text-base font-semibold text-[color:var(--color-accent-fg)] disabled:cursor-not-allowed disabled:opacity-40";
const STEP = "inline-flex h-11 w-11 items-center justify-center rounded-xl border text-lg font-semibold disabled:cursor-not-allowed disabled:opacity-40";
const HATCH = "bg-[repeating-linear-gradient(135deg,var(--color-surface-2)_0_6px,color-mix(in_srgb,var(--color-line)_65%,white)_6px_12px)]";
const ON = "border-2 border-[color:var(--book-accent-line,var(--color-accent))] bg-[color:var(--color-accent-soft)]";
const INK = "text-[color:var(--book-accent-ink,var(--color-accent))]";
const CABIN = "relative flex h-full min-h-[92px] w-full flex-col rounded-xl px-3 py-2 text-left text-sm";
/** ฟอร์มถือเคบิน — id ให้ปุ่มของแถบล่างอ้างถึง (attribute form · ไม่ต้องมี JS) */
const HOLD_FORM = "book-cabin-hold";

const nameOf = (v: BookText): string => v.text ?? "";
/** ปุ่ม "รอบอื่น" ที่ยังเลือกได้ในเดือนนี้ */
const otherOpen = (vm: BookLiveaboardVM): boolean => vm.departures.some((d) => d.state === "OPEN" && d.token !== null);
const noPriceOf = (vm: BookLiveaboardVM): boolean => vm.slot?.state === "OPEN" && !vm.cabins.some((c) => cabinOpen(vm, c));
const beds = (t: BookT, n: number): string => t("la.beds", { n });

export function BookCabins(p: BookCabinsData) {
  const { vm, pick, summary, carry } = p;
  const t = bookT(vm.locale);
  const loc = vm.locale;
  const slug = vm.brand.slug;
  const slot = vm.slot;
  const dep = slot ? (vm.departures.find((d) => d.date === slot.date && d.token === slot.token) ?? null) : null;
  const keep: Record<string, string> = { ...(carry.lang ? { lang: carry.lang } : {}), ...(carry.s ? { s: carry.s } : {}) };
  const at: Record<string, string> = slot ? { ...keep, d: slot.date, ...(slot.token ? { t: slot.token } : {}) } : keep;
  const href = (q: Record<string, string>) => bookSelectHref(slug, { kind: "liveaboard", productSlug: p.productSlug, query: q });
  const chosen = cabinQuery(pick.cabins, pick.sel);
  const langHref = (lang: "th" | "en") => href({ ...(slot ? at : { m: vm.month }), ...keep, ...chosen, lang });
  const formQuery = { ...at, ...chosen };
  const codes = pick.cabins.map((c) => c.code).join(", ");
  const first = pick.cabins[0] ?? null;
  const range = slot ? bookRangeText(slot.date, dep?.endDate ?? null, loc) : "";
  const nights = slot ? bookNights(slot.date, dep?.endDate ?? null) : 0;
  const canHold = summary !== null && p.nonce !== null && slot?.token !== null;
  const next = t(otherOpen(vm) ? "la.nextRound" : "la.nextMonth");
  const pinned = !slot || slot.state === "OPEN" ? null : t(slot.state === "FULL" ? "la.pinnedFull" : "la.pinnedClosed", { range, next });
  /** รอบยังว่างแต่ไม่มีห้องที่มีราคาให้กดเลย */
  const noPrice = noPriceOf(vm);
  const cancelRows = summary?.cancelRows ?? vm.cancelRows;

  return (
    <BookShell brand={vm.brand} locale={loc} homeHref={bookHref(slug, null, { lang: carry.lang, s: carry.s })} langHrefs={{ th: langHref("th"), en: langHref("en") }} bottomBar>
      <article data-testid="book-cabins" className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_430px] xl:gap-x-10">
        <div className="flex min-w-0 flex-col gap-5">
          <header className="flex flex-col gap-2">
            <h1 data-testid="book-title" lang={shopLang(vm.product.title, loc)} className="break-words text-2xl font-semibold lg:text-3xl">
              {vm.product.title.text}
            </h1>
            {vm.product.title.fallback ? <BookUntranslated locale={loc} /> : null}
            {vm.product.summary.text ? (
              <p lang={shopLang(vm.product.summary, loc)} className="whitespace-pre-line break-words text-base text-[color:var(--color-ink-soft)]">
                {vm.product.summary.text}
              </p>
            ) : null}
            {vm.product.summary.fallback && !vm.product.title.fallback ? <BookUntranslated locale={loc} /> : null}
          </header>
          <Rounds {...p} href={(q) => href({ ...keep, ...q })} />
          <Plan {...p} href={(q) => href({ ...at, ...q })} />
          {slot ? <Types vm={vm} selected={first?.type ?? null} /> : null}
          {noPrice ? null : <Travellers {...p} formQuery={formQuery} path={`${href({})}#travellers`} codes={codes} />}
        </div>

        <aside className="min-w-0 xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-start">
          <div data-testid="book-summary" className={`flex flex-col gap-4 ${CARD}`}>
            <h2 className="text-lg font-semibold">{t("la.summary")}</h2>
            {slot ? (
              <div>
                <p data-testid="book-selected-date" className="text-xl font-semibold">
                  {bookRangeText(slot.date, dep?.endDate ?? null, loc, true)}
                </p>
                <p className="text-sm text-[color:var(--color-ink-soft)]">{[nights ? t("la.nights", { n: nights }) : "", t("la.departs", { time: slot.timeText.split("–")[0] ?? slot.timeText })].filter(Boolean).join(" · ")}</p>
              </div>
            ) : null}
            {first ? (
              <div data-testid="book-summary-cabins">
                <p lang={shopLang(first.typeName, loc)} className="text-base font-medium">
                  {t("la.cabinLine", { codes, type: nameOf(first.typeName) })}
                </p>
                <p className="text-sm text-[color:var(--color-muted)]">{t("la.bedsWhole", { beds: beds(t, pick.beds) })}</p>
              </div>
            ) : null}
            {summary ? (
              <>
                <BookLines lines={summary.lines} locale={loc} la />
                <div className="flex items-baseline justify-between gap-3 border-t pt-3">
                  <span className="text-base font-semibold">{t("summary.total")}</span>
                  <span data-testid="book-total" className="text-2xl font-semibold tabular-nums">
                    {bookMoney(t, summary.totalSatang)}
                  </span>
                </div>
                <p className="text-sm text-[color:var(--color-ink-soft)]">{t(`price.vat.${summary.vatNote}`)}</p>
                <BookSchedule schedule={summary.schedule} locale={loc} />
              </>
            ) : pinned || (first && !pick.problem) ? null : (
              <p data-testid="book-summary-empty" className="text-sm text-[color:var(--color-ink-soft)]">{t(noPrice ? "price.unavailable" : !slot ? "la.barChoose" : first ? "la.choosePax" : "la.chooseCabin")}</p>
            )}
            {summary && canHold ? (
              <form id={HOLD_FORM} action={p.holdAction}>
                <BookHidden q={{ ...formQuery, nonce: p.nonce ?? "", seen: String(summary.totalSatang) }} />
                <button data-testid="book-continue" type="submit" className={`${CTA} w-full`}>
                  {t("la.hold")}
                </button>
              </form>
            ) : (
              <button data-testid="book-continue" type="button" disabled className={`${CTA} w-full`}>
                {t("la.hold")}
              </button>
            )}
            {summary && canHold ? <p data-testid="book-hold-note" className="text-sm text-[color:var(--color-muted)]">{t("la.holdNote", { min: summary.fillMinutes })}</p> : null}
            {summary && !canHold ? <BookError code="UNAVAILABLE" locale={loc} la /> : null}
            {pinned ? <p data-testid="book-pinned" role="status" className="text-sm font-medium text-[color:var(--color-ink-soft)]">{pinned}</p> : null}
            <BookLaCancel rows={cancelRows} locale={loc} />
            <p data-testid="book-tz-note" className="break-words border-t pt-4 text-sm text-[color:var(--color-muted)]">
              {t("tz.note", { zone: vm.tz.name, offset: bookGmtOffset(vm.tz.offsetMin) })}
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-5 empty:hidden">
          <BookSection testId="book-itinerary" title={t("product.itinerary")} value={vm.product.itinerary} locale={loc} />
          <BookSection testId="book-includes" title={t("product.includes")} value={vm.product.includes} locale={loc} />
          <BookSection testId="book-meeting" title={t("product.meeting")} value={vm.product.meeting} locale={loc} />
        </div>
      </article>

      <div data-testid="book-bottom-bar" data-book-bottombar className="fixed inset-x-0 bottom-0 z-10 border-t bg-[color:var(--color-surface)] px-4 py-3 xl:hidden">
        <div className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3">
          <div className="min-w-0">{summary ? <BookPayNow summary={summary} locale={loc} /> : <span className="text-sm text-[color:var(--color-ink-soft)]">{pinned ?? t(noPrice ? "price.unavailable" : first ? "la.choosePax" : "la.barChoose")}</span>}</div>
          {canHold ? (
            <button data-testid="book-bar-continue" type="submit" form={HOLD_FORM} className={`${CTA} shrink-0`}>
              {t("la.holdShort")}
            </button>
          ) : (
            <button data-testid="book-bar-continue" type="button" disabled className={`${CTA} shrink-0`}>
              {t("la.holdShort")}
            </button>
          )}
        </div>
      </div>
    </BookShell>
  );
}

/** ปุ่มเดือน: สุดช่วงที่ดูได้ ⇒ ปุ่มจาง กดไม่ได้ */
function MonthLink({ id, to, label, sign }: { id: "prev" | "next"; to: string | null; label: string; sign: string }) {
  const mark = <span aria-hidden="true">{sign}</span>;
  return to ? (
    <a data-testid={`book-month-${id}`} href={to} aria-label={label} className={NAV}>
      {mark}
    </a>
  ) : (
    <span data-testid={`book-month-${id}`} aria-disabled="true" className={`${NAV} cursor-not-allowed opacity-40`}>
      {mark}
    </span>
  );
}

/** การ์ดรอบของเดือน (ช่วงวัน · คืน · ว่าง n เคบิน / เต็ม / ปิด) — ลิงก์ไปผังของรอบนั้น */
function Rounds({ vm, badDate, months, href }: BookCabinsData & { href: (q: Record<string, string>) => string }) {
  const t = bookT(vm.locale);
  const stateOf = (d: BookLaDepartureVM): string => (d.state === "OPEN" ? t("la.free", { n: d.freeCabins }) : t(d.state === "FULL" ? "slotState.FULL" : "slotState.CLOSED"));
  return (
    <section data-testid="book-rounds" id="rounds" className={CARD}>
      <h2 className="text-lg font-semibold">{t("la.rounds")}</h2>
      <p className={HINT}>{t("la.roundsHint")}</p>
      {badDate ? (
        <p data-testid="book-requested-unavailable" role="status" className="mt-3 rounded-xl border border-[color:var(--color-danger)] px-4 py-3 text-sm text-[color:var(--color-danger)]">
          {t("la.badDate")}
        </p>
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-2">
        <MonthLink id="prev" to={months.prev && href({ m: months.prev })} label={t("product.prevMonth")} sign="‹" />
        <span data-testid="book-month" className="text-base font-semibold">
          {bookMonthTitle(vm.month, vm.locale)}
        </span>
        <MonthLink id="next" to={months.next && href({ m: months.next })} label={t("product.nextMonth")} sign="›" />
      </div>
      {vm.departures.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {vm.departures.map((d, i) => {
            const on = vm.slot !== null && d.date === vm.slot.date && d.token === vm.slot.token;
            const n = bookNights(d.date, d.endDate);
            const off = d.state !== "OPEN";
            const body = (
              <>
                <span className={`text-[15px] font-semibold ${off && !on ? "text-[color:var(--color-muted)]" : ""}`}>{bookRangeText(d.date, d.endDate, vm.locale)}</span>
                <span className="text-sm text-[color:var(--color-ink-soft)]">{[n ? t("la.nights", { n }) : d.timeText, nameOf(d.optionName)].filter(Boolean).join(" · ")}</span>
                <span className={`text-sm font-medium ${off ? "text-[color:var(--color-danger)]" : on ? INK : ""}`}>{on ? t("la.chosenRound", { state: stateOf(d) }) : stateOf(d)}</span>
              </>
            );
            const cls = `flex h-full flex-col gap-0.5 rounded-xl px-3 py-2.5 ${on ? ON : `border ${off ? HATCH : ""}`}`;
            return (
              <li key={i} data-testid={`book-round-${i}`} data-state={d.state} data-selected={on ? "true" : "false"} className="min-w-0">
                {d.token === null || on ? (
                  <div aria-current={on ? "true" : undefined} className={cls}>
                    {body}
                  </div>
                ) : (
                  <a href={href({ d: d.date, t: d.token })} className={`${cls} hover:border-[color:var(--color-accent)]`}>
                    {body}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p data-testid="book-no-rounds" className="mt-3 text-sm text-[color:var(--color-ink-soft)]">
          {t("la.noRounds")}
        </p>
      )}
    </section>
  );
}

/** ผังเคบินต่อดาดฟ้า (ตั้งแต่ 768 = ตัวเรือหัวขวา · มือถือ = การ์ด 2 คอลัมน์) */
function Plan(p: BookCabinsData & { href: (q: Record<string, string>) => string }) {
  const { vm, pick, error } = p;
  const t = bookT(vm.locale);
  const decks: { name: BookText; cabins: BookCabinVM[] }[] = [];
  for (const c of vm.cabins) {
    const last = decks[decks.length - 1];
    if (last && last.name.text === c.deck.text) last.cabins.push(c);
    else decks.push({ name: c.deck, cabins: [c] });
  }
  const gone = error?.code === "CABIN_TAKEN";
  const limited = error?.code === "RATE_LIMITED";
  const box = "mt-3 rounded-xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-danger)]";
  return (
    <section data-testid="book-plan" id="cabins" className={CARD}>
      <h2 className="text-lg font-semibold">{t("la.cabins")}</h2>
      <p className={HINT}>{t(noPriceOf(vm) ? "price.unavailable" : vm.slot ? "la.cabinsHint" : "la.chooseRound")}</p>
      {gone ? (
        <div data-testid="book-error" data-code="CABIN_TAKEN" role="alert" className={box}>
          <p className="font-medium">{t(p.holdFailed ? "err.CABIN_TAKEN" : "la.takenLink")}</p>
          <p className="mt-1 text-[color:var(--color-ink-soft)]">{t(p.holdFailed ? "la.takenNote" : "la.takenLinkNote")}</p>
        </div>
      ) : error && limited ? (
        <div data-testid="book-error" data-code="RATE_LIMITED" data-hold-limited={error.holdLimited ? "true" : "false"} role="alert" className={box}>
          <p>{t(error.holdLimited ? "select.holdLimited" : "select.holdUnavailable", { contact: bookContactText(vm.shop) })}</p>
        </div>
      ) : error ? (
        <div className="mt-3">
          <BookError code={error.code} fields={error.fields} locale={vm.locale} wait={error.wait} contact={bookReachText(vm.shop)} la />
        </div>
      ) : null}
      {decks.map((d, i) => (
        <div key={i} data-testid={`book-deck-${i}`} className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-[104px_minmax(0,1fr)] md:gap-3">
          <div>
            <h3 lang={shopLang(d.name, vm.locale)} className="break-words text-sm font-semibold">
              {d.name.text}
            </h3>
            <p className="text-sm text-[color:var(--color-muted)]">{t("la.deckCount", { n: d.cabins.length })}</p>
          </div>
          <div className="relative rounded-2xl border bg-[color:var(--color-surface-2)] p-2.5 md:rounded-r-[60px] md:pr-[72px]">
            <ul className="grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
              {d.cabins.map((c) => (
                <li key={c.ref} className="min-w-0">
                  <Cabin c={c} on={pick.cabins.some((x) => x.ref === c.ref)} gone={pick.taken.includes(c.ref)} vm={vm} pick={pick} href={p.href} />
                </li>
              ))}
            </ul>
            <span aria-hidden="true" className="absolute right-3 top-1/2 hidden -translate-y-1/2 text-sm text-[color:var(--color-muted)] md:block">
              {t("la.bow")} ›
            </span>
          </div>
        </div>
      ))}
      {vm.cabins.length ? (
        <ul data-testid="book-legend" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[color:var(--color-ink-soft)]">
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-4 w-5 rounded-sm border bg-[color:var(--color-surface)]" />
            {t("la.cabinFree")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-4 w-5 rounded-sm ${ON}`} />
            {t("la.cabinSelected")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-4 w-5 rounded-sm border bg-[repeating-linear-gradient(135deg,transparent_0_3px,var(--color-line)_3px_5px)]" />
            {t("la.cabinTaken")}
          </li>
        </ul>
      ) : null}
      {pick.cabins.length ? <p data-testid="book-one-type" className={RULE}>{t("la.oneType")}</p> : null}
      <p className={RULE}>{t("la.rule")}</p>
    </section>
  );
}

/** เคบินหนึ่งห้อง: ว่าง = ลิงก์เลือก · เลือกแล้ว = ลิงก์เอาออก · ไม่ว่าง = ลายเฉียง (รูปเดียวทุกเหตุ) · ว่างแต่เลือกร่วมไม่ได้ = จาง */
function Cabin({ c, on, gone, vm, pick, href }: { c: BookCabinVM; on: boolean; gone: boolean; vm: BookLiveaboardVM; pick: BookCabinPick; href: (q: Record<string, string>) => string }) {
  const t = bookT(vm.locale);
  const to = cabinToggle(vm, pick, c);
  const na = !on && (c.state !== "FREE" || (to === null && pick.cabins.length === 0));
  const state = on ? "SELECTED" : na ? "UNAVAILABLE" : "FREE";
  const word = t(on ? "la.cabinSelected" : na ? "la.cabinTaken" : "la.cabinFree");
  const body = (
    <>
      <span className={`text-base font-semibold ${na ? "text-[color:var(--color-muted)]" : ""}`}>{c.code}</span>
      <span lang={shopLang(c.typeName, vm.locale)} className={`break-words ${na ? "text-[color:var(--color-muted)]" : "text-[color:var(--color-ink-soft)]"}`}>
        {c.typeName.text}
      </span>
      <span className="text-[color:var(--color-muted)]">{beds(t, c.nMain)}</span>
      <span className={`mt-auto font-semibold ${on ? INK : na ? "text-[color:var(--color-muted)]" : ""}`}>{word}</span>
      {on ? (
        <span aria-hidden="true" className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-[color:var(--color-accent)] text-sm font-bold text-[color:var(--color-accent-fg)]">
          ✓
        </span>
      ) : null}
    </>
  );
  const look = on ? ON : `border ${na ? HATCH : "bg-[color:var(--color-surface)]"}`;
  const mark = gone ? "outline outline-2 outline-offset-1 outline-[color:var(--color-danger)]" : "";
  const data = { "data-testid": `book-cabin-${c.code}`, "data-state": state };
  return to === null ? (
    <div {...data} aria-disabled="true" className={`${CABIN} ${look} ${mark} ${na ? "" : "opacity-45"}`}>
      {body}
    </div>
  ) : (
    <a {...data} href={`${href(to)}#cabins`} aria-label={`${t(on ? "la.unpick" : "la.pick", { code: c.code })} · ${nameOf(c.typeName)} · ${beds(t, c.nMain)} · ${word}`} className={`${CABIN} ${look} ${mark} hover:border-[color:var(--color-accent)]`}>
      {body}
    </a>
  );
}

/** ตารางราคาต่อคนต่อประเภทเคบิน (หนึ่งแถวต่อจำนวนเตียงที่มีจริง) — ราคารวมภาษีจาก VM ตรงตัว */
function Types({ vm, selected }: { vm: BookLiveaboardVM; selected: number | null }) {
  const t = bookT(vm.locale);
  return (
    <section data-testid="book-types" className={CARD}>
      <h2 className="text-lg font-semibold">{t("la.types")}</h2>
      <ul className="mt-1 divide-y">
        {vm.cabinTypes.flatMap((ty, i) =>
          ty.rates.map((r) => {
            const priced = r.pax.some((x) => x.seat);
            const free = vm.cabins.filter((c) => c.type === i && c.nMain === r.nMain && c.state === "FREE").length;
            return (
              <li key={`${i}-${r.nMain}`} data-testid={`book-type-${i}-${r.nMain}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5">
                <div className="min-w-0">
                  <div lang={shopLang(ty.name, vm.locale)} className={`break-words text-base font-semibold ${selected === i ? INK : ""}`}>
                    {ty.name.text}
                  </div>
                  <div className="text-sm text-[color:var(--color-ink-soft)]">{priced ? t(free ? "la.typeLine" : "la.typeNone", { beds: beds(t, r.nMain), n: free }) : beds(t, r.nMain)}</div>
                </div>
                {priced ? (
                  <dl className="ml-auto flex flex-wrap justify-end gap-x-4 gap-y-1 text-right">
                    {r.pax.map((x) => (
                      <div key={x.code} className="flex flex-col-reverse">
                        <dt lang={shopLang(x.label, vm.locale)} className="text-sm text-[color:var(--color-muted)]">
                          {x.label.text}
                        </dt>
                        <dd className="text-sm tabular-nums">{bookMoney(t, x.unitSatang, true)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-sm text-[color:var(--color-muted)]">{t("price.unavailable")}</p>
                )}
              </li>
            );
          }),
        )}
      </ul>
      <p className="mt-2 text-sm text-[color:var(--color-muted)]">{t("la.priceNote")}</p>
    </section>
  );
}

/** จำนวนคนต่อประเภท (ปุ่ม − + = ฟอร์ม GET) · ต้องเท่าเตียงของเคบินที่เลือก — ไม่ครบ ⇒ บอกให้ติดต่อร้าน */
function Travellers({ vm, pick, summary, formQuery, path, codes }: BookCabinsData & { formQuery: Record<string, string>; path: string; codes: string }) {
  const t = bookT(vm.locale);
  const first = pick.cabins[0];
  const qtyOf = (code: string): number => pick.sel.pax.find((x) => x.code === code)?.qty ?? 0;
  const base = Object.fromEntries(Object.entries(formQuery).filter(([k]) => !k.startsWith("n.")));
  return (
    <section data-testid="book-travellers" id="travellers" className={CARD}>
      <h2 className="text-lg font-semibold">{t("la.pax")}</h2>
      {!first ? (
        <p className={HINT}>{t("la.paxFirst")}</p>
      ) : (
        <>
          <p lang={shopLang(first.typeName, vm.locale)} className={HINT}>
            {t("la.paxHint", { type: nameOf(first.typeName) })}
          </p>
          <ul className="mt-1 divide-y">
            {pick.pax.map((x) => {
              const q = qtyOf(x.code);
              const label = x.label.text ?? "";
              // หลายห้อง: กฎตามจำนวนคนอาจลดเพิ่ม ⇒ ใช้ราคาต่อหน่วยของบรรทัดใบเสนอ (ร้านภาษีเพิ่ม: บรรทัดเป็นยอดก่อนภาษี ⇒ ไม่แสดงต่อคน)
              const quoted = summary?.lines.filter((l) => l.kind === "SEAT" && l.label.text === x.label.text) ?? [];
              const line = quoted.length === 1 && summary?.vatNote !== "ADDED" ? quoted[0] : undefined;
              const unit = pick.cabins.length === 1 ? x : line;
              const step = (n: number) => ({ ...base, ...selectionQuery(selectionWithPax(pick.sel, x.code, n)) });
              return (
                <li key={x.code} data-testid={`book-pax-${x.code}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div lang={shopLang(x.label, vm.locale)} className="break-words text-base font-medium">
                      {label}
                    </div>
                    <div className="text-sm text-[color:var(--color-muted)]">{[unit && unit.unitSatang === 0 ? t("select.free") : unit ? t("la.perPerson", { amount: bookMoney(t, unit.unitSatang) }) : "", x.seat ? "" : t("la.noBed")].filter(Boolean).join(" · ")}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <form method="get" action={path}>
                      <BookHidden q={step(q - 1)} />
                      <button type="submit" className={STEP} disabled={q <= 0} aria-label={t("select.minus", { label })}>
                        −
                      </button>
                    </form>
                    <span className="w-6 text-center text-lg font-semibold tabular-nums">{q}</span>
                    <form method="get" action={path}>
                      <BookHidden q={step(q + 1)} />
                      <button type="submit" className={STEP} disabled={pick.people >= vm.maxSeats || (x.seat && pick.seated >= pick.beds)} aria-label={t("select.plus", { label })}>
                        +
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
          {pick.problem === "PAX" ? (
            <p data-testid="book-pax-need" role="status" className="mt-2 rounded-xl border border-[color:var(--color-danger)] px-3 py-2.5 text-sm text-[color:var(--color-danger)]">
              {t("la.need", { codes, beds: beds(t, pick.beds), n: pick.beds, contact: bookContactText(vm.shop) })}
            </p>
          ) : (
            <p data-testid="book-pax-full" className="mt-2 flex justify-between gap-3 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5 text-sm">
              <span>{t("la.full", { n: pick.beds })}</span>
              <b className="font-semibold">{codes}</b>
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[color:var(--color-muted)]">{t("select.maxSeats", { n: vm.maxSeats })}</p>
            <form method="get" action={path}>
              <BookHidden q={formQuery} />
              <button data-testid="book-update" type="submit" className="inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold">
                {t("select.update")}
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
