"use client";
// components/ticket-buy/TbSlipForm.tsx — ฟอร์มแนบสลิปค่าตั๋ว (ภาพ 02b S1 S2 S4 S13) · RUN TRIPS K1.3 b2b
// ไม่มี JavaScript ⇒ ฟอร์มธรรมดา POST multipart ไป server action เดียวกัน (ปุ่มเปิดจาก SSR · ช่องไฟล์จริงแสดงผ่าน <noscript>)
// มี JavaScript ⇒ ย่อเฉพาะไฟล์ > 3 MB (J-7: ไฟล์เล็กส่งไบต์เดิม — ตัวกันรูปซ้ำเทียบแฮชของไบต์) · 🔴 เครือข่ายหลุดระหว่างส่ง ⇒ ห้ามนำทาง/รีเฟรช (หน้า + QR หายทั้งหน้าเมื่อออฟไลน์) บอกในฟอร์ม คงไฟล์ไว้ แล้วให้ TbPoll เปลี่ยนหน้าเองถ้าร้านได้สลิปแล้ว
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { TbAlert, TB_CTA } from "./TbShell";
import { tbT, type TbLocale } from "./tb-i18n";

/** เกินนี้จึงย่อ และย่อให้ไม่เกินนี้ */
const SHRINK_OVER_BYTES = 3 * 1024 * 1024;
const MAX_SIDE = 2400;
const NOOP = () => () => undefined;

/** ชนิดไฟล์จากไบต์หัว (เบราว์เซอร์เดาจากนามสกุล — แอปแชทมักบันทึก JPEG เป็น .png แล้วเซิร์ฟเวอร์ไม่รับ) · ห่อใหม่เฉพาะชื่อชนิด ไบต์เดิม · ไม่รู้จัก/อ่านไม่ได้ ⇒ ไฟล์เดิม */
async function retype(file: File): Promise<File> {
  try {
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const txt = String.fromCharCode(...b);
    const type = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : txt.startsWith("\x89PNG\r\n\x1a\n") ? "image/png" : txt.startsWith("RIFF") && txt.endsWith("WEBP") ? "image/webp" : "";
    return type && type !== file.type ? new File([file], file.name, { type }) : file;
  } catch {
    return file;
  }
}

/** ย่อเป็น JPEG ≤ 3 MB · ไฟล์เล็ก/ชนิดอื่น/ถอดรูปไม่ได้ ⇒ คืนไฟล์เดิม (เซิร์ฟเวอร์ตัดสิน) */
async function shrink(file: File, accept: string): Promise<File> {
  if (file.size <= SHRINK_OVER_BYTES || !accept.split(",").includes(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      const g = canvas.getContext("2d");
      if (!g) return file;
      let scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      for (let i = 0; i < 6; i++, scale *= 0.75) {
        canvas.width = Math.max(1, Math.round(bmp.width * scale));
        canvas.height = Math.max(1, Math.round(bmp.height * scale));
        g.fillStyle = "white"; // JPEG ไม่มีพื้นโปร่งใส
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
        if (blob && blob.size <= SHRINK_OVER_BYTES) return new File([blob], "slip.jpg", { type: "image/jpeg" });
      }
    } finally {
      bmp.close();
    }
  } catch {
    /* ถอดรูปไม่ได้ ⇒ ไฟล์เดิม */
  }
  return file;
}

export function TbSlipForm({ locale, action, accept, maxBytes, seen, left, showUse = true }: { locale: TbLocale; action: (fd: FormData) => void | Promise<void>; accept: string; maxBytes: number; seen: string; left: number | null; showUse?: boolean }) {
  const t = tbT(locale);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<{ from: File; out: Promise<File> } | null>(null);
  const sending = useRef(false); // กดซ้ำก่อนจอวาดใหม่ (pending ยังไม่ขึ้น) ⇒ ส่งครั้งเดียว
  const js = useSyncExternalStore(NOOP, () => true, () => false);
  const [name, setName] = useState<string | null>(null);
  const [bad, setBad] = useState<"INVALID" | "UNCONFIRMED" | null>(null);
  const [pending, start] = useTransition();

  /** ไฟล์ที่เลือกอยู่ (อ่านจากช่องจริง — รวมไฟล์ที่เลือกก่อนหน้าโหลดเสร็จ) */
  const pick = () => {
    const f = input.current?.files?.[0] ?? null;
    if (f && job.current?.from !== f) job.current = { from: f, out: retype(f).then((x) => shrink(x, accept)) };
    if (!f) job.current = null;
    setName(f ? f.name : null);
    setBad(null);
  };
  useEffect(() => {
    const f = input.current?.files?.[0];
    if (f) setName(f.name); // เลือกไฟล์ไว้ก่อนสคริปต์โหลดเสร็จ
  }, []);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending.current) return;
    pick();
    const picked = job.current;
    if (!picked) return;
    sending.current = true;
    start(async () => {
      const file = await picked.out;
      if (file.size > maxBytes) {
        if (input.current) input.current.value = "";
        job.current = null;
        setName(null);
        setBad("INVALID");
        sending.current = false;
        return;
      }
      const fd = new FormData();
      fd.append("lang", locale);
      fd.append("seen", seen);
      fd.append("slip", file);
      try {
        await action(fd);
      } catch (err) {
        unstable_rethrow(err); // redirect ของ action = ทางปกติ
        setBad("UNCONFIRMED"); // คำตอบหาย ⇒ ร้านอาจได้สลิปแล้วหรือยัง — ไม่ฟันธง
      } finally {
        sending.current = false;
      }
    });
  };

  return (
    <form data-testid="tb-slip-form" action={action} onSubmit={submit} className="flex flex-col gap-2.5" aria-busy={pending ? "true" : undefined}>
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="seen" value={seen} />
      {bad ? (
        <TbAlert testId="tb-slip-note" code={bad}>
          {t(`slip.err.${bad}`)}
        </TbAlert>
      ) : null}
      <label className={`relative flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-[color:color-mix(in_srgb,var(--color-muted)_65%,white)] p-4 text-[color:var(--color-ink-soft)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${pending ? "pointer-events-none" : "cursor-pointer"}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="M4 18l5-5 4 4 3-3 4 4" />
        </svg>
        <span className="min-w-0 flex-1">
          <span data-testid="tb-slip-name" className="block break-all text-base">
            {name ?? t("slip.file")}
          </span>
          <span className="block text-sm text-[color:var(--color-muted)]">{name ? t("slip.change") : t("slip.fileHint")}</span>
          <input ref={input} data-testid="tb-slip-file" type="file" name="slip" accept={accept} required aria-label={t("slip.file")} onChange={pick} className="sr-only" />
        </span>
      </label>
      <noscript>
        <style>{'input[data-testid="tb-slip-file"]{position:static!important;width:100%!important;height:auto!important;margin:8px 0 0!important;clip:auto!important;clip-path:none!important}'}</style>
      </noscript>
      <button data-testid="tb-slip-submit" type="submit" disabled={js && (!name || pending)} className={`${TB_CTA} gap-2 ${pending ? "disabled:opacity-100" : ""}`}>
        {pending ? <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0 animate-spin rounded-full border-[2.5px] border-white/40 border-t-white motion-reduce:animate-none" /> : null}
        {pending ? t("slip.sending") : t("slip.send")}
      </button>
      {left !== null ? <p className="text-sm text-[color:var(--color-muted)]">{left === 1 ? t("slip.leftOne") : t("slip.left", { n: left })}</p> : null}
      {showUse ? <p className="text-sm text-[color:var(--color-muted)]">{t("slip.use")}</p> : null}
    </form>
  );
}
