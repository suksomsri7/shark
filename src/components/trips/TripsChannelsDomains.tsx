"use client";
// TRIPS W3.2b ▸ การ์ด "เว็บที่ฝังหน้าจองได้" (ภาพ 06b การ์ด 3 · ฉาก 1 2 3 6) — เพิ่ม · 4 สถานะ · เหตุ · เวลาตรวจ · ผู้เพิ่ม · วิธียืนยัน (TXT ก่อน) · ตรวจอีกครั้ง/ยืนยันใหม่/ลบ + กล่องยืนยัน · "ควรรู้"
//   🔴 ผู้ไม่มี trips.settings.edit: ไม่มีช่องเพิ่ม ปุ่ม และแผงวิธียืนยัน (VM ไม่ส่ง proof · actions = null)
//   🔴 ข้อความผิดพลาดจากรหัสเท่านั้น (ไม่แสดง message ของบริการ) · เหตุล่าสุดจาก embedErrorForScreen (VM) ⇒ คีย์ domains.why.<code>
//   🔴 1 แถว DOM ต่อโดเมน: ≥ xl เป็นตาราง (grid 5 ช่อง) · ต่ำกว่านั้นเป็นการ์ดรายแถว ปุ่มเต็มแถว
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { TripsChannelsDomainVM, TripsChannelsVM } from "@/lib/modules/trips";
import { domainErrKeyOf, hostDisplayOf, hostTextOf, waitPartsOf, wwwPairOf } from "@/lib/modules/trips/channels-core";
import { BTN_PRIMARY, Dialog } from "./ProductsScreenParts";
import { BTN_DANGER, BTN_SM, CH_CARD, CH_H2, CH_MONO, CH_SUB, ChError, ChNote, CopyButton, useChDates, useCopy } from "./TripsChannelsParts";

type Fail = { ok: false; code: string; retryAfterSec?: number };
type Out = { ok: true; existed?: boolean; row?: { host?: string; status?: string } } | Fail;
export type ChannelActions = {
  add: (input: { host: string }) => Promise<unknown>;
  remove: (input: { host: string }) => Promise<unknown>;
  check: (input: { host: string }) => Promise<unknown>;
} | null;

const WHY_CODES = new Set(["META_MISSING", "TOKEN_MISMATCH", "HTTP_STATUS", "REDIRECT", "NOT_HTML", "TOO_LARGE", "UNREACHABLE", "ABORTED", "OTHER", "INVALID_HOST", "PLATFORM_HOST"]);
const outOf = (r: unknown): Out => (typeof r === "object" && r !== null && (r as { ok?: unknown }).ok === true ? (r as Out) : { ok: false, code: String((r as { code?: unknown } | null)?.code ?? "FAILED"), retryAfterSec: (r as { retryAfterSec?: number } | null)?.retryAfterSec });

function StatusPill({ status }: { status: string }) {
  const t = useTranslations("trips");
  const cls =
    status === "VERIFIED"
      ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)] border-transparent"
      : status === "PENDING"
        ? "border-dashed border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]"
        : status === "FAILED"
          ? "border-[color:var(--color-danger)] bg-[color:var(--color-surface)] text-[color:var(--color-danger)]"
          : "border-transparent bg-[color:var(--color-danger)] text-white";
  const mark = status === "VERIFIED" ? "✓ " : status === "PENDING" ? "◷ " : status === "FAILED" ? "✕ " : "";
  return (
    <span data-testid="trips-channels-domain-status" data-status={status} className={`inline-flex items-center whitespace-nowrap rounded-full border-[1.5px] px-2.5 py-0.5 text-[13px] font-bold ${cls}`}>
      {mark}
      {t(`channels.domains.status.${["PENDING", "VERIFIED", "FAILED", "EXPIRED"].includes(status) ? status : "PENDING"}`)}
    </span>
  );
}

function ProofPanel({ d, copier }: { d: TripsChannelsDomainVM; copier: ReturnType<typeof useCopy> }) {
  const t = useTranslations("trips");
  const p = d.proof;
  if (!p) return null;
  const short = p.txtName.endsWith(`.${d.host}`) ? p.txtName.slice(0, -(d.host.length + 1)) : p.txtName;
  // ชื่อแบบสั้นที่ผู้ให้บริการ DNS ต่อท้ายโดเมนให้เอง = ส่วนหน้าของ host ย่อย (www.x.com ⇒ _shark-embed.www)
  const apexParts = d.host.split(".");
  const shortName = apexParts.length > 2 ? `${short}.${apexParts.slice(0, -2).join(".")}` : short;
  const k = (s: string) => `${d.host}:${s}`;
  const VAL = `${CH_MONO} rounded-md border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2 py-1.5`;
  return (
    <div data-testid="trips-channels-domain-proof" data-host={d.host} className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-3.5 md:grid-cols-2">
      <div data-testid="trips-channels-proof-txt" className="flex min-w-0 flex-col gap-2">
        <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold">
          {t("channels.proof.txtTitle")}
          <span className="rounded-full bg-[color:var(--color-ink)] px-2 py-px text-xs font-bold text-[color:var(--color-surface)]">{t("channels.proof.recommended")}</span>
        </h4>
        <p className="text-[13px] text-[color:var(--color-ink-soft)]">{t("channels.proof.txtHint")}</p>
        {/* 390: ป้าย / ค่าเต็มบรรทัด / ปุ่มคัดลอกใต้ค่า · ≥ sm: ป้าย | ค่า | ปุ่ม */}
        <div className="grid min-w-0 grid-cols-1 items-center gap-x-2 gap-y-1.5 text-[13px] sm:grid-cols-[64px_minmax(0,1fr)_auto] [&>button]:w-fit">
          <span className="text-[color:var(--color-muted)]">{t("channels.proof.type")}</span>
          <span className={VAL}>TXT</span>
          <span className="hidden sm:block" />
          <span className="text-[color:var(--color-muted)]">{t("channels.proof.name")}</span>
          <span className={VAL}>{p.txtName}</span>
          <CopyButton id={k("n")} text={p.txtName} copier={copier} />
          <span className="text-[color:var(--color-muted)]">{t("channels.proof.value")}</span>
          <span data-testid="trips-channels-proof-value" className={VAL}>
            {p.txtValue}
          </span>
          <CopyButton id={k("v")} text={p.txtValue} copier={copier} />
        </div>
        <p className="text-xs text-[color:var(--color-muted)]">{t("channels.proof.txtShortName", { short: shortName })}</p>
      </div>
      <div data-testid="trips-channels-proof-meta" className="flex min-w-0 flex-col gap-2">
        <h4 className="text-sm font-bold">{t("channels.proof.metaTitle")}</h4>
        <p className="text-[13px] text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{t("channels.proof.metaHint", { head: "<head>", host: d.host })}</p>
        <div className={`${CH_MONO} rounded-md border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-2`}>{p.metaTag}</div>
        <div>
          <CopyButton id={k("m")} text={p.metaTag} label={t("channels.proof.copyTag")} copier={copier} />
        </div>
        <p className="text-xs text-[color:var(--color-muted)]">{t("channels.proof.metaNote")}</p>
      </div>
      <p className="text-[13px] text-[color:var(--color-ink-soft)] md:col-span-2">{t("channels.proof.footer")}</p>
      {copier.copied(k("n")) === "manual" || copier.copied(k("v")) === "manual" || copier.copied(k("m")) === "manual" ? <p role="status" className="text-sm md:col-span-2">{t("setup.link.manual")}</p> : null}
    </div>
  );
}

export default function TripsChannelsDomains({ vm, actions }: { vm: TripsChannelsVM; actions: ChannelActions }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const D = useChDates(vm.timezone);
  const copier = useCopy();
  const canEdit = vm.canEdit && actions !== null;
  const rows = vm.embed.domains;
  const [host, setHost] = useState("");
  const [busy, setBusy] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [addNote, setAddNote] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  // MINOR-1: "กำลังรอตรวจ" ผูกกับ lastCheckedAt ของแถว ณ ตอนกด — งานตรวจเขียนผล (lastCheckedAt เปลี่ยน) / nextCheckAt เลื่อนไปอนาคต / แถวถูกลบ ⇒ ปุ่มกลับเป็นปกติ
  const [queued, setQueued] = useState<Map<string, string | null>>(new Map());
  const busyRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dlg, setDlg] = useState<{ kind: "remove" | "reverify"; host: string } | null>(null);
  const focusHost = useRef<string | null>(null);
  // MINOR-5: หลังลบ ⇒ โฟกัสช่องเพิ่มเว็บเมื่อแถวหายจากจอแล้ว (refresh มาถึงทีหลัง Dialog คืนโฟกัสให้ปุ่มที่กำลังจะหาย)
  const focusAfterRemove = useRef<string | null>(null);
  //   effect ของการ์ดนี้รันหลัง cleanup ของ Dialog (ที่คืนโฟกัสให้ปุ่มลบ) ในรอบ commit เดียวกัน ⇒ ช่องเพิ่มเว็บชนะ · ค้างธงไว้จนแถวหาย (refresh มาทีหลังก็ยังโฟกัสถูก)
  useEffect(() => {
    const h = focusAfterRemove.current;
    if (!h || dlg) return;
    inputRef.current?.focus();
    if (!rows.some((r) => r.host === h)) focusAfterRemove.current = null;
  }, [rows, dlg]);
  useEffect(() => {
    const h = focusHost.current;
    if (!h) return;
    const el = document.querySelector(`[data-testid="trips-channels-domain-row"][data-host="${CSS.escape(h)}"]`);
    if (el) {
      el.scrollIntoView({ block: "nearest" });
      focusHost.current = null;
    }
  });

  const waitText = (sec: number | undefined) => {
    const w = waitPartsOf(sec);
    return w.unit === "s" ? t("channels.domains.wait.s", { n: w.s }) : w.unit === "m" ? t("channels.domains.wait.m", { n: w.m }) : w.unit === "h" ? t("channels.domains.wait.h", { h: w.h }) : t("channels.domains.wait.hm", { h: w.h, m: w.m });
  };
  const errText = (r: Fail, op: "add" | "check" | "remove", typed?: string): string => {
    const k = domainErrKeyOf(r.code, op, r.retryAfterSec, typed);
    if (!k.key) return t("common.failed");
    return k.wait !== undefined ? t(`channels.domains.err.${k.key}`, { wait: waitText(k.wait) }) : t(`channels.domains.err.${k.key}`);
  };
  const openProof = (h: string) => setOpen((s) => new Set(s).add(h));
  const toggle = (h: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(h)) n.delete(h);
      else n.add(h);
      return n;
    });
  // m2: กันกดซ้ำด้วย ref (ค่า state ใน closure ยังเป็นค่าเก่าจนกว่าจะ re-render)
  async function run<T>(fn: () => Promise<T>): Promise<T | "BUSY" | null> {
    if (busyRef.current) return "BUSY";
    busyRef.current = true;
    setBusy(true);
    try {
      return await fn();
    } catch {
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const add = async () => {
    if (!actions) return;
    setAddErr(null);
    setAddNote(null);
    const typed = host;
    const raw = await run(() => actions.add({ host: typed }));
    if (raw === "BUSY") return;
    const r = outOf(raw);
    if (raw === null) return setAddErr(t("common.failed"));
    if (!r.ok) return setAddErr(errText(r, "add", typed));
    const h = typeof r.row?.host === "string" ? r.row.host : typed.trim().toLowerCase();
    const expired = r.existed && r.row?.status === "EXPIRED";
    setHost("");
    // m10: มีอยู่แล้วแต่หมดสถานะ ⇒ บอกให้กด "ยืนยันใหม่" (แผงวิธียืนยันของแถว EXPIRED ไม่แสดง เพราะรหัสจะเปลี่ยน)
    setAddNote(expired ? t("channels.domains.existedExpired") : r.existed ? t("channels.domains.existed") : t("channels.domains.added", { host: hostTextOf(h) }));
    if (!expired) openProof(h);
    focusHost.current = h;
    router.refresh();
  };
  const check = async (h: string, reverify = false) => {
    if (!actions) return;
    setRowErr((e) => ({ ...e, [h]: "" }));
    const before = rows.find((x) => x.host === h)?.lastCheckedAt ?? null;
    const raw = await run(() => actions.check({ host: h }));
    if (raw === "BUSY") return false;
    const r = outOf(raw);
    if (raw === null || !r.ok) {
      setRowErr((e) => ({ ...e, [h]: raw === null ? t("common.failed") : errText(r as Fail, "check") }));
      return false;
    }
    setQueued((s) => new Map(s).set(h, before));
    if (reverify) openProof(h);
    router.refresh();
    return true;
  };
  const remove = async (h: string) => {
    if (!actions) return false;
    const raw = await run(() => actions.remove({ host: h }));
    if (raw === "BUSY") return false;
    const r = outOf(raw);
    if (raw === null || !r.ok) {
      setRowErr((e) => ({ ...e, [h]: raw === null ? t("common.failed") : errText(r as Fail, "remove") }));
      return false;
    }
    // MINOR-1: ล้างสถานะฝั่งจอของ host นี้ (เพิ่มกลับภายหลังต้องได้ปุ่มปกติ) · MINOR-5: ประกาศ + ย้ายโฟกัสไปช่องเพิ่มเว็บ (ปุ่มลบหายไปกับแถว)
    setQueued((s) => { const n = new Map(s); n.delete(h); return n; });
    setOpen((s) => { const n = new Set(s); n.delete(h); return n; });
    setRowErr((e) => { const n = { ...e }; delete n[h]; return n; });
    setAddErr(null);
    setAddNote(t("channels.domains.removed", { host: hostTextOf(h) }));
    router.refresh();
    return true;
  };

  const pair = wwwPairOf(rows.map((r) => r.host), t("channels.embed.previewSite"));
  const methodName = (m: string | null) => (m === "TXT" || m === "META" ? t(`channels.domains.methodName.${m}`) : "");
  const whyOf = (d: TripsChannelsDomainVM) => (d.lastError && WHY_CODES.has(d.lastError) ? t(`channels.domains.why.${d.lastError}`) : null);
  const GRID = "xl:grid xl:grid-cols-[minmax(0,22fr)_minmax(0,13fr)_minmax(0,27fr)_minmax(0,14fr)_21rem] xl:gap-x-3";  // จัดการ = กว้างคงที่ (ทุกแถวคอลัมน์ตรงกัน · 3 ปุ่มอังกฤษพอดี)
  const GRID_RO = "xl:grid xl:grid-cols-[minmax(0,30fr)_minmax(0,16fr)_minmax(0,36fr)_minmax(0,18fr)] xl:gap-x-3";
  const grid = canEdit ? GRID : GRID_RO;

  return (
    <section id="trips-channels-domains" data-testid="trips-channels-domains" className={`${CH_CARD} scroll-mt-4`}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className={CH_H2}>{t("channels.domains.title")}</h2>
        {!canEdit ? (
          <span data-testid="trips-channels-readonly" className="rounded-full border border-[color:var(--color-line)] px-2.5 py-0.5 text-[13px] text-[color:var(--color-ink-soft)]">
            {t("channels.domains.readonly")}
          </span>
        ) : null}
        <span data-testid="trips-channels-domains-cap" className="ml-auto flex flex-wrap gap-3 text-[13px] text-[color:var(--color-ink-soft)]">
          <span>
            <CapText text={t("channels.domains.cap", { n: "\u0000", cap: vm.embed.cap })} n={rows.length} />
          </span>
          {canEdit ? (
            <span>
              <CapText text={t("channels.domains.capShop", { n: "\u0000", cap: vm.embed.pendingShopCap })} n={vm.embed.pendingShop} />
            </span>
          ) : null}
        </span>
      </div>
      <p className={CH_SUB}>{t("channels.domains.hint")}</p>
      {!canEdit ? (
        <ChNote>
          <span>{t("channels.domains.readonlyHint")}</span>
        </ChNote>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <form
            data-testid="trips-channels-domain-add"
            className="flex min-w-0 flex-wrap items-start gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input
              ref={inputRef}
              data-testid="trips-channels-domain-input"
              aria-label={t("channels.domains.inputLabel")}
              aria-invalid={addErr ? true : undefined}
              className={`input min-h-11 min-w-0 flex-[1_1_100%] text-sm sm:flex-[1_1_220px] ${addErr ? "border-[color:var(--color-danger)] shadow-[inset_0_0_0_1px_var(--color-danger)]" : ""}`}
              placeholder={t("channels.domains.placeholder")}
              value={host}
              maxLength={300}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              onChange={(e) => setHost(e.target.value)}
            />
            <button type="submit" data-testid="trips-channels-domain-add-btn" disabled={busy} className={`${BTN_PRIMARY} flex-1 sm:flex-none`}>
              {t("channels.domains.add")}
            </button>
          </form>
          <ChError text={addErr} testid="trips-channels-domain-error" />
          <p role="status" aria-live="polite" data-testid="trips-channels-domain-note" className={addNote ? "text-[13px] text-[color:var(--color-ink-soft)]" : "sr-only"}>
            {addNote ?? ""}
          </p>
        </div>
      )}

      {rows.length === 0 ? (
        <div data-testid="trips-channels-domains-empty" className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-[color:var(--color-line)] p-5 text-center text-sm text-[color:var(--color-muted)]">
          <b className="text-[15px] text-[color:var(--color-ink)]">{t("channels.domains.empty")}</b>
          <span>{t("channels.domains.emptyHint")}</span>
        </div>
      ) : (
        <div data-testid="trips-channels-domain-table" role="table" className="flex min-w-0 flex-col gap-2.5 xl:gap-0">
          <div role="row" className={`hidden border-b border-[color:var(--color-line)] px-3 py-2.5 text-[13px] font-semibold text-[color:var(--color-muted)] ${grid}`}>
            <span role="columnheader">{t("channels.domains.col.host")}</span>
            <span role="columnheader">{t("channels.domains.col.status")}</span>
            <span role="columnheader">{t("channels.domains.col.check")}</span>
            <span role="columnheader">{t("channels.domains.col.addedBy")}</span>
            {canEdit ? (
              <span role="columnheader" className="text-right">
                {t("channels.domains.col.actions")}
              </span>
            ) : null}
          </div>
          {rows.map((d) => {
            const isOpen = canEdit && !!d.proof && open.has(d.host) && d.status !== "EXPIRED";
            const why = whyOf(d);
            const soft = d.status === "VERIFIED" && d.failStreak > 0;
            const methodLine =
              d.verifiedAt && (d.method === "TXT" || d.method === "META")
                ? t(d.status === "VERIFIED" ? "channels.domains.method" : "channels.domains.methodPast", { method: methodName(d.method), date: D.date(d.verifiedAt) })
                : null;
            const statusSub = soft ? t("channels.domains.softFail", { n: d.failStreak }) : d.status === "EXPIRED" ? t("channels.domains.expiredShort") : null;
            const showWhy = why && (d.status !== "VERIFIED" || soft);
            const sched =
              d.status === "VERIFIED"
                ? soft
                  ? t("channels.domains.softFailNote")
                  : d.nextCheckAt
                    ? t("channels.domains.nextVerified", { at: D.at(d.nextCheckAt) })
                    : null
                : d.status === "PENDING"
                  ? d.nextCheckAt && d.pendingUntil
                    ? t("channels.domains.nextPending", { at: D.at(d.nextCheckAt), until: D.at(d.pendingUntil) })
                    : null
                  : d.status === "FAILED"
                    ? t("channels.domains.failedNote")
                    : t("channels.domains.expiredNote");
            const checked = d.lastCheckedAt ? t("channels.domains.lastChecked", { at: D.at(d.lastCheckedAt) }) : t("channels.domains.notChecked");
            const by = d.addedBy ?? t("channels.domains.addedByGone");
            const err = rowErr[d.host] || null;
            const isQueued = queued.has(d.host) && queued.get(d.host) === d.lastCheckedAt && (d.nextCheckAt === null || Date.parse(d.nextCheckAt) <= Date.now() + 60_000);
            const hd = hostDisplayOf(d.host);
            return (
              <div
                key={d.host}
                role="row"
                data-testid="trips-channels-domain-row"
                data-host={d.host}
                data-status={d.status}
                data-open={isOpen ? "1" : undefined}
                className={`flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3 xl:rounded-none xl:border-0 xl:border-b xl:p-0 ${isOpen ? "xl:bg-[color:var(--color-surface-2)]" : ""}`}
              >
                {/* 390–1279: grid 2 ช่อง (เว็บ | ป้ายสถานะ) แล้วเซลล์อื่นเต็มแถว · ≥ xl: 5 ช่อง — ป้ายสถานะมีตัวเดียว (testid ไม่ซ้ำ · MINOR-4) */}
                <div className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 xl:gap-y-0 xl:px-3 xl:py-3 ${grid}`}>
                  {/* เว็บ */}
                  <div role="cell" className="flex min-w-0 flex-col">
                    <span className="min-w-0 text-sm font-bold [overflow-wrap:anywhere]">{hd.unicode ?? d.host}</span>
                    {hd.unicode ? <small data-testid="trips-channels-domain-ascii" className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{d.host}</small> : null}
                    {methodLine ? <small className="hidden text-[13px] text-[color:var(--color-muted)] xl:block">{methodLine}</small> : null}
                  </div>
                  {/* สถานะ */}
                  <div role="cell" className="flex min-w-0 flex-col items-end gap-1 text-[13px] xl:items-start">
                    <StatusPill status={d.status} />
                    {statusSub ? <span className="hidden text-[color:var(--color-danger)] xl:block">{statusSub}</span> : null}
                  </div>
                  {/* การตรวจ */}
                  <div role="cell" className="col-span-2 flex min-w-0 flex-col gap-0.5 text-[13px] text-[color:var(--color-muted)] xl:col-span-1 xl:text-sm xl:text-[color:var(--color-ink)]">
                    {statusSub ? <span className="text-[color:var(--color-danger)] xl:hidden">{statusSub}</span> : null}
                    {methodLine ? <span className="xl:hidden">{methodLine}</span> : null}
                    <span>{checked}</span>
                    {showWhy ? <small className="text-[13px] text-[color:var(--color-danger)]">{why}</small> : null}
                    {sched ? <small className="text-[13px] text-[color:var(--color-muted)]">{sched}</small> : null}
                  </div>
                  {/* เพิ่มโดย */}
                  <div role="cell" className="col-span-2 min-w-0 text-[13px] text-[color:var(--color-muted)] xl:col-span-1 xl:text-sm xl:text-[color:var(--color-ink)]">
                    <span className="xl:hidden">{t("channels.domains.addedByLine", { name: by, date: D.date(d.createdAt) })}</span>
                    {/* m9: ชื่อบรรทัดเดียว ตัดด้วย … (ชื่อเต็มใน title) */}
                    <span data-testid="trips-channels-domain-addedby" title={by} className="hidden truncate xl:block">
                      {by}
                    </span>
                    <small className="hidden text-[13px] text-[color:var(--color-muted)] xl:block">{D.dateTime(d.createdAt)}</small>
                  </div>
                  {/* จัดการ */}
                  {canEdit ? (
                    <div role="cell" className="col-span-2 flex min-w-0 flex-nowrap gap-1.5 xl:col-span-1 xl:justify-end [&>button]:whitespace-nowrap [&>button]:px-2 sm:[&>button]:px-3">
                      {d.status !== "EXPIRED" && d.proof ? (
                        <button type="button" data-testid="trips-channels-domain-proof-toggle" aria-expanded={isOpen} className={`${BTN_SM} flex-1 xl:flex-none`} onClick={() => toggle(d.host)}>
                          {`${t("channels.domains.proof")} ${isOpen ? "▴" : "▾"}`}
                        </button>
                      ) : null}
                      {d.status === "EXPIRED" ? (
                        <button type="button" data-testid="trips-channels-domain-check" data-reverify="1" disabled={busy} className={`${BTN_SM} flex-1 xl:flex-none`} onClick={() => setDlg({ kind: "reverify", host: d.host })}>
                          {t("channels.domains.reverify")}
                        </button>
                      ) : (
                        <button type="button" data-testid="trips-channels-domain-check" disabled={busy || isQueued} className={`${BTN_SM} flex-1 xl:flex-none`} onClick={() => void check(d.host)}>
                          {isQueued ? t("channels.domains.checking") : t("channels.domains.check")}
                        </button>
                      )}
                      <button type="button" data-testid="trips-channels-domain-remove" disabled={busy} className={`${BTN_DANGER} flex-1 xl:flex-none`} onClick={() => setDlg({ kind: "remove", host: d.host })}>
                        {t("channels.domains.remove")}
                      </button>
                    </div>
                  ) : null}
                </div>
                {err || isQueued ? (
                  <div className="xl:px-3 xl:pb-3">
                    {err ? <ChError text={err} testid="trips-channels-domain-error" /> : <p role="status" className="text-[13px] text-[color:var(--color-ink-soft)]">{t("channels.domains.checkQueued")}</p>}
                  </div>
                ) : null}
                {isOpen ? (
                  <div className="xl:px-3 xl:pb-3">
                    <ProofPanel d={d} copier={copier} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <ChNote testid="trips-channels-domain-facts">
        <b className="font-bold">{t("channels.facts.title")}</b>
        <ul className="mt-1.5 grid min-w-0 grid-cols-1 gap-x-5 gap-y-2 text-[13px] md:grid-cols-2">
          {(
            [
              ["shop", t("channels.facts.shop")],
              ["www", t("channels.facts.www", pair)],
              ["12h", t("channels.facts.removed12h")],
              ["cleanup", t("channels.facts.cleanup")],
              ["recheck", t("channels.facts.recheck")],
              ["caps", t("channels.facts.caps")],
            ] as const
          ).map(([k, txt]) => (
            <li key={k} data-testid={`trips-channels-fact-${k}`} className="flex min-w-0 gap-2">
              <span aria-hidden="true" className="text-[color:var(--color-muted)]">
                •
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{txt}</span>
            </li>
          ))}
        </ul>
      </ChNote>

      {dlg ? (
        <Dialog title={dlg.kind === "remove" ? t("channels.dlg.removeTitle", { host: hostTextOf(dlg.host) }) : t("channels.dlg.reverifyTitle", { host: hostTextOf(dlg.host) })} closeLabel={t("common.close")} busy={busy} onClose={() => setDlg(null)}>
          <div data-testid={dlg.kind === "remove" ? "trips-channels-domain-remove-dialog" : "trips-channels-domain-reverify-dialog"} data-host={dlg.host} className="flex min-w-0 flex-col gap-4">
            <p className="text-sm text-[color:var(--color-ink-soft)]">{dlg.kind === "remove" ? t("channels.dlg.removeBody") : t("channels.dlg.reverifyBody")}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN_SM} onClick={() => setDlg(null)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                data-testid="trips-channels-dialog-ok"
                disabled={busy}
                className={dlg.kind === "remove" ? BTN_PRIMARY.replace("bg-[color:var(--color-ink)]", "bg-[color:var(--color-danger)]") : BTN_PRIMARY}
                onClick={async () => {
                  const h = dlg.host;
                  let removed = false;
                  if (dlg.kind === "remove") removed = await remove(h);
                  else await check(h, true);
                  setDlg(null);
                  // Dialog คืนโฟกัสให้ปุ่มที่เปิดตอนปิด — ปุ่มลบหายไปกับแถว ⇒ ย้ายไปช่องเพิ่มเว็บหลังกล่องปิด
                  if (removed) focusAfterRemove.current = h;
                }}
              >
                {dlg.kind === "remove" ? t("channels.dlg.removeOk") : t("channels.dlg.reverifyOk")}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}

/** "ในหน่วยนี้ 5/20" — ตัวเลขตัวหนา (แทนที่ \u0000 ด้วยตัวเลข) */
function CapText({ text, n }: { text: string; n: number }) {
  const [a, b] = text.split("\u0000");
  return (
    <>
      {a}
      <b className="text-[color:var(--color-ink)]">{n}</b>
      {b ?? ""}
    </>
  );
}
