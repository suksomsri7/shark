import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicReceipt } from "@/lib/modules/pos/public-receipt";
import type { PublicReceiptResult } from "@/lib/modules/pos/receipt-public-shared";
import { posPublicClientIp, posPublicRateGuard } from "@/lib/modules/pos/public-rate"; // POS P5.2 ▸ CD-P52-F2 ◂
import { PosPublicReceipt, PosReceiptUnavailable, posReceiptT, type PosReceiptLocale } from "./pos/PosPublicReceipt";
import { getPublicTaxContext } from "@/lib/modules/account/service";
import { noteDocLinkOpened } from "@/lib/modules/account/doc-send";
import { accountRateGuard, publicClientIp } from "@/lib/modules/account/rate-limit";
import { requestTaxInvoiceAction } from "./actions";
import { formatThaiDateLong } from "@/lib/ui/date";
import { getLocaleFromCookie, makeT, type Locale } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export const dynamic = "force-dynamic";

// POS P1.11U ▸ เส้นทางเดียว /r/<token> ใช้ร่วม 2 ระบบ — แยกด้วยรูปโทเคน (ไม่มีทางชนกัน):
//   POS = 12 ตัว Crockford base32 (PosSale.publicToken) → ใบเสร็จออนไลน์ (ภาพ 11C) · บัญชี = 24 ตัว base64url → หน้าขอใบกำกับเดิม (ไม่แตะ)
//   หน้า POS อ่านผ่าน publicReceipt(token) เท่านั้น (CD1) · ไม่อ่าน session · noindex · โทเคนไม่พบ = notFound() (404 · not-found.tsx ข้างกัน)
const POS_RECEIPT_TOKEN_RE = /^[0-9A-HJKMNP-TV-Z]{12}$/;
const POS_RECEIPT_ROBOTS = "noindex, nofollow";
const posLocale = async (lang: string | undefined): Promise<PosReceiptLocale> =>
  lang === "en" || lang === "th" ? lang : getLocaleFromCookie((await cookies()).get("lang")?.value);

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  if (!POS_RECEIPT_TOKEN_RE.test(token.toUpperCase())) return {};
  const { lang } = await searchParams;
  return { title: posReceiptT(await posLocale(lang))("public.title"), robots: POS_RECEIPT_ROBOTS };
}
// ◂


// ฿ คงเดิมทั้งสองภาษา · ตัวเลขจัดกลุ่มตาม locale (en ใช้ en-GB)
const baht = (satang: number, locale: Locale) =>
  (satang / 100).toLocaleString(locale === "en" ? "en-GB" : "th-TH", {
    minimumFractionDigits: 2,
  });

// วันที่: ไทย = พ.ศ.เต็ม (helper กลาง) · en = en-GB (ค.ศ.) โซนไทย
const fmtDate = (d: Date | string, locale: Locale) =>
  locale === "en"
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Bangkok",
      })
    : formatThaiDateLong(d);

const labelCls = "flex flex-col gap-1 text-xs text-[color:var(--color-muted)]";
const inputCls = "rounded-lg border px-3 py-2 text-sm text-[color:var(--color-ink)]";

// §5.6 ลิงก์สาธารณะขอใบกำกับภาษี — ลูกค้าเปิดจาก QR/ลิงก์บนใบเสร็จ (ไม่ต้องล็อกอิน)
export default async function PublicTaxInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ err?: string; issued?: string; requested?: string; lang?: string }>;
}) {
  const { token } = await params;
  const { err, issued, requested, lang } = await searchParams;
  // POS P1.11U ▸ ใบเสร็จออนไลน์ POS (โทเคน 12 ตัว) — ไม่ผ่านบริบทของบัญชี · POS P5.2 ▸ CD-P52-F2: เพดานต่อ IP ของ POS เอง (ถัง pos:pub:receiptRead
  //   60/นาที/IP · public-rate.ts) ก่อนค้นโทเคน — ชน = หน้า "ใบเสร็จยังไม่พร้อม" เหมือนกันทุกโทเคน (หน้า server component ตั้งสถานะ 429 ไม่ได้) ◂
  // F5: โทเคน Crockford ไม่สนตัวพิมพ์ (พิมพ์ลิงก์ด้วยมือ/สแกนแล้วได้ตัวเล็ก) ⇒ ตรวจและค้นด้วยตัวใหญ่
  const posToken = token.toUpperCase();
  if (POS_RECEIPT_TOKEN_RE.test(posToken)) {
    const locale = await posLocale(lang);
    let res: PublicReceiptResult;
    try {
      const posRate = await posPublicRateGuard("receiptRead", await posPublicClientIp()); // POS P5.2 ▸ CD-P52-F2 ◂
      res = posRate.ok ? await publicReceipt(posToken) : { ok: false, code: "RATE_LIMITED", message: "" };
    } catch {
      res = { ok: false, code: "INTERNAL", message: "" };
    }
    if (!res.ok && res.code === "TOKEN_NOT_FOUND") notFound();
    return res.ok ? <PosPublicReceipt token={posToken} receipt={res.receipt} locale={locale} /> : <PosReceiptUnavailable locale={locale} />;
  }
  // ◂
  // WO 9.2 ข้อ 4/11 — เพดานต่อ IP กันไล่เดา token · ชนเพดาน = หน้า "ลิงก์ไม่ถูกต้อง" เหมือน token ผิด
  const rate = await accountRateGuard("publicToken", await publicClientIp());
  const ctx = rate.ok ? await getPublicTaxContext(token) : null;
  // ACC T6.1 (เลน 2) ▸ ลูกค้าเปิดลิงก์ = "เปิดแล้ว" ของการส่งเอกสาร (วัดจากหน้านี้จริง · ไม่มีพิกเซลติดตาม) ◂
  if (ctx) await noteDocLinkOpened(ctx.tenantId, ctx.systemId, ctx.docId).catch(() => 0);

  const locale = getLocaleFromCookie((await cookies()).get("lang")?.value);
  const t = makeT(locale);

  if (!ctx) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[color:var(--color-surface-2)] p-6 text-center">
        <div className="text-xl font-semibold">{t("receipt.invalid.title")}</div>
        <div className="text-sm text-[color:var(--color-muted)]">{t("receipt.invalid.desc")}</div>
      </main>
    );
  }

  const alreadyNo = issued || ctx.existingTaxInvoiceNo;
  const isPending = !alreadyNo && (requested === "1" || ctx.pendingRequest);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 bg-[color:var(--color-surface-2)] p-6">
      <header className="relative text-center">
        <div className="absolute right-0 top-0">
          <LanguageSwitcher locale={locale} />
        </div>
        <div className="text-lg font-bold">{ctx.orgName || t("receipt.title")}</div>
        <div className="mt-1 text-sm text-[color:var(--color-muted)]">{t("receipt.subtitle")}</div>
      </header>

      <div className="rounded-xl border bg-[color:var(--color-surface)] p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-[color:var(--color-muted)]">{t("receipt.field.docNo")}</span>
          <span className="font-medium">{ctx.docNo ?? "—"}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[color:var(--color-muted)]">{t("receipt.field.date")}</span>
          <span>{fmtDate(ctx.issueDate, locale)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[color:var(--color-muted)]">{t("receipt.field.total")}</span>
          <span className="font-semibold">฿{baht(ctx.grandTotal, locale)}</span>
        </div>
        {/* WO 8.1 (§9.2): แสดงยอดค้าง/ปุ่มจ่าย เฉพาะที่เจ้าของเปิดไว้ในหน้าตั้งค่า */}
        {ctx.outstandingSatang !== null && ctx.outstandingSatang > 0 && (
          <div className="flex justify-between" data-testid="receipt-outstanding">
            <span className="text-[color:var(--color-muted)]">{t("receipt.field.outstanding")}</span>
            <span className="font-semibold">฿{baht(ctx.outstandingSatang, locale)}</span>
          </div>
        )}
      </div>

      {ctx.payToken && (
        <a
          href={`/pay/${ctx.payToken}`}
          data-testid="receipt-pay-link"
          className="rounded-lg bg-[color:var(--color-ink)] px-4 py-2.5 text-center text-sm font-medium text-[color:var(--color-surface)]"
        >
          {t("receipt.pay.promptpay")}
        </a>
      )}
      {!ctx.vatRegistered && (
        <div className="rounded-lg border bg-[color:var(--color-surface-2)] p-3 text-sm text-[color:var(--color-danger)]">
          {t("receipt.notVat")}
        </div>
      )}

      {alreadyNo ? (
        <div className="rounded-xl border bg-[color:var(--color-surface-2)] p-4 text-center text-sm">
          <div className="text-base font-semibold text-[color:var(--color-ink)]">{t("receipt.issued.title")}</div>
          <div className="mt-1 text-[color:var(--color-ink-soft)]">{t("receipt.issued.no", { no: alreadyNo })}</div>
          <div className="mt-2 text-[color:var(--color-muted)]">{t("receipt.issued.deliver")}</div>
        </div>
      ) : isPending ? (
        <div className="rounded-xl border bg-[color:var(--color-surface-2)] p-4 text-center text-sm">
          <div className="text-base font-semibold text-[color:var(--color-ink)]">{t("receipt.pending.title")}</div>
          <div className="mt-2 text-[color:var(--color-muted)]">{t("receipt.pending.desc")}</div>
        </div>
      ) : (
        ctx.vatRegistered &&
        // §9.2: ปิด "ลิงก์ให้ลูกค้าขอใบกำกับภาษี" = ยังดูใบเสร็จได้ แต่ไม่มีฟอร์มให้กรอก
        (!ctx.taxRequestEnabled ? (
          <div
            data-testid="receipt-request-off"
            className="rounded-xl border bg-[color:var(--color-surface-2)] p-4 text-center text-sm text-[color:var(--color-muted)]"
          >
            {t("receipt.request.off")}
          </div>
        ) : (
          <form action={requestTaxInvoiceAction} className="flex flex-col gap-3 rounded-xl border bg-[color:var(--color-surface)] p-4">
            <input type="hidden" name="token" value={token} />
            {/* WO 9.2 ข้อ 10: ข้อความ error มาจาก query string ⇒ React escape ให้อยู่แล้ว
                แต่ยังตัดความยาวไว้ กันคนยัดข้อความยาว ๆ ทำหน้าใบเสร็จเป็นสื่อหลอกลวง */}
            {err && <p className="text-sm text-[color:var(--color-danger)]">{String(err).slice(0, 200)}</p>}
            <label className={labelCls}>
              {t("receipt.form.name")}
              <input name="name" required className={inputCls} />
            </label>
            {/* ACC T3 (A5) ▸ ประเภทผู้ซื้อ: กิจการที่ไม่ให้เลข ⇒ พนักงานต้องกดยืนยันตอนอนุมัติ · บุคคลทั่วไป ⇒ ไม่ต้องมีเลข ◂ */}
            <fieldset className="flex flex-col gap-1.5 text-sm" data-testid="buyer-kind">
              <legend className="mb-1 text-xs text-[color:var(--color-muted)]">{t("receipt.form.buyerKind")}</legend>
              <label className="flex items-center gap-2">
                <input type="radio" name="legalType" value="PERSON" defaultChecked data-testid="buyer-kind-person" />
                {t("receipt.form.buyerPerson")}
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="legalType" value="COMPANY" data-testid="buyer-kind-company" />
                {t("receipt.form.buyerCompany")}
              </label>
            </fieldset>
            <label className={labelCls}>
              {t("receipt.form.taxId")}
              <input
                name="taxId"
                inputMode="numeric"
                pattern="[0-9]{13}"
                maxLength={13}
                placeholder="0000000000000"
                className={inputCls}
              />
              {/* T0.4 ▸ B2: เลขผู้ซื้อบังคับเฉพาะผู้ซื้อที่จด VAT (ฉ.39 ข้อ 7) ◂ */}
              <span className="text-xs text-[color:var(--color-muted)]" data-testid="tax-id-hint">{t("receipt.form.taxIdHint")}</span>
            </label>
            <label className={labelCls}>
              {t("receipt.form.branch")}
              <input name="branchCode" defaultValue="00000" className={inputCls} />
              {/* ACC T3 (A4) ▸ ไม่มีเลขผู้เสียภาษี = ระบบไม่บันทึก/ไม่พิมพ์สาขา ◂ */}
            </label>
            <label className={labelCls}>
              {t("receipt.form.address")}
              <textarea name="address" rows={3} className={inputCls} />
            </label>
            <label className={labelCls}>
              {t("receipt.form.phone")}
              <input name="phone" className={inputCls} />
            </label>
            <label className={labelCls}>
              {t("receipt.form.email")}
              <input name="email" type="email" className={inputCls} />
            </label>
            <button className="mt-1 rounded-lg bg-[color:var(--color-ink)] px-4 py-2.5 text-sm font-medium text-[color:var(--color-surface)]">
              {t("receipt.form.submit")}
            </button>
          </form>
        ))
      )}

      {ctx.taxRequestEnabled && ctx.taxRequestNote && (
        <p className="text-center text-[11px] text-[color:var(--color-muted)]" data-testid="receipt-request-note">
          {ctx.taxRequestNote}
        </p>
      )}
      <p className="text-center text-[11px] text-[color:var(--color-muted)]">
        {t("receipt.footer")}
      </p>
    </main>
  );
}
