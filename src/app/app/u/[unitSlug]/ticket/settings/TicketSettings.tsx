"use client";
// TRIPS K1.2 b2 ▸ จอค่าตั้งตั๋ว B6 (ภาพ 26-ticket-shop-settings #1–#3) — ห่อ SettingsForm กลาง แบบ components/trips/TripsSettings.tsx
//   • การ์ดต่อหมวด (อ่าน) → "แก้" เปิดฟอร์มเครื่องยนต์เฉพาะช่องของหมวดนั้นในที่เดิม · ช่อง/ค่า/สิทธิ์ต่อช่อง/เหตุล็อก มาจาก loadSettingsForm ทั้งหมด
//   • ส่วนเฉพาะจอนี้: เมนูหมวด · แถบชั้น แม่แบบ › ทั้งร้าน › อีเวนต์ · ป้าย "ยังไม่มีผล" (D11 รายการคงที่) · กล่องคำเตือน ⚖️ OQ261 / K7 / X4
//   • ไทยอย่างเดียว (Q6 · D14) — ไม่มีชื่อแพลตฟอร์มบนจอ · ไม่วาดช่องค่าตั้งเอง ไม่ตรวจสิทธิ์เอง (บริการตัดสิน)
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { RemoveResult, SetResult } from "@/lib/core/settings/types";
import SettingsForm from "@/components/settings/SettingsForm";
import { formatCell, formatFieldValue, reviewHintTh, type SettingsField, type SettingsFormModel, type TableCellSpecTh } from "@/components/settings/settings-shared";
import { FIELD_NOTES, GROUP_ORDER, NOT_IN_EFFECT, OPEN_DATED_KEY } from "./ticket-settings-notes";

type Actions = {
  save(changes: unknown, opts?: { ackLegalWarn?: boolean }): Promise<SetResult>;
  reset(t: { key: string; scope: string; scopeId: string }): Promise<RemoveResult>;
};
type EventRef = { id: string; name: string; status: string };
type Props = {
  model: SettingsFormModel;
  /** โมเดลชั้นทั้งร้าน (ชั้นรายอีเวนต์ใช้แสดง "ทั้งร้าน: …") — ชั้นทั้งร้านส่งตัวเดียวกับ model */
  unitModel: SettingsFormModel;
  unitSlug: string;
  events: EventRef[];
  eventsHasMore: boolean;
  eventId: string | null;
  actions: Actions;
};

const EVENT_CARD = "__event";
const CARD = "flex min-w-0 flex-col gap-1 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5";
const BTN = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)]";
const CHIP = "inline-flex max-w-full items-center break-words rounded-md px-2 py-0.5 text-xs";
const CHIP_DEFAULT = `${CHIP} border border-[color:var(--color-line)] text-[color:var(--color-ink-soft)]`;
const CHIP_ADJ = `${CHIP} border border-[color:var(--color-accent)] text-[color:var(--color-accent)]`;
const CHIP_NOTE = `${CHIP} border border-dashed border-[color:var(--color-note-line)] text-[color:var(--color-note-ink)]`;
const CHIP_MUTED = `${CHIP} border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]`;

export default function TicketSettings({ model, unitModel, unitSlug, events, eventsHasMore, eventId, actions }: Props) {
  const router = useRouter();
  const base = `/app/u/${unitSlug}/ticket/settings`;
  const isEvent = model.scope === "PRODUCT";
  const [editing, setEditing] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const fields = useMemo(() => model.groups.flatMap((g) => g.fields), [model]);
  const unitValueOf = useMemo(() => new Map(unitModel.groups.flatMap((g) => g.fields).map((f) => [f.key, f] as const)), [unitModel]);
  const groups = useMemo(() => {
    const byKey = new Map(model.groups.map((g) => [g.key, g] as const));
    const known = GROUP_ORDER.filter((k) => byKey.has(k));
    const rest = model.groups.map((g) => g.key).filter((k) => !GROUP_ORDER.includes(k));
    return [...known, ...rest].map((k) => byKey.get(k)!).filter((g) => g.fields.length > 0);
  }, [model]);
  const tpl = model.templates.find((t) => t.domain === "ticket");
  const tplName = tpl?.key ? (tpl.labelTh ?? tpl.key) : null;
  const eventName = eventId ? (events.find((e) => e.id === eventId)?.name ?? "") : null;

  const editModel = useMemo((): SettingsFormModel | null => {
    if (!editing) return null;
    const gs = editing === EVENT_CARD ? model.groups : model.groups.filter((g) => g.key === editing);
    const keys = new Set(gs.flatMap((g) => g.fields.map((f) => f.key)));
    return { ...model, groups: gs, history: model.history.filter((h) => keys.has(h.key)) };
  }, [editing, model]);

  const scopeHref = (id: string | null) => (id ? `${base}?scope=PRODUCT&id=${encodeURIComponent(id)}` : base);
  const sourceLine = (f: SettingsField): string => {
    if (isEvent) return f.source === "PRODUCT" ? "ตั้งที่อีเวนต์นี้" : "ตามทั้งร้าน";
    if (f.source === "TEMPLATE") return tplName ? `ค่าจากแม่แบบ "${tplName}"` : "ค่าจากแม่แบบ";
    if (f.source === "FALLBACK") return "ค่าเริ่มต้นของระบบ";
    if (f.source === "UNIT") return "ตั้งไว้ทั้งร้าน";
    return f.sourceLabelTh;
  };

  const card = (key: string, title: string, sub: string | null, fs: SettingsField[]) => {
    const editable = fs.some((f) => f.editable);
    if (editing === key && editModel) {
      const notes = fs.filter((f) => FIELD_NOTES[f.key]);
      return (
        <section key={key} id={`sec-${key}`} data-testid="ticket-settings-editor" data-group={key} className={`${CARD} xl:col-span-2`}>
          <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 text-base font-bold text-[color:var(--color-ink)]">{`แก้ ${title}`}</h2>
            <button type="button" data-testid="ticket-settings-close" className={BTN} onClick={() => setEditing(null)}>
              ปิด
            </button>
          </div>
          {notes.map((f) => (
            <Note key={f.key} k={f.key} />
          ))}
          <SettingsForm model={editModel} actions={actions} />
        </section>
      );
    }
    return (
      <section key={key} id={`sec-${key}`} data-testid="ticket-settings-group" data-group={key} className={CARD}>
        <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[color:var(--color-line)] pb-3">
          <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-bold text-[color:var(--color-ink)]">
            {title}
            {sub ? <span className="text-xs font-normal text-[color:var(--color-muted)]">{sub}</span> : null}
          </h2>
          {editable ? (
            <button type="button" data-testid="ticket-settings-edit" data-group={key} onClick={() => setEditing(key)} className="min-h-11 px-2 text-sm font-bold text-[color:var(--color-accent)]">
              แก้
            </button>
          ) : (
            <span data-testid="ticket-settings-readonly" className="text-sm text-[color:var(--color-muted)]">
              ดูอย่างเดียว
            </span>
          )}
        </div>
        {fs.map((f) => (
          <FieldRow key={f.key} f={f} source={sourceLine(f)} isEvent={isEvent} unitField={isEvent ? (unitValueOf.get(f.key) ?? null) : null} />
        ))}
      </section>
    );
  };

  return (
    <div data-testid="ticket-settings" data-scope={model.scope} className="flex w-full min-w-0 flex-col gap-5 lg:flex-row lg:items-start">
      {/* ── เมนู (ภาพ #1 ซ้าย · จอเล็กซ่อน) ── */}
      <nav data-testid="ticket-settings-nav" aria-label="หมวดค่าตั้ง" className="hidden min-w-0 flex-col gap-1 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-3 lg:flex lg:w-64 lg:flex-none">
        <span className="px-3 pt-1 text-sm font-bold text-[color:var(--color-ink-soft)]">ค่าตั้งของร้าน</span>
        <a href="/app/settings/units" className="flex min-h-11 items-center rounded-xl px-3 text-sm text-[color:var(--color-ink-soft)] hover:bg-[color:var(--color-surface-2)]">
          ร้านและสาขา
        </a>
        <a href="/app/settings/payment" className="flex min-h-11 items-center rounded-xl px-3 text-sm text-[color:var(--color-ink-soft)] hover:bg-[color:var(--color-surface-2)]">
          รับเงิน
        </a>
        <span aria-current="page" className="flex min-h-11 items-center justify-between rounded-xl bg-[color:var(--color-surface-2)] px-3 text-sm font-bold">
          ตั๋ว
          {model.differsCount ? <span className="text-sm text-[color:var(--color-accent)]">{model.differsCount}</span> : null}
        </span>
        {groups.map((g) => (
          <a key={g.key} href={`#sec-${isEvent ? EVENT_CARD : g.key}`} data-testid="ticket-settings-nav-item" data-group={g.key} className="flex min-h-11 items-center rounded-xl px-5 text-sm text-[color:var(--color-ink-soft)] hover:bg-[color:var(--color-surface-2)]">
            {g.labelTh}
          </a>
        ))}
        <a href="/app/settings/integrations" className="flex min-h-11 items-center rounded-xl px-3 text-sm text-[color:var(--color-ink-soft)] hover:bg-[color:var(--color-surface-2)]">
          เชื่อมต่อ
        </a>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* ── หัว + ลำดับชั้น ── */}
        <section className={`${CARD} gap-3`}>
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <h2 className="text-xl font-bold text-[color:var(--color-ink)]">ตั๋ว</h2>
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <span data-testid="ticket-settings-summary" data-differs={model.differsCount}>
                {tplName ? <>แม่แบบที่ใช้: <b>{tplName}</b> · </> : "ยังไม่ได้เลือกแม่แบบ · "}
                {`ปรับจากแม่แบบ ${model.differsCount} ข้อ`}
              </span>
              <button type="button" data-testid="ticket-settings-history" className={BTN} aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
                ประวัติ
              </button>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <span className="text-[color:var(--color-muted)]">ค่าที่ใช้จริง = ชั้นล่างสุดที่ตั้งไว้</span>
            <Step on={false}>{tplName ? `แม่แบบ "${tplName}"` : "ค่าเริ่มต้นของระบบ"}</Step>
            <span aria-hidden="true" className="text-[color:var(--color-muted)]">›</span>
            <Step on={!isEvent} href={isEvent ? base : undefined}>{isEvent ? "ทั้งร้าน" : "ทั้งร้าน · กำลังดู"}</Step>
            <span aria-hidden="true" className="text-[color:var(--color-muted)]">›</span>
            <Step on={isEvent}>{isEvent ? `อีเวนต์ · ${eventName}` : "อีเวนต์"}</Step>
          </div>
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <span className="text-[color:var(--color-muted)]">ดูชั้น:</span>
            <select data-testid="ticket-settings-scope" className="input min-h-11 min-w-0 max-w-full text-sm" value={eventId ?? ""} onChange={(e) => router.push(scopeHref(e.target.value || null))}>
              <option value="">ทั้งร้าน</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {`อีเวนต์ · ${e.name}`}
                </option>
              ))}
            </select>
            {events.length === 0 ? <span className="text-[color:var(--color-muted)]">ยังไม่มีอีเวนต์ให้ตั้งรายอีเวนต์</span> : null}
            {eventsHasMore ? <span className="text-[color:var(--color-muted)]">แสดง 200 อีเวนต์ล่าสุด</span> : null}
          </label>
          <p data-testid="ticket-settings-legend" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[color:var(--color-ink-soft)]">
            <span className={CHIP_DEFAULT}>ค่าเริ่มต้น</span>= ตามแม่แบบ
            <span className={CHIP_ADJ}>ปรับแล้ว</span>= ตั้งเอง
            <span className={CHIP_NOTE}>ตรวจกับนักบัญชีของร้าน</span>= ภาษีที่ยังไม่ยืนยัน
            <span className={CHIP_MUTED}>ยังไม่มีผล</span>= ตั้งไว้ก่อน ระบบยังไม่ใช้
          </p>
          {showHistory ? (
            <div data-testid="ticket-settings-history-list" className="flex flex-col gap-2 border-t border-[color:var(--color-line)] pt-3">
              {model.history.length ? (
                <ul className="flex flex-col gap-2">
                  {model.history.map((h) => (
                    <li key={h.id} className="flex min-w-0 flex-col rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm">
                      <span className="font-medium">{h.labelTh}</span>
                      <span className="break-words">{h.masked ? "ซ่อนไว้" : `${h.beforeTh} → ${h.afterTh}`}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[color:var(--color-muted)]">ยังไม่มีประวัติการแก้ไข</p>
              )}
            </div>
          ) : null}
        </section>

        {/* ── การ์ด ── */}
        {isEvent ? (
          <div className="grid min-w-0 grid-cols-1 gap-4">{card(EVENT_CARD, "ตั้งเฉพาะอีเวนต์นี้", "แสดงเฉพาะค่าที่ตั้งรายอีเวนต์ได้", fields)}</div>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">{groups.map((g) => card(g.key, g.labelTh, `${g.key === "types" ? "ticket.types" : `ticket.${g.key}.*`}`, g.fields))}</div>
        )}
      </div>
    </div>
  );
}

function Step({ on, href, children }: { on: boolean; href?: string; children: React.ReactNode }) {
  const cls = `inline-flex min-h-11 min-w-0 items-center rounded-xl px-3 py-1 text-sm ${on ? "border-2 border-[color:var(--color-accent)] font-bold text-[color:var(--color-accent)]" : "border border-[color:var(--color-line)]"}`;
  return href ? (
    <a href={href} className={cls}>
      {children}
    </a>
  ) : (
    <span aria-current={on ? "step" : undefined} className={cls}>
      {children}
    </span>
  );
}

function Note({ k }: { k: string }) {
  const n = FIELD_NOTES[k];
  if (!n) return null;
  return (
    <div
      role="note"
      data-testid="ticket-settings-note"
      data-key={k}
      data-tone={n.tone}
      className={`my-1 rounded-lg px-3 py-2 text-sm ${n.tone === "legal" ? "border-2 border-dashed border-[color:var(--color-ink)]" : "border border-dashed border-[color:var(--color-line)] text-[color:var(--color-ink-soft)]"}`}
    >
      <b>{n.tone === "legal" ? `⚖️ ${n.title}` : n.title}</b>
      {` · ${n.body}`}
    </div>
  );
}

function FieldRow({ f, source, isEvent, unitField }: { f: SettingsField; source: string; isEvent: boolean; unitField: SettingsField | null }) {
  // ป้ายหน่วยงานแบบสั้นตามภาพ ("ยังไม่ยืนยันกับ สคบ.") เมื่อชื่อหน่วยงานมีตัวย่อในวงเล็บ
  const abbr = f.reviewHint === "AUTHORITY" ? /\(([^)]+)\)\s*$/.exec(f.reviewAuthorityTh ?? "")?.[1] : undefined;
  const hint = abbr ? `ยังไม่ยืนยันกับ ${abbr}` : reviewHintTh(f);
  const notInEffect = Object.prototype.hasOwnProperty.call(NOT_IN_EFFECT, f.key);
  const notInEffectLine = NOT_IN_EFFECT[f.key] ?? null;
  const value = f.masked ? "ซ่อนไว้" : formatFieldValue(f, f.value);
  return (
    <div
      data-testid="ticket-settings-row"
      data-key={f.key}
      data-editable={f.editable ? "1" : "0"}
      data-masked={f.masked ? "1" : "0"}
      data-differs={f.differsFromTemplate ? "1" : "0"}
      data-own={f.hasOwn ? "1" : "0"}
      className="flex min-w-0 flex-col gap-1 border-b border-[color:var(--color-line)] py-3 text-sm last:border-b-0"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <span className="min-w-0 flex-1 basis-48 font-bold text-[color:var(--color-ink)]">{f.labelTh}</span>
        <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
          {isEvent && f.hasOwn ? (
            <span data-badge="eventOwn" className={CHIP_ADJ}>ตั้งที่อีเวนต์นี้</span>
          ) : f.differsFromTemplate ? (
            <span data-badge="adjusted" className={CHIP_ADJ}>ปรับแล้ว</span>
          ) : (
            <span data-badge="default" className={CHIP_DEFAULT}>ค่าเริ่มต้น</span>
          )}
          {!isEvent && f.overrideCount ? <span data-badge="perEvent" className={CHIP_DEFAULT}>{`ตั้งรายอีเวนต์ ${f.overrideCount}`}</span> : null}
          {hint ? <span data-badge="review" className={CHIP_NOTE}>{hint}</span> : null}
          {f.ownerOnly ? <span data-badge="ownerOnly" className={CHIP_DEFAULT}>เจ้าของร้านเท่านั้น</span> : null}
          {notInEffect ? <span data-badge="notInEffect" className={CHIP_MUTED}>ยังไม่มีผล</span> : null}
        </span>
      </div>
      {f.masked ? (
        <span data-testid="ticket-settings-value" className="break-words text-base text-[color:var(--color-ink)]">
          {value}
        </span>
      ) : (
        <TableValue f={f} text={value} />
      )}
      {f.helpTh && f.key !== OPEN_DATED_KEY ? <span className="text-[color:var(--color-ink-soft)]">{f.helpTh}</span> : null}
      {notInEffectLine ? <span className="text-[color:var(--color-ink-soft)]">{notInEffectLine}</span> : null}
      <Note k={f.key} />
      <span className="text-[color:var(--color-muted)]">
        {source}
        {isEvent && unitField && !unitField.masked && f.hasOwn ? ` · ทั้งร้าน: ${formatFieldValue(unitField, unitField.value)}` : ""}
        {!isEvent && f.differsFromTemplate && !f.masked ? ` · แม่แบบ: ${formatFieldValue(f, f.templateValue)}` : ""}
      </span>
      {!f.editable && f.lockedReasonTh ? (
        <span data-testid="ticket-settings-locked" className="text-[color:var(--color-ink-soft)]">
          {`🔒 ${f.lockedReasonTh}`}
        </span>
      ) : null}
    </div>
  );
}

/** ค่าชนิดตาราง: รายการของออบเจกต์ ⇒ ตาราง (ภาพ: ประเภทตั๋ว) · ออบเจกต์ ⇒ แถว ป้าย/ค่า (ภาพ: โควตาช่องทาง · ข้อความ) · อื่น ⇒ ข้อความสรุปของฟอร์มกลาง */
function TableValue({ f, text }: { f: SettingsField; text: string }) {
  const spec = f.tableSpec;
  const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  const cols = spec?.item?.kind === "object" ? spec.item.fields : undefined;
  if (cols && Array.isArray(f.value) && f.value.length > 0) {
    const entries = Object.entries(cols) as [string, TableCellSpecTh][];
    return (
      <div data-testid="ticket-settings-value" className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-0 text-sm">
          <thead>
            <tr className="bg-[color:var(--color-surface-2)] text-left text-[color:var(--color-ink-soft)]">
              {entries.map(([k, cs]) => (
                <th key={k} className="px-2 py-1.5 font-medium">{cs.labelTh}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {f.value.map((row, i) => (
              <tr key={i} className="border-b border-[color:var(--color-line)] last:border-b-0">
                {entries.map(([k, cs]) => (
                  <td key={k} className="px-2 py-1.5 break-words">{isRec(row) && row[k] !== undefined ? formatCell(cs, row[k]) : "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (spec?.fields && isRec(f.value)) {
    const v = f.value;
    return (
      <ul data-testid="ticket-settings-value" className="flex min-w-0 flex-col">
        {(Object.entries(spec.fields) as [string, TableCellSpecTh][]).filter(([k]) => Object.prototype.hasOwnProperty.call(v, k)).map(([k, cs]) => (
          <li key={k} className="flex min-w-0 items-start justify-between gap-3 border-b border-[color:var(--color-line)] py-1.5 last:border-b-0">
            <span className="min-w-0 text-[color:var(--color-ink-soft)]">{cs.labelTh}</span>
            <span className={`min-w-0 text-right ${v[k] === null ? "text-[color:var(--color-muted)]" : "font-medium text-[color:var(--color-ink)]"}`}>{formatCell(cs, v[k])}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <span data-testid="ticket-settings-value" className="break-words text-base text-[color:var(--color-ink)]">
      {text}
    </span>
  );
}
