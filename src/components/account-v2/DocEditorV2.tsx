"use client";
import { ACCOUNT_FORBIDDEN_MESSAGE, isAccountForbiddenError } from "@/lib/modules/account/forbidden-shared";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";
import { LegalWarnings } from "./LegalWarnings";
import { effectiveIssueToggle, taxPointHintTh } from "@/lib/modules/account/tax-point-shared";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { computeDocTotals } from "@/lib/modules/account/totals";
import {
  approveDocAction,
  discardDraftAction,
  saveDraftAction,
  saveFavoriteLinesAction,
  searchContactsAction,
  searchProductsAction,
} from "@/lib/modules/account/editor-actions";
import { approveReceiptWithPaymentsAction } from "@/lib/modules/account/payment-actions";
import { MoneyText } from "@/components/ui/MoneyText";
import { ContactPicker, type ContactSearchResult } from "./ContactPicker";
import { ContactModal } from "./ContactModal";
import { contactModalBootAction, type ContactModalBoot } from "@/lib/modules/account/contact-modal-actions";
import { InputVatSection } from "./InputVatSection";
import { DEFAULT_INPUT_VAT_SETTINGS, defaultInputVatStatus, type InputVatStatus } from "@/lib/modules/account/input-vat-shared";
import { legalWarning } from "@/lib/core/settings/legal/warnings";
import { DepositSection, type DepositApplied } from "./DepositSection";
import { PaymentSection, boxTieOff, newPayBox, type PayBox } from "./PaymentSection";
import { DateInput } from "./DateInput";
import { DocAttachments } from "./DocAttachments";
import { DocLineTable } from "./DocLineTable";
import { DocTotals, MobileTotalsBar } from "./DocTotals";
import { EasyModeToggle, useAccMode } from "./EasyModeToggle";
import { Modal } from "./Modal";
import { RowActions } from "./RowActions";
import { AccountIcon } from "./AccountIcon";
import { SectionCard } from "./SectionCard";
import { formatDateTh } from "@/lib/ui/date";
import { payChannelLabel } from "@/lib/modules/account/pay-channel-label";
import { Stepper, type StepDef } from "./Stepper";
import { StickyBar } from "./StickyBar";
import { ToastProvider, useToast } from "./Toast";
import {
  PRICE_MODE_OPTIONS,
  reasonOptionsFor,
  WHT_TYPE_OPTIONS,
  newLineDraft,
  isBlankLine,
  type ContactOption,
  type DocDraftPayload,
  type DocEditorV2Props,
  type FavoriteSet,
  type LineDraft,
  type ProductOption,
} from "./doc-editor-types";

// ─────────────────────────────────────────────────────────────
// DocEditorV2 — ฟอร์มสร้าง/แก้เอกสารเต็มหน้า (DESIGN-SPEC-V2 §5.2 ส่วน A B C E G H I)
// ภาพอ้างอิงที่ต้องเหมือน: g1-invoice-form.png (เดสก์ท็อป) · g1-invoice-form-menu.png (เมนูอนุมัติ)
//                          g17-invoice-form.png (มือถือ: accordion + แถบยอดติดล่าง)
// WO 1.4 เติมส่วน D (เงินมัดจำ · `DepositSection`) และ F (รับชำระเงิน · `PaymentSection` ตาม g2)
//   D อยู่ระหว่าง "รายการ" กับ "สรุปยอด" (ยอดที่หักไหลเข้า `tot-deposit`/`tot-due`)
//   F โผล่เฉพาะใบเสร็จรับเงิน — ปุ่มอนุมัติเปลี่ยนไปเรียก `approveReceiptWithPaymentsAction`
//
// 🔴 ตัวเลขบนจอ = พรีวิวเท่านั้น — server action คำนวณใหม่ด้วย computeDocTotals ตัวเดียวกันก่อนบันทึกเสมอ
// ─────────────────────────────────────────────────────────────

const AUTOSAVE_MS = 2000;

/** ACCOUNT-FIX A2 — ขั้นถัดไปหลังอนุมัติ ("" = ไปหน้าเอกสารเฉย ๆ) · ผู้อ่าน = approveDocAction / ทางใบเสร็จด้านล่าง */
type ApproveNext = "" | "pay" | "print";

// ACC T1.4 (ส่งต่อจาก T1.2) — สวิตช์เดิม "รับรู้ภาษีขายงวดนี้" หลัง T1.2 มีผลแค่ "ชนิดเริ่มของบรรทัดที่ไม่มีสินค้าในทะเบียน"
//   (จุดรับผิดคิดต่อบรรทัดตามชนิด สินค้า/บริการ แล้ว) ⇒ ชื่อ/คำอธิบายบอกตามที่ทำจริง
/** ACC T1.4 — ข้อความจากทะเบียนคำเตือนกลาง (EXPENSE_PAYEE_MISSING · ม.65 ตรี (18)) */
const PAYEE_MISSING_TH = legalWarning("EXPENSE_PAYEE_MISSING").messageTh;
const VAT_NOW_LABEL = "รายการพิมพ์เองนับเป็นสินค้า";
const VAT_NOW_HELP =
  "ใช้กับบรรทัดที่ไม่ได้เลือกจากทะเบียนสินค้า: เปิด = สินค้า (ภาษีขายเกิดตอนออกใบ) · ปิด = บริการ (ภาษีขายเกิดตอนรับเงิน) — เปลี่ยนรายบรรทัดได้ที่ช่อง สินค้า/บริการ";

function Toggle({
  checked,
  onChange,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 text-sm"
      data-testid={testId}
    >
      <span
        className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
        style={{ background: checked ? "var(--color-ink)" : "var(--color-line)" }}
      >
        <span
          className="inline-block h-5 w-5 rounded-full transition-transform"
          style={{ background: "var(--color-surface)", transform: `translateX(${checked ? 22 : 2}px)` }}
        />
      </span>
      {label}
    </button>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]" htmlFor={htmlFor}>
      {label}
      {children}
    </label>
  );
}

/** WO 9.1 รอบ 2 (§13 · g17): แถวสรุปช่องหนึ่งของ "ส่วนหัวเอกสาร" บนมือถือ — แตะแล้วเปิดแผ่นเต็มจอแก้ค่านั้น */
function MobileFieldRow({
  label,
  value,
  sub,
  invalid,
  disabled,
  onClick,
  testId,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  invalid?: boolean;
  disabled?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      className="flex w-full items-center justify-between gap-2 border-b py-2.5 text-left disabled:opacity-60"
      style={invalid ? { boxShadow: "inset 0 0 0 2px var(--color-danger)", borderRadius: 8 } : undefined}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-[color:var(--color-muted)]">{label}</span>
        <span className="block truncate text-sm font-medium">{value}</span>
        {sub && <span className="block truncate text-xs text-[color:var(--color-muted)]">{sub}</span>}
      </span>
      {!disabled && (
        <span className="shrink-0 text-[color:var(--color-muted)]" aria-hidden>
          ›
        </span>
      )}
    </button>
  );
}

/** ACC 19 พ.ย. (ของค้าง T5.11) ▸ สาขาที่ออกเอกสาร — เลขที่เอกสารของสาขาอื่นใช้ลำดับแยกและขึ้นต้นด้วยรหัสสาขา (branches.ts) */
function BranchSelect({ branches, value, onChange, testId }: { branches: { code: string; label: string }[]; value: string; onChange: (code: string) => void; testId: string }) {
  return (
    <select className="input w-auto shrink-0" value={value} onChange={(e) => onChange(e.target.value)} aria-label="สาขาที่ออกเอกสาร" data-testid={testId}>
      {branches.map((b) => (
        <option key={b.code} value={b.code}>
          {b.label}
        </option>
      ))}
    </select>
  );
}

export function DocEditorV2(props: DocEditorV2Props) {
  return (
    <ToastProvider testId="toast">
      <EditorBody {...props} />
    </ToastProvider>
  );
}

function EditorBody(props: DocEditorV2Props) {
  const router = useRouter();
  const toast = useToast();
  const [mode] = useAccMode(props.accMode);
  const easy = mode === "easy";
  const [pending, startTransition] = useTransition();

  const [docId, setDocId] = useState<string | undefined>(props.docId);
  const docIdRef = useRef<string | undefined>(props.docId);
  // G14: บันทึกทีละคำสั่งเท่านั้น (ต่อคิว) — autosave ซ้อนกันตอนยังไม่มี docId เคยสร้างร่างเปล่าสะสมหลายใบ
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const [value, setValue] = useState(props.initial);
  const [contacts, setContacts] = useState<ContactOption[]>(props.contacts);
  const [products, setProducts] = useState<ProductOption[]>(props.products);
  const [tagOptions, setTagOptions] = useState<string[]>(props.tagOptions);
  const [favorites, setFavorites] = useState<FavoriteSet[]>(props.favorites);
  const [favName, setFavName] = useState("");
  const [attachmentCount, setAttachmentCount] = useState(props.attachments.length);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [draftMenuOpen, setDraftMenuOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [addingTag, setAddingTag] = useState(false);
  const [mobileTotalsOpen, setMobileTotalsOpen] = useState(false);
  // WO 9.1 รอบ 2 — คีย์บรรทัดที่เพิ่งกด "+ เพิ่มรายการ" บนมือถือ (ให้ DocLineTable เปิดแผ่นแก้ไขให้เองครั้งเดียว)
  const [autoEditLineKey, setAutoEditLineKey] = useState<string | null>(null);
  // WO 9.1 รอบ 2 — ช่องมือถือที่กำลังเปิดแผ่นแก้ไข (ผู้ติดต่อ/วันที่ออก/ครบกำหนด/ประเภทราคา/แท็ก/เพิ่มเติม)
  const [mobileFieldSheet, setMobileFieldSheet] = useState<
    "contact" | "issueDate" | "dueDate" | "priceMode" | "tags" | "more" | null
  >(null);
  // ── WO 1.4 ส่วน D/F ──
  const [depositApplied, setDepositApplied] = useState<DepositApplied[]>(props.depositApplied);
  const [depositDeducted, setDepositDeducted] = useState(props.depositDeductedSatang);
  const [payAdvanced, setPayAdvanced] = useState(false);
  const [payBoxes, setPayBoxes] = useState<PayBox[]>([]);
  const [payError, setPayError] = useState("");
  // ACC T1.7 — คำเตือนที่ต้องติ๊กยืนยัน (ใบเสร็จ/รับเงินลงเดือนที่ยื่นแล้ว) · กดอนุมัติซ้ำพร้อมรหัสที่ยืนยัน
  const [payLegal, setPayLegal] = useState<LegalWarning[]>([]);
  const [payAck, setPayAck] = useState<string[]>([]);
  // CRM C5.4-C ▸ round 13 · R12-1/R12-2: รายการรับที่ผูกกับร่างไว้แล้ว (อ่านอย่างเดียว) · ธงยืนยัน "ออกเป็นรับเงินสด" เมื่อรายการเดิมถูกยกเลิกหมด ◂
  const attachedPays = props.attachedPayments ?? [];
  const [cashConfirmed, setCashConfirmed] = useState(false);
  // round 14: ประเภทเงินได้ของรายการรับที่มีภาษีหัก ณ ที่จ่าย (แถวรับเงินไม่ได้เก็บไว้) — เสนอจากบรรทัดของร่าง · ไม่มี = ค่าเริ่มต้นเดียวกับกล่องรับเงิน (M40_8)
  const [attachedWhtType, setAttachedWhtType] = useState<Record<string, string>>(() =>
    Object.fromEntries(attachedPays.filter((p) => p.whtAmountSatang > 0).map((p) => [p.id, p.suggestedWhtIncomeType ?? "M40_8"])),
  );
  const payKeyRef = useRef(`pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const firstRender = useRef(true);
  const lastSavedRef = useRef("");

  // ── ยอดสด (สูตรเดียวกับ server) ──
  const totals = useMemo(
    () =>
      computeDocTotals({
        lines: value.lines.map((l) => ({
          qty: l.qty,
          unitPriceSatang: l.unitPriceSatang,
          discount: l.discount,
          vatRateBp: l.vatRateBp,
          whtRateBp: l.whtRateBp,
        })),
        priceMode: value.priceMode,
        vatRegistered: props.vatRegistered,
        vatRateBp: props.vatRateBp,
        docDiscount: value.docDiscount,
        depositDeductedSatang: depositDeducted,
        vatRounding: props.vatRounding, // TAXOPT F2 ◂
      }),
    [value.lines, value.priceMode, value.docDiscount, props.vatRegistered, props.vatRateBp, props.vatRounding, depositDeducted],
  );

  // ── validation (inline + toast รวม) ──
  // B08: บรรทัดว่างล้วน (ยังไม่แตะ) ไม่นับ — เว้นแต่ทุกบรรทัดว่าง (ต้องมีอย่างน้อยหนึ่งรายการ)
  const filledLines = useMemo(() => {
    const f = value.lines.filter((l) => !isBlankLine(l));
    return f.length > 0 ? f : value.lines;
  }, [value.lines]);
  const invalidLineKeys = useMemo(() => {
    const s = new Set<string>();
    for (const l of filledLines) {
      if (!l.name.trim() || l.qty <= 0) s.add(l.key);
      else if (props.requireLineAccount && !l.accountId) s.add(l.key);
    }
    return s;
  }, [filledLines, props.requireLineAccount]);
  // ACC T1.4 (จอข้อ 13 · checklist C6): เอกสารซื้อไม่มีผู้รับ = คำเตือน ไม่บล็อก (ม.65 ตรี (18) — ข้อมูลไม่เสีย) · ฝั่งขายยังต้องเลือก
  const payeeMissing = props.side === "expense" && !value.contactId;
  const missingContact = !value.contactId && props.side !== "expense";
  // ACC T1.4 — ตัวเลือกภาษีซื้อ (เอกสารซื้อที่ลงบัญชี · ใบลด/เพิ่มหนี้รับตามใบเดิม)
  const inputVatEnabled =
    props.side === "expense" && props.vatRegistered && !props.adjustMode && ["PURCHASE", "EXPENSE", "ASSET_PURCHASE"].includes(props.docType);
  const missingDate = !value.issueDate;
  // WO 1.6 §5.2 J — เหตุผลบังคับสำหรับเอกสารปรับปรุงหนี้ ("อื่น ๆ" ต้องกรอกข้อความเพิ่ม)
  const missingReason =
    !!props.adjustMode &&
    (!value.adjustReasonCode || (value.adjustReasonCode === "OTHER" && !value.adjustReasonText.trim()));
  const capExceeded = props.capSatang != null && totals.grandTotal > props.capSatang;
  const valid = !missingContact && !missingDate && !missingReason && value.lines.length > 0 && invalidLineKeys.size === 0;

  const payload = useCallback(
    (): DocDraftPayload => ({
      systemId: props.systemId,
      docType: props.docType,
      docId: docIdRef.current ?? docId, // G14: อ่านจาก ref — บันทึกที่ค้างอยู่เพิ่งได้ docId มา (state ยังไม่ทัน render) ห้ามสร้างร่างซ้ำ
      // WO 1.6 — เอกสารอ้างอิงจาก wizard ขั้น ① (server ใช้เฉพาะตอนสร้างใหม่ — ไม่มีผลถ้า docId มีค่าแล้ว)
      refId: props.refDoc?.id ?? null,
      value: { ...value, lines: filledLines.map(({ key: _key, ...rest }) => rest) }, // B08: ไม่ส่งบรรทัดว่างล้วน
    }),
    [props.systemId, props.docType, docId, props.refDoc?.id, value, filledLines],
  );

  const saveOnce = useCallback(
    async (opts?: { silent?: boolean }): Promise<string | null> => {
      if (!valid) {
        if (!opts?.silent) {
          setShowErrors(true);
          toast.error("โปรดกรอกช่องที่ไฮไลต์");
        }
        return null;
      }
      setSaving(true);
      try {
        const res = await saveDraftAction(payload());
        if (res.ok) {
          docIdRef.current = res.docId;
          setDocId(res.docId);
          setSavedAt(res.savedAt);
          setSaveError("");
          if (!opts?.silent) toast.success("บันทึกร่างแล้ว");
          return res.docId;
        }
        setSaveError(res.reason);
        if (!opts?.silent) toast.error(res.reason);
        return null;
      } finally {
        setSaving(false);
      }
    },
    [valid, payload, toast],
  );
  const saveOnceRef = useRef(saveOnce);
  saveOnceRef.current = saveOnce;
  const save = useCallback((opts?: { silent?: boolean }): Promise<string | null> => {
    const run = saveChain.current.then(() => saveOnceRef.current(opts));
    saveChain.current = run.catch(() => null);
    return run;
  }, []);

  // ── autosave: หยุดพิมพ์ 2 วิ → บันทึกร่าง (ครั้งแรกสร้าง · ครั้งถัดไปทับใบเดิม ไม่กินเลขรัน) ──
  useEffect(() => {
    const snap = JSON.stringify(value);
    if (firstRender.current) {
      firstRender.current = false;
      lastSavedRef.current = snap; // โหลดหน้ามาเฉย ๆ ไม่ถือว่าแก้ → ไม่บันทึก
      return;
    }
    // กันวนซ้ำ: หลังบันทึกเสร็จ state จะเปลี่ยน (docId/savedAt) แต่ "ค่าในฟอร์ม" เท่าเดิม ⇒ ไม่ยิงซ้ำ
    if (!valid || snap === lastSavedRef.current) return;
    const t = setTimeout(() => {
      lastSavedRef.current = snap;
      void save({ silent: true });
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [value, valid, save]);

  // ── ตัวช่วยแก้ค่า ──
  const set = <K extends keyof typeof value>(k: K, v: (typeof value)[K]) => setValue((p) => ({ ...p, [k]: v }));
  // ── ACC T1.2: ชนิดบรรทัด + สวิตช์ "ออกใบกำกับภาษีพร้อมกัน" (ค่าเริ่มตามชนิดบรรทัด × ค่าตั้ง · ผู้ใช้กดแล้ว = ค่าของใบนี้) ──
  const salesKinds = props.side === "revenue" && props.vatRegistered && props.docType !== "TAX_INVOICE";
  const lineKindDefault: "GOODS" | "SERVICE" | null = salesKinds ? (value.recognizeVatNow ? "GOODS" : "SERVICE") : null;
  // ACC T3.2 ▸ ฐานหัก ณ ที่จ่ายของฟอร์ม = ก่อน VAT เฉพาะบรรทัดที่ติดธงหัก · ไม่มีธง = ไม่นับบรรทัดสินค้า (เดิม afterDiscount ทั้งใบ) ◂
  const editorWhtBase = (() => {
    const flagged = value.lines.some((l) => !!l.whtIncomeType || (l.whtRateBp ?? 0) > 0);
    return totals.lines.reduce((sum, b, i) => {
      const l = value.lines[i];
      if (!l) return sum;
      const take = flagged ? !!l.whtIncomeType || (l.whtRateBp ?? 0) > 0 : (l.lineKind ?? lineKindDefault) !== "GOODS";
      return take ? sum + b.net : sum;
    }, 0);
  })();
  const kindsPresent = {
    goods: value.lines.some((l) => (l.lineKind ?? lineKindDefault) === "GOODS"),
    service: value.lines.some((l) => (l.lineKind ?? lineKindDefault) === "SERVICE"),
  };
  const taxSettings = props.taxInvoiceSettings ?? { goodsOnIssue: true, mode: "ON_PAYMENT" as const };
  const autoTaxEffective =
    props.docType === "RECEIPT" ? value.autoTaxInvoice === true : effectiveIssueToggle(value.autoTaxInvoice, taxSettings, kindsPresent);
  const autoTaxHint = props.docType === "INVOICE" && props.vatRegistered ? taxPointHintTh(value.autoTaxInvoice, taxSettings, kindsPresent) : "";
  const patchLine = (key: string, patch: Partial<LineDraft>) =>
    setValue((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  // audit 1214 H-04 — บรรทัดใหม่ได้บัญชีเริ่มต้นของชนิดนี้ (ซื้อสินทรัพย์ = 1610) แทนช่องว่าง
  const freshLine = () => ({ ...newLineDraft(props.vatRateBp), accountId: props.defaultLineAccountId ?? null });
  const addLine = () => setValue((p) => ({ ...p, lines: [...p.lines, freshLine()] }));
  // WO 9.1 รอบ 2 (§13 · g17): มือถือกด "+ เพิ่มรายการ" แล้วเปิดแผ่นแก้ไขของบรรทัดใหม่ทันที (การ์ดอ่านอย่างเดียว
  // ต้องมีทางเข้าไปกรอกทันที ไม่ใช่โผล่การ์ดว่างแล้วต้องกด ⋯→แก้ไขเองอีกที)
  const addLineMobile = () => {
    const draft = freshLine();
    setValue((p) => ({ ...p, lines: [...p.lines, draft] }));
    setAutoEditLineKey(draft.key);
  };
  const duplicateLine = (key: string) =>
    setValue((p) => {
      const idx = p.lines.findIndex((l) => l.key === key);
      if (idx < 0) return p;
      const copy = { ...p.lines[idx], key: `l${Math.random().toString(36).slice(2, 10)}` };
      const next = [...p.lines];
      next.splice(idx + 1, 0, copy);
      return { ...p, lines: next };
    });
  const removeLine = (key: string) =>
    setValue((p) => ({ ...p, lines: p.lines.length > 1 ? p.lines.filter((l) => l.key !== key) : p.lines }));
  const reorderLine = (from: number, to: number) =>
    setValue((p) => {
      const next = [...p.lines];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...p, lines: next };
    });

  const searchContacts = async (q: string): Promise<ContactSearchResult[]> => {
    const rows = await searchContactsAction(props.systemId, q);
    setContacts(rows);
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      sub: c.sub,
      meta: { member: c.member, overdueSatang: c.outstandingSatang },
    }));
  };
  const searchProducts = async (q: string): Promise<ProductOption[]> => {
    const rows = await searchProductsAction(props.systemId, q);
    setProducts((prev) => [...rows, ...prev.filter((p) => !rows.some((r) => r.id === p.id))]);
    return rows;
  };

  // ACCOUNT-FIX B4 — "+ สร้างผู้ติดต่อ" เปิด ContactModal ซ้อนในฟอร์ม (ไม่ออกจากหน้า ร่างที่กรอกไม่หาย) แล้วเลือกผู้ติดต่อใหม่ให้เลย
  const [contactBoot, setContactBoot] = useState<ContactModalBoot | null>(null);
  const [contactBootErr, setContactBootErr] = useState("");
  const openContactModal = () => {
    setContactBootErr("");
    contactModalBootAction(props.systemId)
      .then(setContactBoot)
      .catch(() => setContactBootErr("เปิดหน้าต่างสร้างผู้ติดต่อไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  };

  const pickContact = (id: string, name: string) => {
    const c = contacts.find((x) => x.id === id);
    setValue((p) => {
      const dueDate =
        c && c.creditTermDays && c.creditTermDays > 0 && p.issueDate
          ? isoPlusDays(p.issueDate, c.creditTermDays)
          : p.dueDate;
      // ACC T1.4 (ค้างหลังภาพจอ) ▸ เปลี่ยนคู่ค้า = สถานะภาษีซื้อของใบคิดใหม่ตามคู่ค้าใหม่ — เว้นแต่ผู้ใช้เลือกเองต่างจากค่าเริ่มของคู่ค้าเดิม ◂
      const prevC = contacts.find((x) => x.id === p.contactId);
      const prevDefault = defaultInputVatStatus({ vendorTaxId: prevC?.taxId ?? null, settings: props.inputVatSettings ?? DEFAULT_INPUT_VAT_SETTINGS }).status;
      const inputVatStatus = p.inputVatStatus && p.inputVatStatus !== prevDefault ? p.inputVatStatus : null;
      return {
        ...p,
        contactId: id,
        contactLabel: name,
        dueDate,
        priceMode: c?.priceMode ?? p.priceMode,
        ...(props.side === "expense" ? { inputVatStatus } : {}),
      };
    });
  };

  const selectedContact = contacts.find((c) => c.id === value.contactId);
  const inputVatSettings = props.inputVatSettings ?? DEFAULT_INPUT_VAT_SETTINGS;
  const inputVatDocEffective: InputVatStatus =
    value.inputVatStatus ?? defaultInputVatStatus({ vendorTaxId: selectedContact?.taxId ?? null, settings: inputVatSettings }).status;

  const steps: StepDef[] = props.steps.map((s) => ({
    code: s.code,
    label: s.label,
    docNo: s.docNo,
    state: s.state,
  }));
  const stepHref = (code: string) => props.steps.find((s) => s.code === code)?.href;

  // ── WO 1.4 ส่วน F: กล่อง "ครั้งที่ 1" ตั้งต้นของใบเสร็จ = ยอดเต็มใบ (แก้ได้) ──
  useEffect(() => {
    if (!props.paymentEnabled || attachedPays.length > 0) return;
    setPayBoxes((prev) =>
      prev.length > 0
        ? prev
        : [newPayBox(value.issueDate, totals.grandTotal, null, props.legal.whtSuggest)], // G16: ผู้ใช้เลือกช่องทางเอง
    );
  }, [props.paymentEnabled, props.paymentChannels, value.issueDate, totals.grandTotal, attachedPays.length]);

  // ACCOUNT-FIX A2: "อนุมัติและ…" ต้องพาไปขั้นถัดไปจริง — print = หน้าพิมพ์ของใบที่เพิ่งออก · pay = หน้าเอกสาร
  //   เปิดแผงรับชำระเอง (approveDocAction อ่าน `next`) · "ส่งอีเมล" เอาออก (ยังไม่มีระบบส่งเอกสารทางอีเมล)
  // U11/B08: ปุ่มไหนถูกกด = ปุ่มนั้นเท่านั้นที่แสดง "กำลัง…" (เดิมใช้ pending ตัวเดียว → บันทึกร่างแล้วปุ่มอนุมัติขึ้น "กำลังอนุมัติ…")
  // UR4 (React 19): setState ภายใน async startTransition = อัปเดตแบบ transition — ไม่ขึ้นจอจนการกระทำทั้งก้อนจบ และ isPending
  //   ไม่นับ router.push ที่เรียกหลัง await (หลุดขอบเขต transition) ⇒ เดิมป้าย "กำลัง…" ไม่ขึ้น · ตัวกันกดซ้ำอ่าน state เก่า (เท็จเสมอ)
  //   · ปุ่มกลับมากดได้ระหว่างรอเปลี่ยนหน้า 3–6 วิ  แก้ตามความหมายของ React 19:
  //   (1) ตั้ง busyKind แบบปกติ (urgent) "ก่อน" startTransition → ป้ายขึ้นทันที · ตัวกันกดซ้ำเป็น ref (อ่านค่าปัจจุบันเสมอ)
  //   (2) งานหลัง await ที่ต้องนับรวม (router.push/refresh · server action อนุมัติที่ redirect) ห่อ startTransition อีกชั้น
  //       ⇒ isPending ค้างจนการเปลี่ยนหน้าเสร็จ/ล้มจริง  (3) ปลด busy เมื่อ transition ทั้งหมดจบแล้ว (ล้มหรือหน้าเดิม) — ไม่ใช่ใน finally
  const [busyKind, setBusyKind] = useState<"save" | "approve" | null>(null);
  const busyRef = useRef<"save" | "approve" | null>(null);
  const beginBusy = (kind: "save" | "approve"): boolean => {
    if (busyRef.current) return false;
    busyRef.current = kind;
    setBusyKind(kind);
    return true;
  };
  const endBusy = () => {
    busyRef.current = null;
    setBusyKind(null);
  };
  // transition จบ (pending → false) แต่ busy ยังค้าง = ล้ม/อยู่หน้าเดิม (เช่น redirect กลับมาพร้อม ?err) → ปลดให้กดใหม่ได้
  const sawPendingRef = useRef(false);
  useEffect(() => {
    if (pending) {
      sawPendingRef.current = true;
      return;
    }
    if (sawPendingRef.current && busyRef.current) endBusy();
    sawPendingRef.current = false;
  }, [pending]);
  const approveInner = async (next: ApproveNext) => {
    {
      if (capExceeded) {
        setShowErrors(true);
        toast.error("ยอดเกินยอดคงเหลือของเอกสารอ้างอิง — แก้ยอดหรือเลือกเอกสารอ้างอิงใหม่");
        return;
      }
      const id = await save();
      if (!id) return;
      // ── ใบเสร็จรับเงิน (g2): อนุมัติ = ออกเอกสาร + บันทึกการรับชำระที่กรอกไว้ในคำสั่งเดียว ──
      if (props.paymentEnabled) {
        setPayError("");
        // round 13 · R12-2: รายการรับเดิมถูกยกเลิก/เช็คเด้งหมด และไม่ได้กรอกการรับเงินใหม่ ⇒ ต้องยืนยันก่อน (ระบบจะบันทึกเป็นรับเงินสด)
        if (props.attachedAllVoided && attachedPays.length === 0 && !payBoxes.some((b) => boxTieOff(b) > 0) && !cashConfirmed) {
          const msg = "รายการรับชำระเดิมถูกยกเลิก/เช็คเด้ง — ถ้าออกใบเสร็จตอนนี้จะบันทึกเป็นรับเงินสด ติ๊กยืนยันก่อน หรือกรอกการรับเงินใหม่";
          setPayError(msg);
          toast.error(msg);
          return;
        }
        // G16: การรับเงินที่กรอกไว้ต้องมีช่องทางที่ผู้ใช้เลือกเอง (เดิมไม่เลือก = บันทึกเป็นเงินสดเงียบ ๆ)
        const noChannel = attachedPays.length === 0 ? payBoxes.findIndex((b) => boxTieOff(b) > 0 && !b.financeAccountId) : -1;
        if (noChannel >= 0) {
          const msg = `เลือกช่องทางรับเงินของครั้งที่ ${noChannel + 1} ก่อนอนุมัติ`;
          setPayError(msg);
          toast.error(msg);
          return;
        }
        const res = await approveReceiptWithPaymentsAction(
          props.systemId,
          id,
          // round 13/14 · R12-1: ร่างที่ผูกรายการรับไว้แล้ว ⇒ ส่ง "รายการเดิม" กลับเป็นแถว (เท่ากันทุกช่อง ⇒ server ข้ามการผูก ออกเอกสาร
          //   + ออกหนังสือรับรองหัก ณ ที่จ่ายด้วยประเภทเงินได้/อัตราของแถว — เหมือนกดซ้ำด้วยคีย์เดิม)
          attachedPays.length > 0
            ? attachedPays.map((p) => ({
                paidAt: p.paidAt,
                financeAccountId: p.financeAccountId,
                amountSatang: p.amountSatang,
                note: "",
                whtIncomeType: p.whtAmountSatang > 0 ? (attachedWhtType[p.id] as never) : null,
                whtRateBp: p.whtAmountSatang > 0 ? p.whtRateBp : null,
                whtAmountSatang: p.whtAmountSatang,
                feeSatang: 0,
                cheque: p.chequeNo ? { chequeNo: p.chequeNo, bankName: p.bankName ?? "", chequeDate: p.chequeDate ?? p.paidAt } : null,
              }))
            : payBoxes.filter((b) => boxTieOff(b) > 0).map((b) => ({
            paidAt: b.paidAt,
            financeAccountId: b.financeAccountId,
            amountSatang: b.amountSatang,
            note: b.note,
            whtIncomeType: b.whtOn ? (b.whtIncomeType as never) : null,
            whtRateBp: b.whtOn ? b.whtRateBp : null,
            whtAmountSatang: b.whtOn ? b.whtAmountSatang : 0,
            feeSatang: b.feeSatang,
            cheque: b.chequeOn
              ? { chequeNo: b.chequeNo, bankName: b.bankName, chequeDate: b.chequeDate }
              : null,
          })),
          payKeyRef.current,
          payAck,
        );
        if (!res.ok) {
          if (res.legal) {
            setPayLegal(res.legal.warnings);
            setPayAck([]);
            setPayError("มีคำเตือนตามกฎหมาย — อ่านแล้วติ๊ก «รับทราบคำเตือนและทำต่อ» แล้วกดอนุมัติอีกครั้ง");
            return;
          }
          setPayError(res.reason);
          toast.error(res.reason);
          return;
        }
        toast.success(`อนุมัติ${props.docLabel} ${res.docNo} แล้ว`);
        // ใบเสร็จ: การรับเงินบันทึกพร้อมการออกแล้ว ⇒ ตัวเลือกที่มีความหมายคือ "พิมพ์" เท่านั้น
        // UR4: หลัง await ต้องห่อ startTransition อีกชั้น ไม่งั้นการเปลี่ยนหน้าไม่อยู่ใน isPending (ปุ่มกลับมากดได้ระหว่างรอ)
        startTransition(() => {
          router.push(next === "print" ? `${props.basePath}/print/${id}` : res.href);
          router.refresh();
        });
        return true;
      }
      // UR4: เรียก server action อนุมัติ (redirect ไปหน้าเอกสาร) ในขอบเขต transition เดียวกัน — เดิม requestSubmit()
      //   แยกเป็น action ของฟอร์มอีกตัว ⇒ ฝั่งนี้จบทันที ปุ่มปลดล็อกทั้งที่ server ยังทำงานอยู่ 3–6 วิ
      const fd = new FormData();
      fd.set("systemId", props.systemId);
      fd.set("docType", props.docType);
      fd.set("id", id);
      fd.set("next", next);
      startTransition(async () => {
        try {
          await approveDocAction(fd);
        } catch (e) {
          // H-10: ไม่มีสิทธิ์ = ข้อความไทยบนหน้าเดิม (ข้อมูลที่กรอกยังอยู่) · error อื่นไปขอบเขต error ของหน้าตามเดิม
          if (!isAccountForbiddenError(e)) throw e;
          toast.error(ACCOUNT_FORBIDDEN_MESSAGE);
        }
      });
      return true;
    }
  };
  // UR4: ป้าย "กำลังอนุมัติ…" ขึ้นทันที (busy ตั้งนอก transition) · ปุ่มอื่นทั้งหมดถูกล็อกจนเปลี่ยนหน้าเสร็จ/ล้ม
  const approve = (next: ApproveNext) => {
    if (props.canIssue === false) return; // H-10: ปุ่มถูกซ่อนแล้ว — กันทางลัดอื่นด้วย
    if (!beginBusy("approve")) return;
    startTransition(async () => {
      let navigating = false;
      try {
        navigating = (await approveInner(next)) === true;
      } catch (e) {
        if (!isAccountForbiddenError(e)) throw e;
        toast.error(ACCOUNT_FORBIDDEN_MESSAGE); // H-10
      } finally {
        if (!navigating) endBusy();
      }
    });
  };

  // ตัวเลือกการอนุมัติที่ไปต่อได้จริงของชนิดนี้ (ใช้ร่วมเดสก์ท็อป + มือถือ 2 จุด)
  const payLabel = props.side === "expense" ? "อนุมัติและบันทึกจ่าย" : "อนุมัติและรับชำระ";
  // audit 1214 H-10 — ไม่มีสิทธิ์ออกเอกสาร ⇒ ไม่มีตัวเลือกอนุมัติเลย (เดิมกดแล้ว server โยน ForbiddenError → หน้า error 500)
  const canIssue = props.canIssue !== false;
  const approveFollowUps: { next: Exclude<ApproveNext, "">; icon: string; label: string }[] = !canIssue
    ? []
    : [
        { next: "print", icon: "printer", label: "อนุมัติและพิมพ์" },
        ...(props.payAfterIssue && !props.paymentEnabled ? [{ next: "pay" as const, icon: "cash", label: payLabel }] : []),
      ];

  const saveDraftAndGo = (where: "detail" | "new") => {
    if (!beginBusy("save")) return;
    startTransition(async () => {
      let navigating = false;
      try {
        const id = await save();
        if (!id) return;
        navigating = true;
        // UR4: ห่อ transition อีกชั้นหลัง await — isPending ค้างจนหน้าใหม่ขึ้น
        startTransition(() => {
          router.push(where === "new" ? `${props.listPath}/new` : `${props.detailPathFor}/${id}`);
          router.refresh();
        });
      } catch (e) {
        if (!isAccountForbiddenError(e)) throw e;
        toast.error(ACCOUNT_FORBIDDEN_MESSAGE); // H-10
      } finally {
        if (!navigating) endBusy();
      }
    });
  };

  // §5.2 C "รายการโปรด" — บันทึกชุดบรรทัดปัจจุบันไว้ใช้ซ้ำ (เก็บใน AccountSettings.docConfig ผ่าน action)
  const saveFavorite = () =>
    startTransition(async () => {
      const name = favName.trim();
      const lines = value.lines.filter((l) => l.name.trim()).map(({ key: _key, ...rest }) => rest);
      if (!name) {
        toast.error("กรุณาตั้งชื่อชุดรายการ");
        return;
      }
      if (lines.length === 0) {
        toast.error("ไม่มีรายการให้บันทึก");
        return;
      }
      const res = await saveFavoriteLinesAction(props.systemId, name, lines);
      if (!res.ok) {
        toast.error(res.reason);
        return;
      }
      setFavorites((prev) => [...prev.filter((f) => f.name !== name), { name, lines }]);
      setFavName("");
      toast.success("บันทึกรายการโปรดแล้ว");
    });

  /** ร่างที่ "ฟอร์มนี้สร้างเอง" ระหว่าง autosave (เข้าหน้ามาแบบ /new) — กดยกเลิกแล้วต้องไม่ทิ้งร่างผีไว้
   *  ⚠️ เข้ามาทาง /[docId]/edit (props.docId มีค่า) = ร่างของผู้ใช้เอง → "ยกเลิก" แค่ออกจากหน้า ห้ามยกเลิกร่าง */
  const autoCreatedDraft = !props.docId && !!docId;

  const headerComplete = !missingContact && !missingDate;
  const linesComplete = value.lines.length > 0 && invalidLineKeys.size === 0;

  return (
    <div className="flex w-full max-w-5xl flex-col gap-4 pb-40 md:pb-28" data-testid="doc-editor-v2">
      {contactBootErr && <p className="text-sm text-[color:var(--color-danger)]" role="alert">{contactBootErr}</p>}
      {contactBoot && (
        <ContactModal
          systemId={props.systemId}
          contactsPath={`${props.basePath}/contacts`}
          contact={null}
          nextCode={contactBoot.nextCode}
          groups={contactBoot.groups}
          owners={contactBoot.owners}
          dbdEnabled={contactBoot.dbdEnabled}
          dbdDisabledReason={contactBoot.dbdDisabledReason}
          defaultTab={contactBoot.defaultTab}
          whtRates={contactBoot.whtRates}
          onSaved={(c) => {
            setContactBoot(null);
            pickContact(c.id, c.name);
            setMobileFieldSheet(null);
          }}
          onClose={() => setContactBoot(null)}
        />
      )}
      {/* มือถือ (g17 รอบ 2): แถบบนสุด ‹ ย้อนกลับ + ชื่อชนิดเอกสาร + ⋯ — เดสก์ท็อปใช้ breadcrumb ของ shell แทน */}
      <div className="-mx-4 flex items-center justify-between border-b bg-[color:var(--color-surface)] px-2 py-2 md:hidden">
        <Link href={props.listPath} aria-label="ย้อนกลับ" className="flex h-11 w-11 items-center justify-center text-xl" data-testid="editor-back-m">
          ‹
        </Link>
        <span className="min-w-0 flex-1 truncate text-center text-sm font-medium">{props.docLabel}</span>
        <RowActions
          testId="editor-topmore-m"
          label="ตัวเลือกเพิ่มเติม"
          items={[
            { label: "บันทึกและสร้างใหม่", onClick: () => saveDraftAndGo("new") },
            ...approveFollowUps.map((o) => ({ label: o.label, onClick: () => approve(o.next) })),
            ...(!autoCreatedDraft ? [{ label: "ยกเลิก", href: props.listPath, sepBefore: true }] : []),
          ]}
          danger={
            autoCreatedDraft
              ? {
                  triggerLabel: "ยกเลิกร่าง",
                  title: "ยกเลิกร่างนี้?",
                  detail: "ร่างที่สร้างระหว่างพิมพ์จะถูกลบทิ้ง",
                  confirmLabel: "ยืนยันยกเลิก",
                  action: discardDraftAction,
                  fields: { systemId: props.systemId, docType: props.docType, id: docId ?? "" },
                }
              : undefined
          }
        />
      </div>

      {/* หัวหน้า */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h1 className="text-xl font-semibold">
            {docId ? "แก้ไข" : "สร้าง"}
            {props.docLabel}
          </h1>
          <span className="text-sm text-[color:var(--color-muted)]" data-testid="doc-head-no">
            {value.docNo || "เลขที่ออกเมื่ออนุมัติ"} · ร่าง
          </span>
          {/* WO 1.6 §5.2 J — chip เอกสารอ้างอิงในหัวฟอร์ม (โหมด wizard เท่านั้น) */}
          {props.refDoc && (
            <Link
              href={props.refDoc.href}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs"
              style={{ background: "var(--color-surface-2)", color: "var(--color-accent)" }}
              data-testid="ref-chip"
            >
              อ้างอิง{props.refDoc.label} {props.refDoc.docNo ?? "—"}
            </Link>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[color:var(--color-muted)]" data-testid="autosave-state" aria-live="polite">
            {saving ? "กำลังบันทึกร่าง…" : savedAt ? "บันทึกร่างอัตโนมัติแล้ว" : ""}
          </span>
          <EasyModeToggle ssrMode={props.accMode} testId="acc-mode" />
        </div>
      </div>

      {/* WO 1.6 §5.2 J — สเต็ปเปอร์ wizard 2 ขั้น (① เลือกเอกสาร ✓ · ② ฟอร์มปัจจุบัน) */}
      {props.adjustMode && (
        <div className="card px-5 py-4">
          <Stepper
            steps={[
              { code: "1", label: "เลือกเอกสาร", state: "done" },
              { code: "2", label: props.docLabel, state: "current" },
            ]}
            testId="wizard-step"
          />
        </div>
      )}

      {/* A — stepper */}
      {steps.length > 1 && (
        <div className="card px-5 py-4">
          <Stepper steps={steps} hrefFor={(s) => stepHref(s.code)} testId="doc-steps" />
        </div>
      )}

      {/* WO 1.6 §5.2 J — เหตุผลการปรับปรุงหนี้ (ม.86/10) + เพดานยอดคงเหลือของเอกสารอ้างอิง */}
      {props.adjustMode && (
        <SectionCard title="เหตุผลการปรับปรุงหนี้" complete={!missingReason} testId="sec-reason">
          {props.refDoc && props.capSatang != null && (
            <p
              className="text-sm"
              data-testid="cap-line"
              style={capExceeded ? { color: "var(--color-danger)" } : undefined}
            >
              ยอดคงเหลือของเอกสารอ้างอิง <MoneyText satang={props.capSatang} decimals /> — ลดได้ไม่เกินนี้
              {capExceeded && " · ยอดในฟอร์มนี้เกินยอดคงเหลือ"}
            </p>
          )}
          {!props.refDoc && <p className="text-sm text-[color:var(--color-muted)]">ไม่อ้างอิงเอกสารเดิม</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={props.docType.startsWith("DEBIT_NOTE") ? "เหตุผล (เหตุเพิ่มหนี้ ม.82/9)" : props.docType.startsWith("CREDIT_NOTE") ? "เหตุผล (เหตุลดหนี้ ประกาศ VAT ฉ.82 ข้อ 2)" : "เหตุผล"} htmlFor="fld-reason">
              <span
                style={
                  showErrors && missingReason
                    ? { display: "block", borderRadius: 8, boxShadow: "0 0 0 2px var(--color-danger)" }
                    : undefined
                }
              >
                <select
                  id="fld-reason"
                  className="input"
                  value={value.adjustReasonCode}
                  onChange={(e) => set("adjustReasonCode", e.target.value)}
                  data-testid="reason-select"
                >
                  <option value="">— เลือกเหตุผล —</option>
                  {reasonOptionsFor(props.docType).map((o) => ( // ACC T2.3 ▸ สองกลุ่มตามประกาศ + อื่น ๆ ◂
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </span>
            </Field>
            <Field label={value.adjustReasonCode === "OTHER" ? "ระบุเหตุผล (บังคับ)" : "รายละเอียดเพิ่มเติม"} htmlFor="fld-reason-text">
              <input
                id="fld-reason-text"
                className="input"
                maxLength={500}
                value={value.adjustReasonText}
                onChange={(e) => set("adjustReasonText", e.target.value)}
                data-testid="reason-text"
              />
            </Field>
            {/* ACC T2.3 ▸ ใบลด/เพิ่มหนี้ที่ได้รับ: เลขที่เอกสารของผู้ขาย = ช่อง "อ้างอิง" · วันที่เอกสารของผู้ขาย ◂ */}
            {props.side === "expense" && (props.docType === "CREDIT_NOTE_RECEIVED" || props.docType === "DEBIT_NOTE_RECEIVED") && (
              <Field label="วันที่เอกสารของผู้ขาย (เลขที่ใส่ในช่องอ้างอิง)" htmlFor="fld-vendor-doc-date">
                <DateInput id="fld-vendor-doc-date" value={value.vendorDocDate ?? ""} onChange={(v) => set("vendorDocDate", v)} testId="vendor-doc-date" />
              </Field>
            )}
          </div>
        </SectionCard>
      )}

      {/* การ์ดหัวของ g2: เลขที่เอกสาร · ผู้ติดต่อ · อ้างอิงใบแจ้งหนี้ · ยอด (เฉพาะฟอร์มที่มีส่วน F) */}
      {props.paymentEnabled && (
        <div className="card flex flex-wrap items-center gap-x-7 gap-y-3" data-testid="pay-head">
          <HeadStat label="เลขที่เอกสาร" value={value.docNo || "—"} />
          <HeadStat label="ผู้ติดต่อ" value={value.contactLabel || "—"} />
          {props.sourceDoc && (
            <HeadStat
              label={`อ้างอิง${props.sourceDoc.label}`}
              value={
                <Link href={props.sourceDoc.href} className="text-[color:var(--color-accent)] underline">
                  {props.sourceDoc.docNo ?? "—"}
                </Link>
              }
            />
          )}
          <span className="flex-1" />
          <div className="text-right">
            <div className="text-xs text-[color:var(--color-muted)]">ยอด</div>
            <div className="text-xl font-semibold tabular-nums" data-testid="pay-head-total">
              <MoneyText satang={totals.grandTotal} decimals />
            </div>
          </div>
        </div>
      )}

      {saveError && <p className="text-sm text-[color:var(--color-danger)]">{saveError}</p>}

      {/* B — ส่วนหัวเอกสาร */}
      <SectionCard title="ส่วนหัวเอกสาร" complete={headerComplete} testId="sec-header">
        {/* ── มือถือ (g17 รอบ 2): แถวสรุปอ่านง่าย ๆ แตะแล้วเปิดแผ่นเต็มจอแก้ทีละช่อง — เดสก์ท็อปไม่แตะ (ด้านล่างเป็น hidden md:block)
            g17 ไม่มีแถว "เลขที่เอกสาร" แยกในนี้ (เห็นในหัว H1 อยู่แล้ว) — เริ่มที่ "ผู้ติดต่อ" ตรงเป๊ะตามแบบ ── */}
        <div className="flex flex-col md:hidden">
          <MobileFieldRow
            label="ผู้ติดต่อ"
            value={value.contactLabel || "แตะเพื่อเลือกผู้ติดต่อ"}
            sub={
              selectedContact ? (
                <>
                  {selectedContact.member ? "สมาชิก" : ""}
                  {selectedContact.sub ? ` · ${selectedContact.sub}` : ""} · ค้างรับ{" "}
                  <MoneyText satang={selectedContact.outstandingSatang ?? 0} decimals />
                </>
              ) : undefined
            }
            invalid={showErrors && missingContact}
            onClick={() => setMobileFieldSheet("contact")}
            testId="fld-contact-row"
            disabled={!!(props.adjustMode && props.refDoc)}
          />
          <MobileFieldRow
            label="วันที่ออก"
            value={value.issueDate ? formatDateTh(value.issueDate) : "แตะเพื่อเลือกวันที่"}
            invalid={showErrors && missingDate}
            onClick={() => setMobileFieldSheet("issueDate")}
            testId="fld-issue-row"
          />
          {!props.adjustMode && (
            <MobileFieldRow
              label={props.dueLabel}
              value={value.dueDate ? formatDateTh(value.dueDate) : "ไม่ระบุ"}
              onClick={() => setMobileFieldSheet("dueDate")}
              testId="fld-due-row"
            />
          )}
          {!easy && (
            <MobileFieldRow
              label="ประเภทราคา"
              value={PRICE_MODE_OPTIONS.find((o) => o.value === value.priceMode)?.label ?? value.priceMode}
              onClick={() => setMobileFieldSheet("priceMode")}
              testId="fld-pricemode-row"
            />
          )}
          <MobileFieldRow
            label="แท็ก"
            value={value.tags.length > 0 ? value.tags.join(" · ") : "ไม่มีแท็ก"}
            onClick={() => setMobileFieldSheet("tags")}
            testId="fld-tags-row"
          />
          <button
            type="button"
            className="flex items-center gap-1 py-2.5 text-sm text-[color:var(--color-muted)]"
            onClick={() => setMobileFieldSheet("more")}
            data-testid="header-more"
          >
            <span aria-hidden>▾</span>
            เพิ่มเติม: อ้างอิง · สกุลเงิน · ใบกำกับ · พนักงานขาย{props.branches?.length ? " · สาขา" : ""}
          </button>
        </div>

        {/* ── เดสก์ท็อป: ฟอร์มเดิมทุกจุด ไม่แตะ ── */}
        <div className="hidden md:block">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="เลขที่เอกสาร">
            <span className="flex items-center gap-2">
              <input
                className="input"
                value={value.docNo}
                readOnly
                placeholder="ออกอัตโนมัติเมื่ออนุมัติ"
                data-testid="fld-docno"
              />
              {/* ACCOUNT-FIX B4 — ไปหัวข้อ "รูปแบบเลขที่เอกสาร" ตรง ๆ ในแท็บใหม่ (ร่างที่กรอกอยู่ไม่หาย) */}
              <Link
                href={`${props.basePath}/settings/documents?s=numbering`}
                target="_blank"
                rel="noreferrer"
                className="btn-sm h-11 w-11 shrink-0 px-0"
                aria-label="ตั้งค่าเลขที่เอกสาร"
                title="ตั้งค่าเลขที่เอกสาร"
              >
                <AccountIcon name="gear" className="h-4 w-4" />
              </Link>
            </span>
          </Field>

          <Field label="ผู้ติดต่อ">
            <span className="flex flex-col gap-1">
              <span
                style={
                  showErrors && missingContact
                    ? { display: "block", borderRadius: 8, boxShadow: "0 0 0 2px var(--color-danger)" }
                    : undefined
                }
              >
                {/* WO 1.6 §5.2 J: อ้างอิงเอกสารเดิมแล้ว → ผู้ติดต่อต้องตรงกับเอกสารต้นทางเสมอ (ล็อกแก้ไม่ได้) */}
                {props.adjustMode && props.refDoc ? (
                  <input className="input" readOnly value={value.contactLabel || "—"} data-testid="contact-picker" />
                ) : (
                  <ContactPicker
                    defaultId={value.contactId ?? undefined}
                    defaultLabel={value.contactLabel}
                    search={searchContacts}
                    onSelect={(r) => pickContact(r.id, r.name)}
                    onCreate={props.canManageContacts === false ? undefined : openContactModal}
                    testId="contact-picker"
                  />
                )}
              </span>
              {showErrors && missingContact && (
                <span className="text-xs font-medium" style={{ color: "var(--color-danger)" }} data-testid="contact-required-msg">
                  ต้องเลือกผู้ติดต่อก่อนบันทึก/อนุมัติ
                </span>
              )}
              {payeeMissing && (
                <span className="text-xs" style={{ color: "var(--color-warning, var(--color-muted))" }} data-testid="payee-missing-msg">
                  {PAYEE_MISSING_TH}
                </span>
              )}
              {selectedContact && (
                <span
                  className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1 text-xs"
                  style={{ background: "var(--color-surface-2)", color: "var(--color-accent)" }}
                  data-testid="contact-badge"
                >
                  <AccountIcon name="user" className="h-3.5 w-3.5" />
                  {selectedContact.member ? "สมาชิก" : "ผู้ติดต่อ"}
                  {selectedContact.sub ? ` #${selectedContact.sub}` : ""} · {props.side === "expense" ? "ค้างจ่าย" : "ค้างรับ"}{" "}
                  <MoneyText satang={selectedContact.outstandingSatang ?? 0} decimals />
                </span>
              )}
            </span>
          </Field>

          <Field label="วันที่ออก" htmlFor="fld-issue">
            <span
              className="block"
              style={showErrors && missingDate ? { borderRadius: 8, boxShadow: "0 0 0 2px var(--color-danger)" } : undefined}
            >
              <DateInput
                id="fld-issue"
                value={value.issueDate}
                onChange={(iso) => set("issueDate", iso)}
                testId="fld-issue"
              />
            </span>
          </Field>

          {/* WO 1.6 §5.2 J: CN/DN/CNR/DNR ไม่มีแนวคิด "ครบกำหนด" — ตัดช่องนี้ออก เหลือแค่วันที่ออก */}
          {!props.adjustMode && (
            <Field label={props.dueLabel} htmlFor="fld-due">
              <DateInput id="fld-due" value={value.dueDate} onChange={(iso) => set("dueDate", iso)} testId="fld-due" />
            </Field>
          )}
        </div>

        {/* เดิมมือถือย่อ/ขยายแถวนี้เองด้วย toggle ในตัว — ตอนนี้มือถือมีแถวสรุป+แผ่นของตัวเองด้านบนแล้ว (WO 9.1 รอบ 2)
            บล็อกนี้อยู่ใน `hidden md:block` ของเดสก์ท็อปอยู่แล้ว จึงแสดงเสมอที่นี่ */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="อ้างอิง" htmlFor="fld-ref">
            <input
              id="fld-ref"
              className="input"
              maxLength={35}
              placeholder="เลข PO ลูกค้า / เอกสารต้นทาง"
              value={value.reference}
              onChange={(e) => set("reference", e.target.value)}
              data-testid="fld-reference"
            />
          </Field>

          {!easy && (
            <Field label="ประเภทราคา" htmlFor="fld-pricemode">
              <select
                id="fld-pricemode"
                className="input"
                value={value.priceMode}
                onChange={(e) => set("priceMode", e.target.value as typeof value.priceMode)}
                data-testid="fld-pricemode"
              >
                {PRICE_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="สกุลเงิน">
            <input className="input" value={props.currencyLabel ?? "THB (คงที่)"} readOnly data-testid="fld-currency" />
          </Field>

          <Field label="พนักงานขาย / สาขา">
            <span className="flex items-center gap-2">
              <select
                className="input"
                value={value.salesUserId ?? ""}
                onChange={(e) => set("salesUserId", e.target.value || null)}
                aria-label="พนักงานขาย"
                data-testid="fld-sales"
              >
                <option value="">— ไม่ระบุ —</option>
                {props.salesUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              {props.branches?.length ? (
                <BranchSelect branches={props.branches} value={value.branchCode ?? props.branches[0]!.code} onChange={(c) => set("branchCode", c)} testId="fld-branch" />
              ) : (
                <span className="shrink-0 text-sm text-[color:var(--color-muted)]" data-testid="fld-branch">
                  · {props.branchName}
                </span>
              )}
            </span>
          </Field>

          {/* ACC T2.8 ค้าง (T2c A4) ▸ ใบเสร็จอัตโนมัติไม่ใช่เรื่องของใบกำกับ — ร้านไม่จด VAT ก็ต้องเห็น (ม.105 ใช้กับทุกร้าน) ◂ */}
          {props.docType === "INVOICE" && (
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-xs text-[color:var(--color-muted)]">ใบเสร็จรับเงิน</span>
              <span className="flex flex-wrap items-center gap-2" data-testid="tg-auto-receipt-row">
                <Toggle
                  checked={value.autoReceipt ?? props.receiptAutoDefault ?? true}
                  onChange={(v) => set("autoReceipt", v)}
                  label="ออกใบเสร็จทุกครั้งที่รับเงิน"
                  testId="tg-auto-receipt"
                />
                {value.autoReceipt !== null && value.autoReceipt !== undefined && (
                  <button type="button" className="text-xs text-[color:var(--color-accent)]" onClick={() => set("autoReceipt", null)} data-testid="tg-auto-receipt-reset">
                    ใช้ตามค่าตั้ง
                  </button>
                )}
              </span>
            </div>
          )}

          {props.vatRegistered && (props.docType === "INVOICE" || props.docType === "RECEIPT") && (
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-xs text-[color:var(--color-muted)]">การออกใบกำกับภาษี</span>
              <div className="flex flex-wrap items-center gap-6">
                <Toggle
                  checked={autoTaxEffective}
                  onChange={(v) => set("autoTaxInvoice", v)}
                  label="ออกใบกำกับภาษีพร้อมกัน"
                  testId="tg-auto-tax"
                />
                <Toggle
                  checked={value.recognizeVatNow}
                  onChange={(v) => set("recognizeVatNow", v)}
                  label={VAT_NOW_LABEL}
                  testId="tg-vat-now"
                />
              </div>
              <span className="text-xs text-[color:var(--color-muted)]" data-testid="tg-vat-now-help">
                {VAT_NOW_HELP}
              </span>
              {autoTaxHint && (
                <span className="flex items-center gap-2 text-xs text-[color:var(--color-muted)]" data-testid="tg-auto-tax-hint">
                  {autoTaxHint}
                  {value.autoTaxInvoice !== null && (
                    <button type="button" className="text-[color:var(--color-accent)]" onClick={() => set("autoTaxInvoice", null)} data-testid="tg-auto-tax-reset">
                      ใช้ตามค่าตั้ง
                    </button>
                  )}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2 md:col-span-2">
            <span className="text-xs text-[color:var(--color-muted)]">แท็ก</span>
            <div className="flex flex-wrap items-center gap-2" data-testid="fld-tags">
              {value.tags.map((t) => (
                <span key={t} className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs">
                  {t}
                  <button
                    type="button"
                    aria-label={`ลบแท็ก ${t}`}
                    className="text-[color:var(--color-muted)]"
                    onClick={() => set("tags", value.tags.filter((x) => x !== t))}
                  >
                    ✕
                  </button>
                </span>
              ))}
              {addingTag ? (
                <input
                  autoFocus
                  className="input w-40"
                  list="acc-tag-options"
                  value={tagInput}
                  placeholder="พิมพ์แล้วกด Enter"
                  onChange={(e) => setTagInput(e.target.value)}
                  onBlur={() => setAddingTag(false)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    const t = tagInput.trim();
                    if (t && !value.tags.includes(t)) {
                      set("tags", [...value.tags, t]);
                      if (!tagOptions.includes(t)) setTagOptions([...tagOptions, t]);
                    }
                    setTagInput("");
                    setAddingTag(false);
                  }}
                  data-testid="tag-input"
                />
              ) : (
                <button
                  type="button"
                  className="text-xs text-[color:var(--color-accent)]"
                  onClick={() => setAddingTag(true)}
                  data-testid="tag-add"
                >
                  + เพิ่มแท็ก
                </button>
              )}
              <datalist id="acc-tag-options">
                {tagOptions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>
        </div>
        </div>
      </SectionCard>

      {/* ── แผ่นแก้ไขทีละช่องของ "ส่วนหัวเอกสาร" บนมือถือ (g17 รอบ 2) — ใช้ตัวเดียวกับที่เดสก์ท็อปใช้ ต่างแค่ห่อด้วยแผ่นเต็มจอ ── */}
      <Modal
        open={mobileFieldSheet === "contact"}
        onClose={() => setMobileFieldSheet(null)}
        title="ผู้ติดต่อ"
        size="md"
        sheetOnMobile
        testId="sheet-contact"
      >
        {props.adjustMode && props.refDoc ? (
          <input className="input" readOnly value={value.contactLabel || "—"} />
        ) : (
          <ContactPicker
            defaultId={value.contactId ?? undefined}
            defaultLabel={value.contactLabel}
            search={searchContacts}
            onSelect={(r) => {
              pickContact(r.id, r.name);
              setMobileFieldSheet(null);
            }}
            onCreate={props.canManageContacts === false ? undefined : openContactModal}
            testId="contact-picker-m"
          />
        )}
        {payeeMissing && (
          <p className="mt-2 text-xs text-[color:var(--color-muted)]" data-testid="payee-missing-msg-m">
            {PAYEE_MISSING_TH}
          </p>
        )}
        {selectedContact && (
          <span
            className="mt-2 flex flex-wrap items-center gap-2 rounded-lg px-2 py-1 text-xs"
            style={{ background: "var(--color-surface-2)", color: "var(--color-accent)" }}
          >
            {selectedContact.member ? "สมาชิก" : "ผู้ติดต่อ"}
            {selectedContact.sub ? ` #${selectedContact.sub}` : ""} · ค้างรับ{" "}
            <MoneyText satang={selectedContact.outstandingSatang ?? 0} decimals />
          </span>
        )}
      </Modal>

      <Modal
        open={mobileFieldSheet === "issueDate"}
        onClose={() => setMobileFieldSheet(null)}
        title="วันที่ออก"
        size="sm"
        sheetOnMobile
        testId="sheet-issue-date"
      >
        <DateInput value={value.issueDate} onChange={(iso) => set("issueDate", iso)} testId="fld-issue-m" />
      </Modal>

      {!props.adjustMode && (
        <Modal
          open={mobileFieldSheet === "dueDate"}
          onClose={() => setMobileFieldSheet(null)}
          title={props.dueLabel}
          size="sm"
          sheetOnMobile
          testId="sheet-due-date"
        >
          <DateInput value={value.dueDate} onChange={(iso) => set("dueDate", iso)} testId="fld-due-m" />
        </Modal>
      )}

      {!easy && (
        <Modal
          open={mobileFieldSheet === "priceMode"}
          onClose={() => setMobileFieldSheet(null)}
          title="ประเภทราคา"
          size="sm"
          sheetOnMobile
          testId="sheet-pricemode"
        >
          <div className="flex flex-col gap-2">
            {PRICE_MODE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className="flex items-center justify-between rounded-lg border px-3 py-3 text-left text-sm"
                style={
                  value.priceMode === o.value
                    ? { borderColor: "var(--color-ink)", background: "var(--color-surface-2)" }
                    : undefined
                }
                onClick={() => {
                  set("priceMode", o.value);
                  setMobileFieldSheet(null);
                }}
                data-testid={`pricemode-opt-${o.value}`}
              >
                {o.label}
                {value.priceMode === o.value && <span aria-hidden>✓</span>}
              </button>
            ))}
          </div>
        </Modal>
      )}

      <Modal
        open={mobileFieldSheet === "tags"}
        onClose={() => setMobileFieldSheet(null)}
        title="แท็ก"
        size="sm"
        sheetOnMobile
        testId="sheet-tags"
      >
        <div className="flex flex-wrap items-center gap-2">
          {value.tags.map((t) => (
            <span key={t} className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs">
              {t}
              <button
                type="button"
                aria-label={`ลบแท็ก ${t}`}
                className="text-[color:var(--color-muted)]"
                onClick={() => set("tags", value.tags.filter((x) => x !== t))}
              >
                ✕
              </button>
            </span>
          ))}
          {addingTag ? (
            <input
              autoFocus
              className="input w-40"
              list="acc-tag-options"
              value={tagInput}
              placeholder="พิมพ์แล้วกด Enter"
              onChange={(e) => setTagInput(e.target.value)}
              onBlur={() => setAddingTag(false)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const t = tagInput.trim();
                if (t && !value.tags.includes(t)) {
                  set("tags", [...value.tags, t]);
                  if (!tagOptions.includes(t)) setTagOptions([...tagOptions, t]);
                }
                setTagInput("");
                setAddingTag(false);
              }}
              data-testid="tag-input-m"
            />
          ) : (
            <button
              type="button"
              className="text-xs text-[color:var(--color-accent)]"
              onClick={() => setAddingTag(true)}
              data-testid="tag-add-m"
            >
              + เพิ่มแท็ก
            </button>
          )}
        </div>
      </Modal>

      <Modal
        open={mobileFieldSheet === "more"}
        onClose={() => setMobileFieldSheet(null)}
        title="เพิ่มเติม"
        size="md"
        sheetOnMobile
        testId="sheet-more"
      >
        <div className="flex flex-col gap-4">
          <Field label="อ้างอิง" htmlFor="fld-ref-m">
            <input
              id="fld-ref-m"
              className="input"
              maxLength={35}
              placeholder="เลข PO ลูกค้า / เอกสารต้นทาง"
              value={value.reference}
              onChange={(e) => set("reference", e.target.value)}
              data-testid="fld-reference-m"
            />
          </Field>
          <Field label="สกุลเงิน">
            <input className="input" value={props.currencyLabel ?? "THB (คงที่)"} readOnly />
          </Field>
          <Field label="พนักงานขาย / สาขา">
            <span className="flex items-center gap-2">
              <select
                className="input"
                value={value.salesUserId ?? ""}
                onChange={(e) => set("salesUserId", e.target.value || null)}
                aria-label="พนักงานขาย"
              >
                <option value="">— ไม่ระบุ —</option>
                {props.salesUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              {props.branches?.length ? (
                <BranchSelect branches={props.branches} value={value.branchCode ?? props.branches[0]!.code} onChange={(c) => set("branchCode", c)} testId="fld-branch-m" />
              ) : (
                <span className="shrink-0 text-sm text-[color:var(--color-muted)]">· {props.branchName}</span>
              )}
            </span>
          </Field>
          {props.vatRegistered && (props.docType === "INVOICE" || props.docType === "RECEIPT") && (
            <div className="flex flex-col gap-2">
              <span className="text-xs text-[color:var(--color-muted)]">การออกใบกำกับภาษี</span>
              <div className="flex flex-col gap-3">
                <Toggle
                  checked={autoTaxEffective}
                  onChange={(v) => set("autoTaxInvoice", v)}
                  label="ออกใบกำกับภาษีพร้อมกัน"
                />
                {autoTaxHint && <span className="text-xs text-[color:var(--color-muted)]">{autoTaxHint}</span>}
                <Toggle
                  checked={value.recognizeVatNow}
                  onChange={(v) => set("recognizeVatNow", v)}
                  label={VAT_NOW_LABEL}
                />
                <span className="text-xs text-[color:var(--color-muted)]">{VAT_NOW_HELP}</span>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* C — รายการ */}
      <SectionCard title={`รายการ ${value.lines.length}`} complete={linesComplete} testId="sec-lines">
        <DocLineTable
          lines={value.lines}
          breakdown={totals.lines}
          accounts={props.accounts}
          products={products}
          searchProducts={searchProducts}
          easy={easy}
          requireLineAccount={props.requireLineAccount}
          defaultVatRateBp={props.vatRateBp}
          legal={props.legal}
          invalidKeys={showErrors ? invalidLineKeys : new Set<string>()}
          onChange={patchLine}
          onRemove={removeLine}
          onReorder={reorderLine}
          onDuplicate={duplicateLine}
          autoEditKey={autoEditLineKey}
          onAutoEditConsumed={() => setAutoEditLineKey(null)}
          kindDefault={lineKindDefault}
          inputVatDoc={inputVatEnabled ? inputVatDocEffective : undefined}
          whtRecipient={props.side === "expense" ? (selectedContact ? (selectedContact.legalType ?? "COMPANY") : null) : undefined}
        />
        {/* มือถือ (g17): ปุ่มเต็มความกว้างเส้นประ — เดสก์ท็อปใช้ปุ่มกะทัดรัดเดิม */}
        <button
          type="button"
          className="btn-sm w-full border-dashed py-3 md:hidden"
          onClick={addLineMobile}
          data-testid="line-add-mobile"
        >
          + เพิ่มรายการ
        </button>
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <button type="button" className="btn-sm" onClick={addLine} data-testid="line-add">
            + เพิ่มรายการ
          </button>
          <details className="relative">
            <summary className="btn-sm inline-flex cursor-pointer list-none items-center gap-1" data-testid="fav-menu">
              รายการโปรด ▾
            </summary>
            <div className="absolute z-20 mt-1 flex min-w-[280px] flex-col rounded-lg border bg-[color:var(--color-surface)] py-1 shadow-[0_8px_24px_rgba(10,10,10,.08)]">
              {favorites.length === 0 && (
                <span className="px-3 py-2 text-xs text-[color:var(--color-muted)]">
                  ยังไม่มีชุดรายการที่บันทึกไว้ — กรอกรายการแล้วตั้งชื่อด้านล่าง
                </span>
              )}
              {favorites.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-[color:var(--color-surface-2)]"
                  data-testid={`fav-apply-${f.name}`}
                  onClick={() =>
                    setValue((p) => ({
                      ...p,
                      lines: [
                        ...p.lines.filter((l) => l.name.trim()),
                        ...f.lines.map((l) => ({ ...newLineDraft(props.vatRateBp), ...l })),
                      ],
                    }))
                  }
                >
                  {f.name}
                </button>
              ))}
              <span className="mt-1 flex items-center gap-1 border-t px-3 pb-1 pt-2">
                <input
                  className="input"
                  maxLength={60}
                  placeholder="ตั้งชื่อชุดรายการ"
                  value={favName}
                  onChange={(e) => setFavName(e.target.value)}
                  aria-label="ชื่อชุดรายการโปรด"
                  data-testid="fav-name"
                />
                <button type="button" className="btn-sm shrink-0" onClick={saveFavorite} data-testid="fav-save">
                  บันทึก
                </button>
              </span>
            </div>
          </details>
        </div>
      </SectionCard>

      {/* ACC T1.4 — ภาษีซื้อ (สถานะทั้งใบ + คำเตือน) */}
      {inputVatEnabled && (
        <SectionCard title="ภาษีซื้อ" complete testId="sec-input-vat">
          <InputVatSection
            docType={props.docType}
            status={value.inputVatStatus ?? null}
            onChange={(v) => set("inputVatStatus", v)}
            vendor={selectedContact ? { name: selectedContact.name, taxId: selectedContact.taxId ?? null } : value.contactId ? { name: value.contactLabel, taxId: null } : null}
            contactId={value.contactId}
            lines={value.lines}
            breakdown={totals.lines}
            vatAmount={totals.vatAmount}
            accounts={props.accounts}
            settings={inputVatSettings}
          />
        </SectionCard>
      )}

      {/* D — เงินมัดจำ (§5.2 D) */}
      {props.depositEnabled && (
        <SectionCard
          title={depositApplied.length > 0 ? `เงินมัดจำ ${depositApplied.length}` : "เงินมัดจำ"}
          actions={depositDeducted > 0 ? <span className="text-sm font-medium tabular-nums">−<MoneyText satang={depositDeducted} decimals /></span> : undefined}
          complete={depositDeducted > 0}
          testId="sec-deposit"
          // 🔴 WO 9.1 รอบ 2 เคยยุบการ์ดนี้ไว้ก่อนบนมือถือเหมือนหมายเหตุ/แนบไฟล์ — แต่ปุ่ม "+ เลือกเงินมัดจำ"
          // เป็น action หลักของ §5.2 D (ไม่ใช่แค่ข้อมูลเสริม) ต้องเห็น/กดได้ทันทีโดยไม่ต้องกางการ์ดก่อน (10.1 WO 1.4)
        >
          <DepositSection
            systemId={props.systemId}
            docType={props.docType}
            docId={docId}
            contactId={value.contactId}
            docGrossSatang={totals.grandTotal + depositDeducted}
            applied={depositApplied}
            onApplied={(rows, total) => {
              setDepositApplied(rows);
              setDepositDeducted(total);
            }}
            onNeedDraft={() => save({ silent: true })}
          />
        </SectionCard>
      )}

      {/* E — สรุปยอด */}
      <SectionCard title="สรุปยอด" complete={totals.grandTotal > 0 && !capExceeded} testId="sec-totals">
        <DocTotals
          currency={props.currencyCode ?? null}
          totals={totals}
          vatRateBp={props.vatRateBp}
          vatRegistered={props.vatRegistered}
          docDiscount={value.docDiscount}
          onDocDiscountChange={(v) => set("docDiscount", v)}
        />
        {capExceeded && (
          <p
            className="mt-2 text-sm font-semibold"
            data-testid="cap-exceeded-totals"
            style={{ color: "var(--color-danger)" }}
          >
            เกินยอดคงเหลือ <MoneyText satang={props.capSatang ?? 0} decimals />
          </p>
        )}
      </SectionCard>

      {/* F — รับชำระเงิน (§5.2 F · ภาพ g2) */}
      {props.paymentEnabled && (
        <>
          {payError && <p className="text-sm text-[color:var(--color-danger)]" data-testid="pay-error">{payError}</p>}
          {payLegal.length > 0 && (
            <LegalWarnings key={payLegal.map((w) => w.code + w.messageTh).join("|")} warnings={payLegal} onAckChange={setPayAck} testId="pay-legal-warnings" />
          )}
          {props.attachedAllVoided && attachedPays.length === 0 && (
            <div className="rounded-lg border border-[color:var(--color-tag-amber)] p-3 text-sm" data-testid="pay-voided-warning">
              <p>รายการรับชำระเดิมถูกยกเลิก/เช็คเด้ง — ถ้าออกใบเสร็จตอนนี้จะบันทึกเป็นรับเงินสด</p>
              <label className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked={cashConfirmed} onChange={(e) => setCashConfirmed(e.target.checked)} data-testid="pay-voided-confirm" />
                <span>ยืนยันออกใบเสร็จเป็นรับเงินสด (ถ้าไม่ได้กรอกการรับเงินใหม่ด้านล่าง)</span>
              </label>
            </div>
          )}
          {attachedPays.length > 0 ? (
            <SectionCard title="รับชำระเงิน" complete testId="sec-attached-payments">
              <p className="text-sm text-[color:var(--color-muted)]">รายการรับชำระผูกกับใบเสร็จนี้แล้ว — กดอนุมัติเพื่อออกใบเสร็จได้เลย ไม่ต้องกรอกซ้ำ</p>
              <table className="mt-2 w-full text-sm" data-testid="attached-payments">
                <tbody>
                  {attachedPays.map((p, i) => (
                    <tr key={p.id} className="border-b last:border-0 align-top" data-testid={`attached-pay-row-${i + 1}`}>
                      <td className="py-1 pr-2 whitespace-nowrap">{formatDateTh(p.paidAt)}</td>
                      <td className="py-1 pr-2 break-words">
                        {p.chequeNo ? `เช็ค ${p.chequeNo}` : (p.financeName ?? payChannelLabel(p.channel))}
                        {p.whtAmountSatang > 0 && (
                          <div className="mt-1 text-xs text-[color:var(--color-muted)]">
                            หัก ณ ที่จ่าย <MoneyText satang={p.whtAmountSatang} decimals /> ({((p.whtRateBp ?? 0) / 100).toFixed(2)}%)
                            <select
                              className="input mt-1 block w-full max-w-[16rem] text-xs"
                              value={attachedWhtType[p.id] ?? "M40_8"}
                              onChange={(e) => setAttachedWhtType((m) => ({ ...m, [p.id]: e.target.value }))}
                              data-testid={`attached-pay-wht-type-${i + 1}`}
                              aria-label="ประเภทเงินได้ของหนังสือรับรองหัก ณ ที่จ่าย"
                            >
                              {WHT_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                          </div>
                        )}
                      </td>
                      <td className="py-1 text-right tabular-nums whitespace-nowrap"><MoneyText satang={p.amountSatang + p.whtAmountSatang} decimals /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SectionCard>
          ) : (
          <PaymentSection
            value={payBoxes}
            onChange={setPayBoxes}
            advanced={payAdvanced}
            onAdvancedChange={setPayAdvanced}
            channels={props.paymentChannels}
            direction={props.side === "expense" ? "IN" : "OUT"}
            docTotalSatang={totals.grandTotal}
            alreadyPaidSatang={0}
            whtBaseSatang={editorWhtBase}
            docTotalLabel={`ยอด${props.docLabel}`}
            whtSuggest={props.legal.whtSuggest}
          />
          )}
        </>
      )}

      {/* G — หมายเหตุ — เดสก์ท็อป: 2 การ์ดข้างกัน (เดิม) · มือถือ (g17 รอบ 2): การ์ดเดียว "หมายเหตุ" รวม 2 ช่องไว้ข้างใน */}
      <div className="hidden gap-4 md:grid md:grid-cols-2">
        <SectionCard title="หมายเหตุสำหรับลูกค้า" complete={!!value.note.trim()} testId="sec-note">
          <textarea
            className="input"
            rows={3}
            maxLength={2000}
            value={value.note}
            onChange={(e) => set("note", e.target.value)}
            data-testid="fld-note"
          />
        </SectionCard>
        <SectionCard title="หมายเหตุภายใน" complete={!!value.internalNote.trim()} testId="sec-internal-note">
          <textarea
            className="input"
            rows={3}
            maxLength={2000}
            placeholder="ไม่พิมพ์บนเอกสาร"
            value={value.internalNote}
            onChange={(e) => set("internalNote", e.target.value)}
            data-testid="fld-internal-note"
          />
        </SectionCard>
      </div>
      <div className="md:hidden">
        <SectionCard
          title="หมายเหตุ"
          complete={!!value.note.trim() || !!value.internalNote.trim()}
          testId="sec-note-m"
          mobileDefaultOpen={false}
        >
          <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
            สำหรับลูกค้า (พิมพ์บนเอกสาร)
            <textarea
              className="input"
              rows={3}
              maxLength={2000}
              value={value.note}
              onChange={(e) => set("note", e.target.value)}
              data-testid="fld-note-m"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
            ภายใน (ไม่พิมพ์บนเอกสาร)
            <textarea
              className="input"
              rows={3}
              maxLength={2000}
              value={value.internalNote}
              onChange={(e) => set("internalNote", e.target.value)}
              data-testid="fld-internal-note-m"
            />
          </label>
        </SectionCard>
      </div>

      {/* H — แนบไฟล์ */}
      <SectionCard
        title={attachmentCount > 0 ? `แนบไฟล์ ${attachmentCount}` : "แนบไฟล์"}
        complete={attachmentCount > 0}
        testId="sec-attachments"
        mobileDefaultOpen={false}
      >
        <DocAttachments
          systemId={props.systemId}
          documentId={docId}
          storageEnabled={props.storageEnabled}
          initial={props.attachments}
          onNeedDraft={() => save({ silent: true })}
          onCountChange={setAttachmentCount}
        />
      </SectionCard>

      {/* I — แถบปุ่มท้าย (sticky) · g17: แถบยอดมือถืออยู่เหนือปุ่ม และติดล่างจอไปด้วยกัน */}
      <div className="sticky bottom-0 z-20">
        {mobileTotalsOpen && (
          <div
            className="border-t bg-[color:var(--color-surface)] px-4 py-3 md:hidden"
            data-testid="totals-m-panel"
          >
            <DocTotals
              currency={props.currencyCode ?? null}
              totals={totals}
              vatRateBp={props.vatRateBp}
              vatRegistered={props.vatRegistered}
              docDiscount={value.docDiscount}
              onDocDiscountChange={(v) => set("docDiscount", v)}
            />
          </div>
        )}
        <MobileTotalsBar totals={totals} open={mobileTotalsOpen} onToggle={() => setMobileTotalsOpen((v) => !v)} />

        {/* ── มือถือ (g17 รอบ 2): [บันทึกร่าง][อนุมัติ กว้างกว่า สีดำ][⋯] — ไม่ใช่แถบเดสก์ท็อป [ยกเลิก][บันทึกร่าง ▾][อนุมัติ ▾] ── */}
        <div
          className="flex items-center gap-2 border-t bg-[color:var(--color-surface)] px-4 py-3 md:hidden"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          data-testid="editor-actions-m"
          // UR4: ระหว่างบันทึก/อนุมัติ (จนเปลี่ยนหน้าเสร็จ) ทุกปุ่มในแถบนี้กดไม่ได้ รวม ⋯
          inert={busyKind !== null}
          aria-busy={busyKind !== null}
          // UR2: แถบล่างสุดเท่านั้นที่เว้นที่ให้ปุ่มลอยของแอป (ขวา + สูงพอ) — แถบยอดด้านบนไม่ถูกบีบ
          data-fab-bar="base"
        >
          <button
            type="button"
            className="btn btn-ghost h-11 shrink-0 whitespace-nowrap text-sm"
            disabled={pending || saving || busyKind !== null}
            onClick={() => saveDraftAndGo("detail")}
            data-testid="btn-save-draft-m"
          >
            {saving || busyKind === "save" ? "กำลังบันทึก…" : "บันทึกร่าง"}
          </button>
          {!canIssue && (
            <span className="min-w-0 flex-1 text-xs leading-tight text-[color:var(--color-muted)]" data-testid="editor-no-issue-m">
              ไม่มีสิทธิ์อนุมัติ — บันทึกร่างไว้ให้ผู้มีสิทธิ์ออกเอกสาร
            </span>
          )}
          {canIssue && (
          <button
            type="button"
            className="btn btn-primary h-11 min-w-0 flex-1 text-sm disabled:opacity-40"
            disabled={pending || saving || busyKind !== null || capExceeded}
            title={capExceeded ? "ยอดเกินยอดคงเหลือของเอกสารอ้างอิง — แก้ยอดหรือเลือกเอกสารอ้างอิงใหม่ก่อนอนุมัติ" : `อนุมัติ${props.docLabel}`}
            onClick={() => approve("")}
            data-testid="btn-approve-m"
          >
            {busyKind === "approve" ? (
              <span className="whitespace-nowrap">กำลังอนุมัติ…</span>
            ) : (
              // UR2: ป้ายไม่ตัดสองบรรทัด — ชื่อชนิดเอกสารที่ไม่พอที่ (จอแคบ/ในแอปที่เว้นที่ให้ปุ่มลอย) ตกไปบรรทัดที่ถูกซ่อน เหลือ "อนุมัติ"
              <span className="flex h-5 flex-wrap justify-center overflow-hidden leading-5" data-testid="btn-approve-m-label">
                <span className="whitespace-nowrap">อนุมัติ</span>
                <span className="whitespace-nowrap">{props.docLabel}</span>
              </span>
            )}
          </button>
          )}
          <RowActions
            testId="editor-more-m"
            label="ตัวเลือกเพิ่มเติม"
            items={[
              { label: "บันทึกและสร้างใหม่", onClick: () => saveDraftAndGo("new") },
              ...approveFollowUps.map((o) => ({ label: o.label, onClick: () => approve(o.next) })),
              // ร่างของผู้ใช้เอง (ไม่ใช่ร่างที่ฟอร์มสร้างเองระหว่างพิมพ์) — "ยกเลิก" แค่ออกจากหน้า ไม่ลบร่าง (เหมือนเดสก์ท็อป)
              ...(!autoCreatedDraft ? [{ label: "ยกเลิก", href: props.listPath, sepBefore: true }] : []),
            ]}
            danger={
              autoCreatedDraft
                ? {
                    triggerLabel: "ยกเลิกร่าง",
                    title: "ยกเลิกร่างนี้?",
                    detail: "ร่างที่สร้างระหว่างพิมพ์จะถูกลบทิ้ง",
                    confirmLabel: "ยืนยันยกเลิก",
                    action: discardDraftAction,
                    fields: { systemId: props.systemId, docType: props.docType, id: docId ?? "" },
                  }
                : undefined
            }
          />
        </div>

        <div className="hidden md:block" inert={busyKind !== null} aria-busy={busyKind !== null}>
        <StickyBar
          testId="editor-actions"
          secondary={
            <>
              {autoCreatedDraft ? (
                <form action={discardDraftAction}>
                  <input type="hidden" name="systemId" value={props.systemId} />
                  <input type="hidden" name="docType" value={props.docType} />
                  <input type="hidden" name="id" value={docId ?? ""} />
                  <button type="submit" className="btn btn-ghost text-sm" data-testid="btn-cancel">
                    ยกเลิก
                  </button>
                </form>
              ) : (
                <Link href={props.listPath} className="btn btn-ghost text-sm" data-testid="btn-cancel">
                  ยกเลิก
                </Link>
              )}
              <span className="relative">
                <button
                  type="button"
                  className="btn btn-ghost h-11 text-sm md:h-9"
                  onClick={() => setDraftMenuOpen((v) => !v)}
                  disabled={pending || saving || busyKind !== null}
                  aria-expanded={draftMenuOpen}
                  data-testid="btn-save-draft"
                >
                  {saving || busyKind === "save" ? "กำลังบันทึก…" : "บันทึกร่าง"} ▾
                </button>
                {draftMenuOpen && (
                  <span className="absolute bottom-full left-0 z-30 mb-1 flex w-56 flex-col rounded-lg border bg-[color:var(--color-surface)] py-1 shadow-[0_8px_24px_rgba(10,10,10,.12)]">
                    <button
                      type="button"
                      className="px-3 py-2 text-left text-sm hover:bg-[color:var(--color-surface-2)]"
                      onClick={() => {
                        setDraftMenuOpen(false);
                        saveDraftAndGo("detail");
                      }}
                    >
                      บันทึกร่าง
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 text-left text-sm hover:bg-[color:var(--color-surface-2)]"
                      onClick={() => {
                        setDraftMenuOpen(false);
                        saveDraftAndGo("new");
                      }}
                    >
                      บันทึกและสร้างใหม่
                    </button>
                  </span>
                )}
              </span>
            </>
          }
          primary={
            !canIssue ? (
              <span className="text-sm text-[color:var(--color-muted)]" data-testid="editor-no-issue">
                ไม่มีสิทธิ์อนุมัติ{props.docLabel} — บันทึกร่างไว้ให้ผู้มีสิทธิ์ออกเอกสาร
              </span>
            ) : (
            <span className="relative flex justify-end">
              <button
                type="button"
                className="btn btn-primary h-11 text-sm disabled:opacity-40 md:h-9"
                disabled={pending || saving || busyKind !== null || capExceeded}
                title={capExceeded ? "ยอดเกินยอดคงเหลือของเอกสารอ้างอิง — แก้ยอดหรือเลือกเอกสารอ้างอิงใหม่ก่อนอนุมัติ" : undefined}
                aria-expanded={approveOpen}
                onClick={() => setApproveOpen((v) => !v)}
                data-testid="btn-approve-menu"
              >
                {busyKind === "approve" ? "กำลังอนุมัติ…" : `อนุมัติ${props.docLabel}`} ▾
              </button>
              {approveOpen && (
                <span
                  className="absolute bottom-full right-0 z-30 mb-1 flex w-60 flex-col rounded-lg border bg-[color:var(--color-surface)] py-1 shadow-[0_8px_24px_rgba(10,10,10,.12)]"
                  data-testid="approve-menu"
                >
                  <span className="px-3 py-2 text-xs text-[color:var(--color-muted)]">เลือกการอนุมัติ</span>
                  {[{ next: "" as ApproveNext, icon: "check", label: "อนุมัติ" }, ...approveFollowUps].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      className="flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[color:var(--color-surface-2)]"
                      onClick={() => {
                        setApproveOpen(false);
                        approve(o.next);
                      }}
                      data-testid={`approve-${o.next || "plain"}`}
                    >
                      <AccountIcon name={o.icon} className="h-4 w-4 shrink-0 text-[color:var(--color-muted)]" />
                      {o.label}
                    </button>
                  ))}
                </span>
              )}
            </span>
            )
          }
        />
        </div>
      </div>

    </div>
  );
}

/** ช่องสรุปเล็กบนการ์ดหัวของ g2 (ป้ายจาง + ค่าตัวหนา) */
function HeadStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-[color:var(--color-muted)]">{label}</span>
      <span className="text-base font-semibold">{value}</span>
    </div>
  );
}

/** ISO + n วัน (ตามปฏิทิน ไม่พึ่ง TZ ของเครื่อง — ทำงานบนสตริงล้วน) */
function isoPlusDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default DocEditorV2;
