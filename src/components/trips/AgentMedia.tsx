"use client";
// TRIPS A2.4a ▸ จอ "สื่อการขายสำหรับเอเจนซี่" ของร้าน (ใบ A2.4 §2 · ไม่มีภาพออกแบบ · ต้นแบบ = AgentLinks: แถบย่อย + การ์ด + ฟอร์ม)
//   🔴 แสดงผลจาก VM เท่านั้น · ปุ่มเพิ่ม/แก้/ซ่อน/เลื่อน/ลบมีเมื่อ VM.canManage และหน้าให้ action (สิทธิ์/ขอบเขตตัดสินซ้ำที่บริการ)
//   🔴 ไม่มีที่เก็บของเบราว์เซอร์ · ไฟล์ส่งผ่าน FormData ให้ server action (ชนิดจริงตรวจที่บริการจากเนื้อไฟล์)
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgentMediaItemVM, AgentMediaVM } from "@/lib/modules/agency/media";
import type { AgentMediaActionResult } from "@/lib/modules/agency/media-actions";
import AgentsSubNav from "./AgentsSubNav";
import { AL_BTN, AL_BTN_DANGER, AL_BTN_PRIMARY, AL_CARD, AL_H2, AL_LBL, AL_SELECT, AL_SUB, AlError, AlNote } from "./AgentLinksParts";

export type AgentMediaActions = {
  add: (fd: FormData) => Promise<AgentMediaActionResult>;
  update: (input: unknown) => Promise<AgentMediaActionResult>;
  move: (input: unknown) => Promise<AgentMediaActionResult>;
  remove: (input: unknown) => Promise<AgentMediaActionResult>;
} | null;

const INPUT = "min-h-11 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm text-[color:var(--color-ink)]";
const AREA = "min-h-20 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)]";
const ERR_REASONS = ["MEDIA_TYPE", "INVALID_FILE", "MEDIA_SIZE", "MEDIA_LIMIT", "MEDIA_PRODUCT", "MEDIA_FILE", "GENERAL_MEDIA_UNRESTRICTED_ONLY", "UPLOAD_FAILED"];
const pick = (v: { th: string; en: string }, locale: string) => (locale === "en" && v.en ? v.en : v.th || v.en);
const sizeOf = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function AgentMedia({ vm, unitSlug, actions }: { vm: AgentMediaVM; unitSlug: string; actions: AgentMediaActions }) {
  const t = useTranslations("trips.agentMedia");
  const locale = useLocale();
  const router = useRouter();
  const canManage = vm.canManage && actions !== null;
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [errAt, setErrAt] = useState<string | null>(null); // ข้อผิดของฟอร์มเพิ่ม ⇒ แสดงชิดปุ่มอัปโหลด (มือถือไม่ต้องเลื่อนหา)
  const [ok, setOk] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const errText = (r: AgentMediaActionResult) => (r.ok ? null : r.reason && ERR_REASONS.includes(r.reason) ? t(`err.${r.reason}`) : t(`err.${["FORBIDDEN", "NOT_FOUND", "VALIDATION", "RATE_LIMITED"].includes(r.code) ? r.code : "BUSY"}`));
  const run = async (key: string, fn: () => Promise<AgentMediaActionResult>, done: string) => {
    if (busy) return;
    setBusy(key);
    setErr(null);
    setErrAt(null);
    setOk(null);
    try {
      const r = await fn();
      if (!r.ok) {
        setErr(errText(r));
        setErrAt(key);
      }
      else {
        setOk(done);
        router.refresh();
      }
      return r.ok;
    } catch {
      setErr(t("err.BUSY"));
      setErrAt(key);
      return false;
    } finally {
      setBusy(null);
    }
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!actions || !form.current) return;
    const fd = new FormData(form.current);
    const f = fd.get("file");
    const early = !(f instanceof File) || f.size === 0 ? t("err.MEDIA_FILE") : f.size > vm.maxBytes ? t("err.MEDIA_SIZE") : null;
    if (early) {
      setErr(early);
      setErrAt("add");
      return;
    }
    const done = await run("add", () => actions.add(fd), t("added"));
    if (done) form.current?.reset();
  };
  const full = vm.total >= vm.max;

  const card = (m: AgentMediaItemVM, k: number) => {
    const title = pick(m.title, locale);
    const caption = pick(m.caption, locale);
    return (
      <li key={m.id} data-testid="trips-agent-media-item" data-active={m.active ? "1" : "0"} className="flex min-w-0 flex-col gap-3 rounded-xl border border-[color:var(--color-line)] p-3 sm:flex-row">
        <div className="flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[color:var(--color-surface-2)] sm:w-40">
          {m.kind === "IMAGE" && m.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.url} alt={title} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <b aria-hidden="true" className="text-xl tracking-widest text-[color:var(--color-muted)]">
              {m.kind}
            </b>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <b className="min-w-0 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{title}</b>
            {!m.active ? <span className="inline-flex items-center rounded-full border border-[color:var(--color-line)] px-2 py-0.5 text-[12px] text-[color:var(--color-muted)]">{t("hidden")}</span> : null}
          </div>
          {caption ? <p className="whitespace-pre-line text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{caption}</p> : null}
          <p className={AL_SUB}>
            {m.product ? pick(m.product.title, locale) : t("general")} · {m.kind === "PDF" ? "PDF" : t("image")} · {sizeOf(m.bytes)}
          </p>
          {editing === m.id && actions ? (
            <form
              data-testid="trips-agent-media-edit"
              className="mt-1 grid min-w-0 gap-2 sm:grid-cols-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const v = (n: string) => String(fd.get(n) ?? "");
                const done = await run(`edit:${m.id}`, () => actions.update({ id: m.id, titleTh: v("titleTh"), titleEn: v("titleEn"), captionTh: v("captionTh"), captionEn: v("captionEn") }), t("saved"));
                if (done) setEditing(null);
              }}
            >
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.titleTh")}</span>
                <input name="titleTh" required maxLength={120} defaultValue={m.title.th} className={INPUT} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.titleEn")}</span>
                <input name="titleEn" maxLength={120} defaultValue={m.title.en} className={INPUT} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.captionTh")}</span>
                <textarea name="captionTh" maxLength={1000} defaultValue={m.caption.th} className={AREA} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.captionEn")}</span>
                <textarea name="captionEn" maxLength={1000} defaultValue={m.caption.en} className={AREA} />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" className={AL_BTN_PRIMARY} disabled={busy !== null}>
                  {t("save")}
                </button>
                <button type="button" className={AL_BTN} onClick={() => setEditing(null)}>
                  {t("cancel")}
                </button>
              </div>
            </form>
          ) : null}
          <div className="mt-1 flex min-w-0 flex-wrap gap-2">
            {m.url ? (
              <a className={AL_BTN} href={m.url} target="_blank" rel="noopener noreferrer">
                {t("open")}
              </a>
            ) : null}
            {canManage && m.canEdit && actions ? (
              <>
                <button type="button" className={AL_BTN} aria-label={t("up")} disabled={busy !== null || k === 0} onClick={() => run(`mv:${m.id}`, () => actions.move({ id: m.id, dir: "up" }), t("moved"))}>
                  ↑
                </button>
                <button type="button" className={AL_BTN} aria-label={t("down")} disabled={busy !== null || k === vm.items.length - 1} onClick={() => run(`mv:${m.id}`, () => actions.move({ id: m.id, dir: "down" }), t("moved"))}>
                  ↓
                </button>
                <button type="button" className={AL_BTN} disabled={busy !== null} onClick={() => setEditing(editing === m.id ? null : m.id)}>
                  {t("edit")}
                </button>
                <button type="button" data-testid="trips-agent-media-toggle" className={AL_BTN} disabled={busy !== null} onClick={() => run(`act:${m.id}`, () => actions.update({ id: m.id, active: !m.active }), m.active ? t("hiddenDone") : t("shownDone"))}>
                  {m.active ? t("hide") : t("show")}
                </button>
                {confirmDel === m.id ? (
                  <>
                    <button
                      type="button"
                      data-testid="trips-agent-media-delete-confirm"
                      className={AL_BTN_DANGER}
                      disabled={busy !== null}
                      onClick={async () => {
                        await run(`del:${m.id}`, () => actions.remove({ id: m.id }), t("removed"));
                        setConfirmDel(null);
                      }}
                    >
                      {t("deleteConfirm")}
                    </button>
                    <button type="button" className={AL_BTN} onClick={() => setConfirmDel(null)}>
                      {t("cancel")}
                    </button>
                  </>
                ) : (
                  <button type="button" data-testid="trips-agent-media-delete" className={AL_BTN_DANGER} disabled={busy !== null} onClick={() => setConfirmDel(m.id)}>
                    {t("delete")}
                  </button>
                )}
              </>
            ) : null}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div data-testid="trips-agent-media" data-can-manage={canManage ? "1" : "0"} className="flex min-w-0 flex-col gap-5">
      <AgentsSubNav unitSlug={unitSlug} active="media" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="text-xl font-bold text-[color:var(--color-ink)]">{t("title")}</h1>
        <p className={AL_SUB}>{t("subtitle")}</p>
      </div>
      <AlNote tone="strong" testid="trips-agent-media-public-note">
        <span>{t("publicNote")}</span>
      </AlNote>
      <p role="status" aria-live="polite" className="sr-only">
        {ok ?? ""}
      </p>
      {errAt !== "add" ? <AlError text={err} testid="trips-agent-media-error" /> : null}

      {canManage ? (
        <section className={AL_CARD} data-testid="trips-agent-media-form-card">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 className={AL_H2}>{t("addTitle")}</h2>
            <span className={AL_SUB}>{t("count", { n: vm.total, max: vm.max })}</span>
          </div>
          {full ? (
            <AlNote tone="danger">
              <span>{t("err.MEDIA_LIMIT")}</span>
            </AlNote>
          ) : (
            <form ref={form} onSubmit={submit} data-testid="trips-agent-media-form" className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="min-w-0 sm:col-span-2">
                <span className={AL_LBL}>{t("f.file")}</span>
                <input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf" className="block w-full min-w-0 text-sm" />
                <span className={AL_SUB}>{t("f.fileHint", { mb: Math.round(vm.maxBytes / (1024 * 1024)) })}</span>
              </label>
              <label className="min-w-0 sm:col-span-2">
                <span className={AL_LBL}>{t("f.product")}</span>
                <select name="productId" className={AL_SELECT} defaultValue={vm.unrestricted ? "" : (vm.products[0]?.id ?? "")}>
                  {vm.unrestricted ? <option value="">{t("general")}</option> : null}
                  {vm.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {pick(p.title, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.titleTh")}</span>
                <input name="titleTh" required maxLength={120} className={INPUT} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.titleEn")}</span>
                <input name="titleEn" maxLength={120} className={INPUT} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.captionTh")}</span>
                <textarea name="captionTh" maxLength={1000} className={AREA} />
              </label>
              <label className="min-w-0">
                <span className={AL_LBL}>{t("f.captionEn")}</span>
                <textarea name="captionEn" maxLength={1000} className={AREA} />
              </label>
              <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                {errAt === "add" ? <AlError text={err} testid="trips-agent-media-error" /> : null}
                <button type="submit" data-testid="trips-agent-media-submit" className={`${AL_BTN_PRIMARY} w-full sm:w-auto`} disabled={busy !== null}>
                  {busy === "add" ? t("uploading") : t("upload")}
                </button>
              </div>
            </form>
          )}
        </section>
      ) : null}

      <section className={AL_CARD} data-testid="trips-agent-media-list">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className={AL_H2}>{t("listTitle")}</h2>
          {!vm.canManage ? <span className="inline-flex items-center rounded-full border border-[color:var(--color-line)] px-2.5 py-0.5 text-[13px] text-[color:var(--color-ink-soft)]">{t("readonly")}</span> : null}
        </div>
        {vm.items.length === 0 ? (
          <div data-testid="trips-agent-media-empty" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[color:var(--color-line)] px-4 py-8 text-center">
            <b className="text-sm text-[color:var(--color-ink)]">{t("emptyTitle")}</b>
            <p className={AL_SUB}>{t("emptyBody")}</p>
          </div>
        ) : (
          <ul className="flex min-w-0 flex-col gap-3">{vm.items.map(card)}</ul>
        )}
      </section>
    </div>
  );
}
