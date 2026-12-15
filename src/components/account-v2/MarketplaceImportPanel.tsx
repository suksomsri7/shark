"use client";
import { FileInputTh } from "./FileInputTh";

// MarketplaceImportPanel.tsx — ACC T6.9 (เลน 2 · T6b) ▸ นำเข้าไฟล์รายงานยอดโอนของแพลตฟอร์ม: เลือกแพลตฟอร์ม → ไฟล์ → จับคอลัมน์ (บันทึกต่อแพลตฟอร์ม) → ตรวจ → นำเข้าเป็นร่าง
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { importMarketplaceAction, previewMarketplaceAction, saveMarketplaceMappingAction } from "@/lib/modules/account/t6b-actions";
import { MKT_FIELDS, MKT_FIELD_LABEL, PLATFORMS, PLATFORM_LABEL, type MktMapping } from "@/lib/modules/account/marketplace-shared";
import type { MktPreview } from "@/lib/modules/account/marketplace";

type Saved = Record<string, { columns: MktMapping; bankFinanceId: string | null; feeTaxInvoice: string } | null>;
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const less = (s: number) => (s ? `−${baht(s)}` : baht(0));

export function MarketplaceImportPanel({ systemId, saved, banks }: { systemId: string; saved: Saved; banks: { id: string; name: string }[] }) {
  const router = useRouter();
  const [platform, setPlatform] = useState<string>("SHOPEE");
  const [fileName, setFileName] = useState("");
  const [text, setText] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<MktMapping>(saved.SHOPEE?.columns ?? {});
  const [bank, setBank] = useState<string>(saved.SHOPEE?.bankFinanceId ?? "");
  const [fee, setFee] = useState<string>(saved.SHOPEE?.feeTaxInvoice ?? "PENDING");
  const [preview, setPreview] = useState<MktPreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pick = (p: string) => {
    setPlatform(p);
    setMapping(saved[p]?.columns ?? {});
    setBank(saved[p]?.bankFinanceId ?? "");
    setFee(saved[p]?.feeTaxInvoice ?? "PENDING");
    setPreview(null);
  };
  const onFile = async (f: File | null) => {
    setPreview(null);
    setErr(null);
    setMsg(null);
    if (!f) return;
    const t = await f.text();
    setFileName(f.name);
    setText(t);
    const first = t.replace(/^﻿/, "").split(/\r?\n/)[0] ?? "";
    setHeaders(first.split(/[,;\t]/).map((h) => h.replace(/^"|"$/g, "").trim()).filter(Boolean));
  };
  const check = () =>
    start(async () => {
      setErr(null);
      const s = await saveMarketplaceMappingAction({ systemId, platform, columns: mapping, bankFinanceId: bank || null, feeTaxInvoice: fee });
      if (!s.ok) return setErr(s.reason);
      const r = await previewMarketplaceAction({ systemId, platform, text });
      if (!r.ok) return setErr(r.reason);
      setPreview(r.preview);
    });
  const doImport = () =>
    start(async () => {
      const r = await importMarketplaceAction({ systemId, platform, fileName, text });
      if (!r.ok) return setErr(r.reason);
      setMsg(r.message);
      setPreview(null);
      router.refresh();
    });

  return (
    <section className="card flex flex-col gap-3 p-4" data-testid="mkt-import">
      <h2 className="text-base font-semibold">นำเข้าไฟล์รายงานยอดโอน</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="แพลตฟอร์ม">
        {PLATFORMS.map((p) => (
          <button key={p} type="button" className={`btn text-sm ${platform === p ? "btn-primary" : "btn-ghost"}`} onClick={() => pick(p)} aria-pressed={platform === p} data-testid={`mkt-platform-${p}`}>
            {PLATFORM_LABEL[p]}
          </button>
        ))}
      </div>
      <p className="text-xs text-[color:var(--color-muted)]" data-testid="mkt-preset-note">ยังไม่มีรูปแบบไฟล์สำเร็จรูปของแพลตฟอร์มใด (ยังไม่มีไฟล์ตัวอย่างจริงให้เทียบ) — จับคอลัมน์เองครั้งแรก ระบบจำไว้ต่อแพลตฟอร์ม · เชื่อมต่อ API ของแพลตฟอร์ม: ยังไม่เปิด</p>
      <FileInputTh accept=".csv,.txt,text/csv" label="เลือกไฟล์ CSV" onChange={(e) => void onFile(e.target.files?.[0] ?? null)} testId="mkt-file" />
      {headers.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3" data-testid="mkt-mapper">
          {MKT_FIELDS.map((k) => (
            <label key={k} className="flex flex-col gap-1 text-xs">
              {MKT_FIELD_LABEL[k]}{k === "orderId" || k === "sale" ? " *" : ""}
              <select className="input" value={mapping[k] ?? ""} onChange={(e) => setMapping({ ...mapping, [k]: e.target.value })} data-testid={`mkt-map-${k}`}>
                <option value="">— ไม่ใช้ —</option>
                {headers.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs">
            บัญชีที่รับเงินโอน
            <select className="input" value={bank} onChange={(e) => setBank(e.target.value)} data-testid="mkt-bank">
              <option value="">— ยังไม่ลงเงินโอน (ค้างในบัญชีพัก) —</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            ใบกำกับภาษีค่าธรรมเนียมของแพลตฟอร์ม
            <select className="input" value={fee} onChange={(e) => setFee(e.target.value)} data-testid="mkt-fee-invoice">
              <option value="PENDING">ยังไม่ได้รับ (ไม่ลงภาษีซื้อ)</option>
              <option value="RECEIVED">ได้รับแล้ว (ลงภาษีซื้อ)</option>
              <option value="NONE">ไม่มีใบกำกับ</option>
            </select>
          </label>
        </div>
      )}
      {err && <p className="text-sm text-[color:var(--color-danger)]" role="alert" data-testid="mkt-error">{err}</p>}
      {msg && <p className="text-sm" role="status" data-testid="mkt-msg">{msg}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost text-sm" disabled={pending || !text} onClick={check} data-testid="mkt-check">ตรวจไฟล์</button>
        {preview && (
          <button type="button" className="btn btn-primary text-sm" disabled={pending || preview.newRows === 0 || preview.alreadyImported} onClick={doImport} data-testid="mkt-import-submit">
            นำเข้าเป็นร่าง {preview.newRows} คำสั่งซื้อ
          </button>
        )}
      </div>
      {preview && (
        <div className="flex flex-col gap-2 text-sm" data-testid="mkt-preview">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span>ใหม่ <b>{preview.newRows}</b></span>
            <span>ซ้ำ (ข้าม) <b>{preview.duplicateRows}</b></span>
            <span>อ่านไม่ออก <b>{preview.errors.length}</b></span>
            {preview.alreadyImported && <b className="text-[color:var(--color-danger)]">ไฟล์นี้นำเข้าแล้ว</b>}
          </div>
          <table className="text-xs" data-testid="mkt-totals">
            <tbody>
              <tr><td className="pr-3">ยอดขายเต็ม</td><td className="text-right tabular-nums">{baht(preview.totals.sale)}</td></tr>
              <tr><td className="pr-3">ส่วนลดของร้าน</td><td className="text-right tabular-nums">{less(preview.totals.voucherSeller)}</td></tr>
              <tr><td className="pr-3">ฐานรายได้ (รวม VAT)</td><td className="text-right tabular-nums">{baht(preview.totals.saleNet)}</td></tr>
              <tr><td className="pr-3">ภาษีขาย</td><td className="text-right tabular-nums">{baht(preview.totals.outputVat)}</td></tr>
              <tr><td className="pr-3">ค่าธรรมเนียม + คอมมิชชัน</td><td className="text-right tabular-nums">{less(preview.totals.fees)}</td></tr>
              <tr><td className="pr-3">ค่าขนส่งที่หัก</td><td className="text-right tabular-nums">{less(preview.totals.shipping)}</td></tr>
              <tr><td className="pr-3">ยอดโอน</td><td className="text-right tabular-nums">{baht(preview.totals.payout)}</td></tr>
              <tr><td className="pr-3">ผลต่าง (ค้างในบัญชีพัก)</td><td className="text-right tabular-nums">{baht(preview.totals.difference)}</td></tr>
              <tr><td className="pr-3">ภาษีซื้อที่ลงได้</td><td className="text-right tabular-nums">{baht(preview.totals.feeInputVat + preview.totals.shippingInputVat)}</td></tr>
            </tbody>
          </table>
          <ul className="flex flex-col gap-1 text-xs" data-testid="mkt-warnings">
            {preview.warnings.map((w) => (
              <li key={w.code} className="rounded border px-2 py-1">{w.messageTh}{w.lawTh ? ` (${w.lawTh})` : ""}</li>
            ))}
          </ul>
          {preview.errors.length > 0 && (
            <ul className="text-xs text-[color:var(--color-danger)]">{preview.errors.slice(0, 10).map((e) => <li key={e.row}>แถว {e.row}: {e.reason}</li>)}</ul>
          )}
        </div>
      )}
    </section>
  );
}
