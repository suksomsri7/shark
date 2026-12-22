"use client";
// TRIPS S1.1 b1 ▸ ฟอร์มผู้ให้บริการ (ต้นแบบ AgentsAccounts + ภาพ 04c-shop-agents) — สร้าง/แก้/เก็บ/คืน · ⚖️ ฐานะการขาย (OQ281 ข้อ 3) · ช่องติดต่อสำหรับ S1.2 · เงื่อนไขจ่ายสำหรับ S1.3
//   🔴 เขียนผ่าน actions/trips-suppliers เท่านั้น · แก้ด้วย expectedUpdatedAt (ชนกัน ⇒ ข้อความให้โหลดใหม่) · บริการตรวจรูปซ้ำทุกช่อง
//   🔴 ผู้มีแค่สิทธิ์ดู: เห็นชื่อ รหัส สถานะ จำนวนสินค้า (บริการไม่คืนช่องติดต่อ/เงื่อนไขจ่าย/หมายเหตุ) · ไม่มีฟอร์ม
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { SupplierDTO } from "@/lib/modules/supplier";
import { createSupplierAction, setSupplierStatusAction, updateSupplierAction } from "@/lib/actions/trips-suppliers";
import { BTN, BTN_PRIMARY, ChoiceCard, Crumbs, FieldErr, FieldHint, FieldLabel, Icon, KV, Note, ProductsSubNav, Tag, V_CARD, V_H1, V_H2, V_INPUT, isFail, useAct, type VFail } from "./VesselParts";
import { ArchiveDialog } from "./SupplierList";
import { SupplierErr, bpToPctText, pctTextToBp, type SupplierViewRow } from "./SupplierParts";

const PAYEES = ["TH_JURISTIC", "TH_FOUNDATION", "TH_PERSON", "FOREIGN"] as const;
const ROLES = ["SHOP_PRINCIPAL", "SHOP_AGENT"] as const;
const CHANNELS = ["EMAIL", "LINE", "LINK"] as const;
const TIMINGS = ["PREPAY", "ON_CONFIRM", "AFTER_TRAVEL"] as const;
const CODE_RE = /^[A-Z0-9-]{2,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Form = {
  name: string; code: string; payeeType: string; sellerRole: string; vat: "yes" | "no" | "unknown";
  email: string; phone: string; lineId: string; person: string; channel: string;
  termsOn: boolean; timing: string; days: string; deposit: string; termsNote: string; note: string;
};
const formOf = (s: SupplierDTO | null): Form => ({
  name: s?.name ?? "",
  code: s?.code ?? "",
  payeeType: s?.payeeType ?? "TH_JURISTIC",
  sellerRole: s?.sellerRole ?? "SHOP_PRINCIPAL",
  vat: s?.vatRegistered === true ? "yes" : s?.vatRegistered === false ? "no" : "unknown",
  email: s?.contact?.email ?? "",
  phone: s?.contact?.phone ?? "",
  lineId: s?.contact?.lineId ?? "",
  person: s?.contact?.person ?? "",
  channel: s?.defaultChannel && (CHANNELS as readonly string[]).includes(s.defaultChannel) ? s.defaultChannel : "",
  termsOn: !!s?.paymentTerms,
  timing: s?.paymentTerms?.timing ?? "ON_CONFIRM",
  days: s?.paymentTerms ? String(s.paymentTerms.days) : "0",
  deposit: s?.paymentTerms?.depositBp !== undefined && s?.paymentTerms?.depositBp !== null ? bpToPctText(s.paymentTerms.depositBp) : "",
  termsNote: s?.paymentTerms?.note ?? "",
  note: s?.note ?? "",
});
type Errs = Partial<Record<"name" | "code" | "email" | "days" | "deposit", string>>;

function Section({ title, sub, children, testid }: { title: string; sub?: string; children: ReactNode; testid?: string }) {
  return (
    <section data-testid={testid} className={V_CARD}>
      <div className="flex flex-col gap-0.5">
        <h2 className={V_H2}>{title}</h2>
        {sub ? <p className="text-sm text-[color:var(--color-muted)]">{sub}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SupplierCrumbs({ unitSlug, name }: { unitSlug: string; name: string }) {
  const t = useTranslations("trips.suppliers");
  return <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.suppliers"), href: `/app/u/${unitSlug}/trips/products/suppliers` }, { label: name }]} />;
}

/** ผู้มีแค่สิทธิ์ดู (r1 m6: รับเฉพาะคีย์ที่หน้าตัดแล้ว) */
export function SupplierView({ unitSlug, supplier }: { unitSlug: string; supplier: SupplierViewRow }) {
  const t = useTranslations("trips.suppliers");
  const archived = supplier.status === "ARCHIVED";
  return (
    <div data-testid="trips-supplier-form" data-mode="view" className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <SupplierCrumbs unitSlug={unitSlug} name={supplier.name} />
        <ProductsSubNav unitSlug={unitSlug} active="suppliers" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <h1 className={`${V_H1} [overflow-wrap:anywhere]`}>{supplier.name}</h1>
        <Tag tone={archived ? "muted" : "ink"} testid="trips-supplier-status">
          {t(`status.${archived ? "ARCHIVED" : "ACTIVE"}`)}
        </Tag>
      </div>
      <section className={V_CARD}>
        <KV k={t("list.code")} v={supplier.code ?? t("common.dash")} />
        <KV k={t("list.products")} v={t("list.productsVal", { n: supplier.productCount })} />
      </section>
      <Note icon="lock" testid="trips-supplier-viewonly" title={t("form.viewOnlyTitle")}>
        {t("form.viewOnlyBody")}
      </Note>
    </div>
  );
}

export default function SupplierForm({ unitSlug, supplier }: { unitSlug: string; supplier: SupplierDTO | null }) {
  const t = useTranslations("trips.suppliers");
  const router = useRouter();
  const base = `/app/u/${unitSlug}/trips/products/suppliers`;
  const [f, setF] = useState<Form>(() => formOf(supplier));
  const [seen, setSeen] = useState(supplier?.updatedAt ?? null);
  const [errs, setErrs] = useState<Errs>({});
  const [saved, setSaved] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const a = useAct();
  // r1 m2: รีเฟรชใน transition ⇒ ช่องทุกช่องปิดจนข้อมูลใหม่ (updatedAt ใหม่) มาถึง — พิมพ์ต่อระหว่างนั้นแล้วหายไม่ได้
  const [refreshing, startRefresh] = useTransition();
  const refresh = () => startRefresh(() => router.refresh());
  // รับข้อมูลใหม่หลังบันทึก/โหลดใหม่ (refresh) — แบบ "ปรับ state ตาม prop"
  if (supplier && seen !== supplier.updatedAt) {
    setSeen(supplier.updatedAt);
    setF(formOf(supplier));
  }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setSaved(false);
    setF((x) => ({ ...x, [k]: v }));
  };
  const archived = supplier?.status === "ARCHIVED";
  const title = supplier ? supplier.name : t("form.addTitle");
  const crumbs = <SupplierCrumbs unitSlug={unitSlug} name={title} />;

  const validate = (): Errs => {
    const e: Errs = {};
    if (!f.name.trim()) e.name = t("form.errName");
    if (f.code.trim() && !CODE_RE.test(f.code.trim())) e.code = t("form.errCode");
    if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) e.email = t("form.errEmail");
    if (f.termsOn && !(/^\d{1,3}$/.test(f.days.trim()) && Number(f.days) <= 365)) e.days = t("form.errDays");
    if (f.termsOn && f.deposit.trim() && pctTextToBp(f.deposit) === null) e.deposit = t("form.errPct");
    return e;
  };
  const save = async () => {
    const e = validate();
    setErrs(e);
    setSaved(false);
    if (Object.keys(e).length) return;
    const contact = { email: f.email.trim(), phone: f.phone.trim(), lineId: f.lineId.trim(), person: f.person.trim() };
    const hasContact = Object.values(contact).some(Boolean);
    const dep = f.deposit.trim() ? pctTextToBp(f.deposit) : null;
    const body = {
      name: f.name.trim(),
      code: f.code.trim() ? f.code.trim() : null,
      payeeType: f.payeeType,
      sellerRole: f.sellerRole,
      vatRegistered: f.vat === "yes" ? true : f.vat === "no" ? false : null,
      contact: hasContact ? contact : null,
      defaultChannel: f.channel || null,
      paymentTerms: f.termsOn ? { timing: f.timing, days: Number(f.days), depositBp: dep, note: f.termsNote.trim() || null } : null,
      note: f.note.trim() || null,
    };
    // ช่องบนจอ = รูปที่บันทึกจริง (ตัดช่องว่าง · ปิดเงื่อนไขจ่าย ⇒ ค่าเริ่ม) — ไม่ค้างเป็น "แก้แล้วยังไม่บันทึก" หลังบันทึก
    setF((x) => ({ ...x, ...contact, name: body.name, code: body.code ?? "", note: body.note ?? "", ...(x.termsOn ? { days: String(Number(x.days)), deposit: dep === null ? "" : bpToPctText(dep), termsNote: x.termsNote.trim() } : { timing: "ON_CONFIRM", days: "0", deposit: "", termsNote: "" }) }));
    if (!supplier) {
      const r = await a.run("save", () => createSupplierAction(unitSlug, body), { refresh: false });
      if (!isFail(r) && "id" in r) router.push(`${base}/${encodeURIComponent(String(r.id))}`);
      return;
    }
    const r = await a.run("save", () => updateSupplierAction(unitSlug, { ...body, supplierId: supplier.id, expectedUpdatedAt: supplier.updatedAt }), { refresh: false });
    if (isFail(r)) return;
    setSaved(true);
    refresh();
  };
  const restore = async () => {
    if (!supplier) return;
    const r = await a.run("restore", () => setSupplierStatusAction(unitSlug, { supplierId: supplier.id, to: "ACTIVE" }), { refresh: false });
    if (!isFail(r)) refresh();
  };
  const conflict = (a.fail as VFail | null)?.code === "STATE_CONFLICT";
  const dis = a.busy !== null || refreshing;
  const saved0 = formOf(supplier);
  const dirty = (Object.keys(saved0) as (keyof Form)[]).some((k) => f[k] !== saved0[k]);
  const statusLocked = dis || dirty; // r1 m2: มีช่องแก้ค้าง ⇒ บันทึกก่อน (เก็บ/คืนโหลดข้อมูลใหม่ทับช่อง)
  const inp = (k: keyof Form, o: { id: string; testid: string; invalid?: boolean; type?: string; max?: number; placeholder?: string }) => (
    <input
      id={o.id}
      data-testid={o.testid}
      type={o.type ?? "text"}
      className={`${V_INPUT} ${o.invalid ? "border-[color:var(--color-danger)]" : ""}`}
      value={String(f[k])}
      maxLength={o.max}
      placeholder={o.placeholder}
      aria-invalid={o.invalid || undefined}
      disabled={dis}
      onChange={(e) => set(k, e.target.value as never)}
    />
  );

  return (
    <div data-testid="trips-supplier-form" data-mode={supplier ? "edit" : "add"} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        {crumbs}
        <ProductsSubNav unitSlug={unitSlug} active="suppliers" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className={`${V_H1} [overflow-wrap:anywhere]`}>{title}</h1>
          {supplier ? (
            <Tag tone={archived ? "muted" : "ink"} testid="trips-supplier-status">
              {t(`status.${archived ? "ARCHIVED" : "ACTIVE"}`)}
            </Tag>
          ) : null}
        </div>
        {supplier ? (
          archived ? (
            <button type="button" data-testid="trips-supplier-restore" className={BTN} disabled={statusLocked} onClick={() => void restore()}>
              {t("list.restore")}
            </button>
          ) : (
            <button type="button" data-testid="trips-supplier-archive" className={BTN} disabled={statusLocked} onClick={() => setArchiving(true)}>
              <Icon name="archive" /> {t("list.archive")}
            </button>
          )
        ) : null}
      </div>
      {supplier ? <p data-testid="trips-supplier-productcount" className="text-sm text-[color:var(--color-ink-soft)]">{t("list.products")} · {t("list.productsVal", { n: supplier.productCount })}</p> : null}
      {supplier && dirty && !dis ? (
        <p data-testid="trips-supplier-dirty" role="status" className="text-[13px] text-[color:var(--color-ink-soft)]">
          {t("form.dirtyStatus")}
        </p>
      ) : null}
      {archived ? (
        <Note icon="archive" testid="trips-supplier-archived-note" title={t("form.archivedTitle")}>
          {t("form.archivedBody")}
        </Note>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">
        <Section title={t("form.secMain")} testid="trips-supplier-sec-main">
          <div>
            <FieldLabel label={t("form.name")} htmlFor="sup-name" />
            {inp("name", { id: "sup-name", testid: "trips-supplier-name", invalid: !!errs.name, max: 120 })}
            <FieldErr text={errs.name} testid="trips-supplier-err-name" />
          </div>
          <div>
            <FieldLabel label={t("form.code")} hint={t("form.codeHint")} htmlFor="sup-code" />
            {inp("code", { id: "sup-code", testid: "trips-supplier-code", invalid: !!errs.code, max: 20 })}
            <FieldErr text={errs.code} testid="trips-supplier-err-code" />
          </div>
          <div>
            <FieldLabel label={t("form.payee")} htmlFor="sup-payee" />
            <select id="sup-payee" data-testid="trips-supplier-payee" className={V_INPUT} value={f.payeeType} disabled={dis} onChange={(e) => set("payeeType", e.target.value)}>
              {PAYEES.map((p) => (
                <option key={p} value={p}>
                  {t(`payee.${p}`)}
                </option>
              ))}
            </select>
            {f.payeeType === "TH_PERSON" ? <FieldHint text={t("form.personPii")} /> : null}
          </div>
          <div>
            <FieldLabel label={t("form.vat")} htmlFor="sup-vat" />
            <select id="sup-vat" data-testid="trips-supplier-vat" className={V_INPUT} value={f.vat} disabled={dis} onChange={(e) => set("vat", e.target.value as Form["vat"])}>
              <option value="unknown">{t("form.vatUnknown")}</option>
              <option value="yes">{t("form.vatYes")}</option>
              <option value="no">{t("form.vatNo")}</option>
            </select>
          </div>
        </Section>

        <Section title={t("form.secRole")} sub={t("form.secRoleSub")} testid="trips-supplier-sec-role">
          <div role="radiogroup" aria-label={t("form.secRole")} className="flex flex-col gap-3">
            {ROLES.map((r) => (
              <ChoiceCard key={r} name="sellerRole" value={r} checked={f.sellerRole === r} disabled={dis} onChange={(v) => set("sellerRole", v)} title={t(`role.${r}`)} hint={t(`role.${r}Hint`)} testid={`trips-supplier-role-${r}`} />
            ))}
          </div>
          {f.sellerRole === "SHOP_AGENT" ? (
            <Note icon="warn" tone="ink" testid="trips-supplier-role-warn" title={t("role.agentWarnTitle")}>
              {t("role.agentNote")}
            </Note>
          ) : null}
        </Section>

        <Section title={t("form.secContact")} sub={t("form.secContactSub")} testid="trips-supplier-sec-contact">
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel label={t("form.email")} htmlFor="sup-email" />
              {inp("email", { id: "sup-email", testid: "trips-supplier-email", type: "email", invalid: !!errs.email, max: 254 })}
              <FieldErr text={errs.email} testid="trips-supplier-err-email" />
            </div>
            <div>
              <FieldLabel label={t("form.phone")} htmlFor="sup-phone" />
              {inp("phone", { id: "sup-phone", testid: "trips-supplier-phone", type: "tel", max: 40 })}
            </div>
            <div>
              <FieldLabel label={t("form.lineId")} htmlFor="sup-line" />
              {inp("lineId", { id: "sup-line", testid: "trips-supplier-line", max: 100 })}
            </div>
            <div>
              <FieldLabel label={t("form.person")} htmlFor="sup-person" />
              {inp("person", { id: "sup-person", testid: "trips-supplier-person", max: 120 })}
            </div>
          </div>
          <div>
            <FieldLabel label={t("form.channel")} hint={t("form.channelHint")} htmlFor="sup-channel" />
            <select id="sup-channel" data-testid="trips-supplier-channel" className={V_INPUT} value={f.channel} disabled={dis} onChange={(e) => set("channel", e.target.value)}>
              <option value="">{t("form.channelNone")}</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {t(`channel.${c}`)}
                </option>
              ))}
            </select>
          </div>
        </Section>

        <Section title={t("form.secTerms")} sub={t("form.secTermsSub")} testid="trips-supplier-sec-terms">
          <label className="flex min-h-11 items-center gap-3 text-sm text-[color:var(--color-ink)]">
            <input type="checkbox" data-testid="trips-supplier-terms-on" className="h-5 w-5 accent-[color:var(--color-ink)]" checked={f.termsOn} disabled={dis} onChange={(e) => set("termsOn", e.target.checked)} />
            {t("form.termsOn")}
          </label>
          {f.termsOn ? (
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <FieldLabel label={t("form.timing")} htmlFor="sup-timing" />
                <select id="sup-timing" data-testid="trips-supplier-timing" className={V_INPUT} value={f.timing} disabled={dis} onChange={(e) => set("timing", e.target.value)}>
                  {TIMINGS.map((x) => (
                    <option key={x} value={x}>
                      {t(`timing.${x}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel label={t("form.days")} htmlFor="sup-days" />
                {inp("days", { id: "sup-days", testid: "trips-supplier-days", invalid: !!errs.days, max: 3 })}
                <FieldErr text={errs.days} testid="trips-supplier-err-days" />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel label={t("form.deposit")} hint={t("form.depositHint")} htmlFor="sup-deposit" />
                {inp("deposit", { id: "sup-deposit", testid: "trips-supplier-deposit", invalid: !!errs.deposit, max: 6 })}
                <FieldErr text={errs.deposit} testid="trips-supplier-err-deposit" />
              </div>
              <div className="sm:col-span-3">
                <FieldLabel label={t("form.termsNote")} htmlFor="sup-tnote" />
                {inp("termsNote", { id: "sup-tnote", testid: "trips-supplier-terms-note", max: 500 })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--color-muted)]">{t("form.termsOff")}</p>
          )}
        </Section>
      </div>

      <Section title={t("form.note")} testid="trips-supplier-sec-note">
        <textarea data-testid="trips-supplier-note" className="input min-h-24 w-full min-w-0 text-sm" maxLength={1000} value={f.note} disabled={dis} onChange={(e) => set("note", e.target.value)} />
        <FieldHint text={t("form.noteHint")} />
      </Section>

      <div className="flex min-w-0 flex-col gap-3">
        <SupplierErr fail={a.fail} />
        {conflict ? (
          <button type="button" data-testid="trips-supplier-reload" className={`${BTN} w-fit`} disabled={dis} onClick={() => { a.setFail(null); refresh(); }}>
            <Icon name="reload" /> {t("common.reload")}
          </button>
        ) : null}
        {saved ? (
          <p role="status" data-testid="trips-supplier-saved" className="text-sm text-[color:var(--color-ink-soft)]">
            {t("form.saved")}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" data-testid="trips-supplier-save" className={`${BTN_PRIMARY} min-h-12 px-6`} disabled={dis} onClick={() => void save()}>
            {a.busy === "save" ? t("common.working") : supplier ? t("form.save") : t("form.create")}
          </button>
          <a href={base} className={BTN}>
            {t("form.back")}
          </a>
        </div>
      </div>
      {supplier && archiving ? (
        <ArchiveDialog
          unitSlug={unitSlug}
          item={supplier}
          refresh={false}
          onClose={() => setArchiving(false)}
          onDone={() => {
            setArchiving(false);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
