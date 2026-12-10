"use client";
// TRIPS L1.2 b2 ▸ แผงของตัวสร้างผัง (ภาพ 09 · 09b B3 B5 B10 · B8 ข้อผิดตรวจผัง)
//   แถบซ้าย (ลากมาวาง · พื้นที่ไม่ขาย · ดาดฟ้า) · แผงเคบิน (รหัส · ประเภท · ดาดฟ้า · เตียง · แบบเตียง · ขายแยกเตียง) · แผงดาดฟ้า · แผงพื้นที่ไม่ขาย
//   กล่อง "ตรวจก่อนเผยแพร่" (checklist ของ VM + ข้อผิดตรวจผังของบริการ · ป้าย "บันทึกไม่ได้"/"เผยแพร่ไม่ได้") · เลือกแม่แบบเรือใหม่ (applyTemplate) · โหมด "รายการเคบิน"
//   🔴 แสดงผล + ส่งเหตุการณ์ขึ้นไปเท่านั้น (สถานะ/บันทึกอยู่ที่ DeckPlanBuilder)
import { useId, useState, type PointerEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { BED_KINDS, BED_TYPES, berthsOf, cabinsOf, minCanvas, type Area, type BedKind, type BedType, type DBerth, type DCabin, type DDeck, type Doc, type I18n } from "./DeckPlanDoc";
import { codeRange } from "./DeckPlanParts";
import { BTN, BTN_DANGER, BTN_PRIMARY, BTN_SM, Icon, Tag, baht, isRec, useName } from "./VesselParts";

export type TypeVM = { id: string; code: string; vesselId: string | null; status: string; name: unknown; basePriceMinor: number | null; currency: string | null };
export type Issue = { no: number; code: string; level: "save" | "publish" | "warn"; refs: string[]; codes: string[]; message?: string };

export const PANEL = "flex min-w-0 flex-col rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-5 py-5";
const ROW = "flex min-w-0 items-center justify-between gap-3 border-t border-[color:var(--color-line)] py-2.5";
const LBL = "shrink-0 text-[13px] text-[color:var(--color-muted)]";
const FIELD = "input min-h-11 w-full min-w-0 rounded-xl px-3 text-sm font-bold";
const SELECT = "min-h-11 w-full min-w-0 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm font-bold text-[color:var(--color-ink)] disabled:text-[color:var(--color-muted)]";

export function Toggle({ on, onChange, disabled, label, testid }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string; testid?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      data-testid={testid}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)]" : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]"}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-[color:var(--color-surface)] shadow transition-transform ${on ? "translate-x-[21px]" : "translate-x-[1px]"}`} />
    </button>
  );
}

function Row({ label, children, htmlFor, stack = false }: { label: string; children: ReactNode; htmlFor?: string; stack?: boolean }) {
  // stack = ช่องเลือกเต็มความกว้างใต้ป้าย (แผงแคบที่ 1440 · ข้อความในช่องไม่ถูกตัด)
  const lbl = htmlFor ? (
    <label htmlFor={htmlFor} className={LBL}>
      {label}
    </label>
  ) : (
    <span className={LBL}>{label}</span>
  );
  if (stack)
    return (
      <div className="flex min-w-0 flex-col gap-1.5 border-t border-[color:var(--color-line)] py-2.5">
        {lbl}
        <div className="flex min-w-0">{children}</div>
      </div>
    );
  return (
    <div className={ROW}>
      {lbl}
      <div className="flex min-w-0 max-w-[62%] flex-1 justify-end">{children}</div>
    </div>
  );
}

/** ประเภทที่เลือกได้: ACTIVE ทั้งหมด + ตัวที่เคบินใช้อยู่ (แม้เลิกใช้แล้ว) */
export function typeOptions(types: readonly TypeVM[], current?: string) {
  return types.filter((x) => x.status === "ACTIVE" || x.id === current);
}

// ═══════════════ แถบซ้าย ═══════════════
export type PaletteKind = { kind: "cabin"; typeId: string } | { kind: "area" };
export function Sidebar({
  doc,
  deckRef,
  types,
  editable,
  draw,
  newTypeHref,
  onDeck,
  onAddDeck,
  onPaletteDown,
  onPaletteKey,
}: {
  doc: Doc;
  deckRef: string | null;
  types: TypeVM[];
  editable: boolean;
  draw: boolean;
  newTypeHref: string;
  onDeck: (ref: string) => void;
  onAddDeck: () => void;
  onPaletteDown: (p: PaletteKind, e: PointerEvent<HTMLElement>) => void;
  onPaletteKey: (p: PaletteKind) => void;
}) {
  const t = useTranslations("trips.vessels.builder");
  const nm = useName();
  const active = types.filter((x) => x.status === "ACTIVE");
  const item = "flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3.5 py-2.5 text-left hover:bg-[color:var(--color-surface-2)]";
  const pal = (p: PaletteKind, children: ReactNode, testid: string, key: string) => (
    <button
      key={key}
      type="button"
      data-testid={testid}
      onPointerDown={(e) => {
        if (e.button === 0) onPaletteDown(p, e);
      }}
      onClick={(e) => {
        if (e.detail === 0) onPaletteKey(p); // แป้นพิมพ์ (Enter/Space) = วางในช่องว่างแรก · เมาส์/นิ้วจัดการใน pointer
      }}
      className={`${item} cursor-grab touch-none active:cursor-grabbing`}
    >
      {children}
    </button>
  );
  return (
    <div data-testid="trips-builder-sidebar" className="flex min-w-0 flex-col gap-5">
      {editable && draw ? (
        <section className="flex min-w-0 flex-col gap-2.5">
          <h3 className="text-[13px] font-bold text-[color:var(--color-ink)]">{t("palette")}</h3>
          <div className="grid min-w-0 gap-2.5 @max-[560px]:grid-cols-2 @min-[561px]:@max-[999px]:grid-cols-3">
            {active.map((x) =>
              pal(
                { kind: "cabin", typeId: x.id },
                <>
                  <span className="inline-flex h-7 min-w-9 shrink-0 items-center justify-center rounded-md border border-[color:var(--color-ink)] px-1 text-[11px] font-bold">{x.code}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm text-[color:var(--color-ink)]">{nm(x.name, x.code)}</span>
                    <span className="truncate text-[12px] text-[color:var(--color-muted)]">{x.vesselId ? t("typeOwn") : t("typeShared")}{x.basePriceMinor !== null ? ` · ${baht(x.basePriceMinor)}` : ""}</span>
                  </span>
                </>,
                "trips-builder-palette-cabin",
                x.id,
              ),
            )}
            <a href={newTypeHref} className={item}>
              <span className="inline-flex h-7 min-w-9 shrink-0 items-center justify-center rounded-md border border-[color:var(--color-ink)]">
                <Icon name="plus" className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm text-[color:var(--color-ink)]">{t("newType")}</span>
            </a>
          </div>
          <h3 className="mt-2 text-[13px] font-bold text-[color:var(--color-ink)]">{t("areasHead")}</h3>
          {pal(
            { kind: "area" },
            <>
              <span className="h-7 w-9 shrink-0 rounded-md border border-dashed border-[color:var(--color-line)]" style={{ backgroundImage: "repeating-linear-gradient(135deg, var(--color-surface-2) 0 4px, var(--color-surface) 4px 8px)" }} />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm text-[color:var(--color-ink)]">{t("areaItem")}</span>
                <span className="text-[12px] text-[color:var(--color-muted)]">{t("areaItemSub")}</span>
              </span>
            </>,
            "trips-builder-palette-area",
            "area",
          )}
          <p className="text-[12px] text-[color:var(--color-muted)]">{t("paletteHint")}</p>
        </section>
      ) : null}
      <section className="flex min-w-0 flex-col gap-2.5">
        <h3 className="text-[13px] font-bold text-[color:var(--color-ink)]">{t("decks")}</h3>
        <div className="grid min-w-0 gap-2.5 @max-[560px]:grid-cols-2 @min-[561px]:@max-[999px]:grid-cols-3">
          {doc.decks.map((d) => {
            const on = d.ref === deckRef;
            const n = doc.cabins.filter((c) => c.deck === d.ref).length;
            return (
              <button
                key={d.uid}
                type="button"
                data-testid="trips-builder-deck"
                data-deck={d.ref}
                aria-pressed={on}
                onClick={() => onDeck(d.ref)}
                className={`flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl px-3.5 py-2 text-left ${on ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)] hover:bg-[color:var(--color-surface-2)]"}`}
              >
                <Icon name="ship" />
                <span className="flex min-w-0 flex-col">
                  <span className={`truncate text-sm text-[color:var(--color-ink)] ${on ? "font-bold" : ""}`}>{nm(d.name, "—")}</span>
                  <span className="text-[12px] text-[color:var(--color-muted)]">{t("cabinsN", { n })}</span>
                </span>
              </button>
            );
          })}
          {editable ? (
            <button type="button" data-testid="trips-builder-add-deck" onClick={onAddDeck} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-[color:var(--color-line)] px-3.5 py-2 text-left text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)]">
              <Icon name="plus" /> {t("addDeck")}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

// ═══════════════ แผงเคบิน ═══════════════
export function CabinPanel({
  doc,
  cabin,
  types,
  editable,
  isNew,
  verNo,
  profile,
  onPatch,
  onBerthCount,
  onBerth,
  onAddBerth,
  onRemoveBerth,
  onDuplicate,
  onDelete,
}: {
  doc: Doc;
  cabin: DCabin;
  types: TypeVM[];
  editable: boolean;
  isNew: boolean;
  verNo: number | null;
  profile: { ensuite: boolean; features: unknown; internalNote?: string | null } | null;
  onPatch: (p: Partial<DCabin>, what: "code" | "type" | "deck" | "bed" | "sell") => void;
  onBerthCount: (n: number) => void;
  onBerth: (ref: string, p: Partial<DBerth>) => void;
  onAddBerth: () => void;
  onRemoveBerth: (ref: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("trips.vessels.builder");
  const tv = useTranslations("trips.vessels");
  const nm = useName();
  const id = useId();
  const bs = berthsOf(doc, cabin.ref);
  const ty = types.find((x) => x.id === cabin.cabinTypeId);
  const opts = typeOptions(types, cabin.cabinTypeId);
  const feat: Record<string, unknown> = profile && isRec(profile.features) ? profile.features : {};
  return (
    <section data-testid="trips-builder-cabin-panel" data-cabin={cabin.code} className={PANEL}>
      <div className="flex items-center justify-between gap-2 pb-3">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{t("cabinTitle", { code: cabin.code || "—" })}</h3>
        {isNew ? <Tag tone="blue">{verNo ? t("newIn", { v: verNo }) : t("new")}</Tag> : null}
      </div>
      <Row label={t("code")} htmlFor={`${id}-code`}>
        {editable ? (
          <input id={`${id}-code`} data-testid="trips-builder-code" maxLength={16} value={cabin.code} onChange={(e) => onPatch({ code: e.target.value.toUpperCase() }, "code")} className={`${FIELD} max-w-[120px]`} />
        ) : (
          <b className="text-sm">{cabin.code}</b>
        )}
      </Row>
      <Row stack={editable} label={t("type")} htmlFor={`${id}-type`}>
        {editable ? (
          <select id={`${id}-type`} data-testid="trips-builder-type" value={cabin.cabinTypeId} onChange={(e) => onPatch({ cabinTypeId: e.target.value }, "type")} className={SELECT}>
            {!ty ? <option value={cabin.cabinTypeId}>{tv("plan.unknownType")}</option> : null}
            {opts.map((x) => (
              <option key={x.id} value={x.id}>
                {nm(x.name, x.code)}
                {x.status !== "ACTIVE" ? ` (${t("retiredType")})` : ""}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm">{ty ? nm(ty.name, ty.code) : tv("plan.unknownType")}</span>
        )}
      </Row>
      <Row stack={editable} label={t("deck")} htmlFor={`${id}-deck`}>
        {editable ? (
          <select id={`${id}-deck`} data-testid="trips-builder-cabin-deck" value={cabin.deck} onChange={(e) => onPatch({ deck: e.target.value }, "deck")} className={SELECT}>
            {doc.decks.map((d) => (
              <option key={d.ref} value={d.ref}>
                {nm(d.name, "—")}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm">{nm(doc.decks.find((d) => d.ref === cabin.deck)?.name, "—")}</span>
        )}
      </Row>
      <Row label={t("berthCount")}>
        {editable ? (
          <span className="inline-flex items-center rounded-xl border border-[color:var(--color-line)]">
            <button type="button" data-testid="trips-builder-berth-minus" aria-label={t("berthMinus")} disabled={bs.length === 0} onClick={() => onBerthCount(bs.length - 1)} className="inline-flex h-11 w-11 items-center justify-center text-lg disabled:text-[color:var(--color-muted)]">
              −
            </button>
            <b data-testid="trips-builder-berth-n" className="min-w-6 text-center text-sm">
              {bs.length}
            </b>
            <button type="button" data-testid="trips-builder-berth-plus" aria-label={t("berthPlus")} disabled={bs.length >= 99} onClick={() => onBerthCount(bs.length + 1)} className="inline-flex h-11 w-11 items-center justify-center text-lg">
              +
            </button>
          </span>
        ) : (
          <b className="text-sm">{bs.length}</b>
        )}
      </Row>
      <Row stack={editable} label={t("bedType")} htmlFor={`${id}-bed`}>
        {editable ? (
          <select id={`${id}-bed`} data-testid="trips-builder-bed" value={cabin.bedType} onChange={(e) => onPatch({ bedType: e.target.value as BedType }, "bed")} className={SELECT}>
            {BED_TYPES.map((b) => (
              <option key={b} value={b}>
                {tv(`bed.${b}`)}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm">{tv(`bed.${cabin.bedType}`)}</span>
        )}
      </Row>
      <Row label={t("sellPerBerth")}>
        <span className="flex items-center gap-2">
          <Toggle testid="trips-builder-sell" on={cabin.sellPerBerth} disabled={!editable || (cabin.bedType === "DOUBLE" && !cabin.sellPerBerth)} onChange={(v) => onPatch({ sellPerBerth: v }, "sell")} label={t("sellPerBerth")} />
          <span className="text-[12px] text-[color:var(--color-muted)]">{cabin.bedType === "DOUBLE" ? t("sellDoubleNo") : cabin.sellPerBerth ? t("sellOn") : t("sellOff")}</span>
        </span>
      </Row>
      <div className="flex flex-col gap-2 border-t border-[color:var(--color-line)] py-3">
        <span className={LBL}>{t("berthsOf", { code: cabin.code || "—" })}</span>
        {bs.length ? (
          <ul className="flex flex-col gap-2">
            {bs.map((b) => (
              <li key={b.uid} data-testid="trips-builder-berth" data-code={b.code} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-xl border border-[color:var(--color-line)] px-2.5 py-2">
                <b className="min-w-6 text-sm">{b.code}</b>
                {editable ? (
                  <select aria-label={t("berthKind", { code: b.code })} data-testid="trips-builder-berth-kind" value={b.bedKind} onChange={(e) => onBerth(b.ref, { bedKind: e.target.value as BedKind })} className="min-h-9 min-w-0 flex-1 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-2 text-[13px]">
                    {BED_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {tv(`berth.${k}`)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="flex-1 text-[13px]">{tv(`berth.${b.bedKind}`)}</span>
                )}
                {editable ? (
                  <button type="button" data-testid="trips-builder-berth-remove" aria-label={t("removeBerth", { code: b.code })} onClick={() => onRemoveBerth(b.ref)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--color-danger)] hover:bg-[color:var(--color-surface-2)]">
                    <Icon name="x" />
                  </button>
                ) : (
                  <span />
                )}
                <span className="col-start-2 col-end-4 flex items-center gap-1.5 text-[12px] text-[color:var(--color-muted)]">
                  <Toggle testid="trips-builder-berth-sellable" on={b.sellable} disabled={!editable} onChange={(v) => onBerth(b.ref, { sellable: v })} label={t("sellable", { code: b.code })} />
                  {b.sellable ? t("sellableOn") : t("sellableOff")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] font-bold text-[color:var(--color-danger)]">{t("noBerthsLong")}</p>
        )}
        {editable ? (
          <button type="button" data-testid="trips-builder-add-berth" onClick={onAddBerth} className={`${BTN_SM} self-start`}>
            <Icon name="plus" /> {t("addBerth")}
          </button>
        ) : null}
      </div>
      {profile ? (
        <div className="flex flex-col gap-1 border-t border-[color:var(--color-line)] py-3 text-[13px]">
          <span className="flex justify-between gap-2">
            <span className="text-[color:var(--color-muted)]">{t("ensuite")}</span>
            <span>{profile.ensuite ? t("yes") : t("no")}</span>
          </span>
          {typeof feat.windowKind === "string" || typeof feat.sizeSqm === "number" ? (
            <span className="flex justify-between gap-2">
              <span className="text-[color:var(--color-muted)]">{t("window")}</span>
              <span>{[typeof feat.windowKind === "string" ? feat.windowKind : null, typeof feat.sizeSqm === "number" ? t("sqm", { n: feat.sizeSqm }) : null].filter(Boolean).join(" · ")}</span>
            </span>
          ) : null}
          {profile.internalNote ? (
            <span className="flex justify-between gap-2">
              <span className="shrink-0 text-[color:var(--color-muted)]">{t("internalNote")}</span>
              <span className="text-right">{profile.internalNote}</span>
            </span>
          ) : null}
        </div>
      ) : null}
      <p className="flex items-start gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5 text-[12px] text-[color:var(--color-ink-soft)]">
        <Icon name="image" /> {t("profileNote")}
      </p>
      {editable ? (
        <div className="grid grid-cols-2 gap-2 pt-3">
          <button type="button" data-testid="trips-builder-duplicate" onClick={onDuplicate} className={BTN}>
            {t("duplicate")}
          </button>
          <button type="button" data-testid="trips-builder-delete" onClick={onDelete} className={BTN_DANGER}>
            {t("deleteCabin")}
          </button>
        </div>
      ) : null}
    </section>
  );
}

// ═══════════════ แผงดาดฟ้า (B10) ═══════════════
function Stepper({ value, min, max, onChange, label, testid }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; testid: string }) {
  return (
    <span className="inline-flex items-center rounded-xl border border-[color:var(--color-line)]" data-testid={testid}>
      <button type="button" aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(value - 1)} className="inline-flex h-10 w-10 items-center justify-center disabled:text-[color:var(--color-muted)]">
        −
      </button>
      <b className="min-w-7 text-center text-sm">{value}</b>
      <button type="button" aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(value + 1)} className="inline-flex h-10 w-10 items-center justify-center disabled:text-[color:var(--color-muted)]">
        +
      </button>
    </span>
  );
}
export function DeckPanel({
  doc,
  deck,
  editable,
  onName,
  onMove,
  onCanvas,
  onToGrid,
  onDelete,
}: {
  doc: Doc;
  deck: DDeck;
  editable: boolean;
  onName: (n: I18n) => void;
  onMove: (dir: -1 | 1) => void;
  onCanvas: (c: { cols: number; rows: number }) => void;
  onToGrid: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("trips.vessels.builder");
  const nm = useName();
  const id = useId();
  const i = doc.decks.findIndex((d) => d.ref === deck.ref);
  const cabins = cabinsOf(doc, deck.ref);
  const min = minCanvas(doc, deck.ref);
  return (
    <section data-testid="trips-builder-deck-panel" className={PANEL}>
      <h3 className="pb-3 text-base font-bold text-[color:var(--color-ink)]">{t("deckTitle")}</h3>
      <Row label={t("deckName")} htmlFor={`${id}-th`}>
        {editable ? <input id={`${id}-th`} data-testid="trips-builder-deck-name" maxLength={80} value={deck.name.th} onChange={(e) => onName({ ...deck.name, th: e.target.value })} className={FIELD} /> : <b className="text-sm">{nm(deck.name, "—")}</b>}
      </Row>
      {editable ? (
        <Row label={t("deckNameEn")} htmlFor={`${id}-en`}>
          <input id={`${id}-en`} data-testid="trips-builder-deck-name-en" maxLength={80} value={deck.name.en} onChange={(e) => onName({ ...deck.name, en: e.target.value })} className={FIELD} />
        </Row>
      ) : null}
      <Row label={t("deckOrder")}>
        <span className="flex items-center gap-2">
          {editable ? (
            <>
              <button type="button" data-testid="trips-builder-deck-up" disabled={i <= 0} onClick={() => onMove(-1)} className={BTN_SM}>
                {t("up")}
              </button>
              <button type="button" data-testid="trips-builder-deck-down" disabled={i >= doc.decks.length - 1} onClick={() => onMove(1)} className={BTN_SM}>
                {t("down")}
              </button>
            </>
          ) : null}
          <span className="text-[13px] text-[color:var(--color-muted)]">
            {i + 1} / {doc.decks.length}
          </span>
        </span>
      </Row>
      {deck.canvas.mode === "GRID" ? (
        <>
          <Row label={t("gridCols")}>{editable ? <Stepper testid="trips-builder-cols" label={t("gridCols")} value={deck.canvas.cols} min={Math.max(1, min.cols)} max={40} onChange={(n) => onCanvas({ cols: n, rows: deck.canvas.rows })} /> : <span className="text-sm">{deck.canvas.cols}</span>}</Row>
          <Row label={t("gridRows")}>{editable ? <Stepper testid="trips-builder-rows" label={t("gridRows")} value={deck.canvas.rows} min={Math.max(1, min.rows)} max={40} onChange={(n) => onCanvas({ cols: deck.canvas.cols, rows: n })} /> : <span className="text-sm">{deck.canvas.rows}</span>}</Row>
        </>
      ) : null}
      <Row label={t("planImage")}>
        <span className="text-right text-[13px] text-[color:var(--color-ink-soft)]">{deck.canvas.mode === "IMAGE" ? t("imageMode") : deck.canvas.mode === "LIST" ? t("listDeck") : t("noImage")}</span>
      </Row>
      {editable && deck.canvas.mode === "LIST" ? (
        <button type="button" data-testid="trips-builder-to-grid" onClick={onToGrid} className={`${BTN} mt-2`}>
          {t("toGrid")}
        </button>
      ) : null}
      {editable ? (
        <div className="flex flex-col gap-1.5 pt-3">
          <button type="button" data-testid="trips-builder-deck-delete" disabled={cabins.length > 0} onClick={onDelete} className={BTN_DANGER}>
            <Icon name="x" /> {t("deleteDeck")}
          </button>
          {cabins.length ? <span className="text-[12px] text-[color:var(--color-muted)]">{t("deleteDeckNo", { codes: cabins.map((c) => c.code).join(" ") })}</span> : null}
        </div>
      ) : null}
    </section>
  );
}

export function AreaPanel({ area, editable, onLabel, onDuplicate, onDelete }: { area: Area; editable: boolean; onLabel: (l: I18n) => void; onDuplicate: () => void; onDelete: () => void }) {
  const t = useTranslations("trips.vessels.builder");
  const nm = useName();
  const id = useId();
  return (
    <section data-testid="trips-builder-area-panel" className={PANEL}>
      <div className="flex items-center justify-between gap-2 pb-3">
        <h3 className="min-w-0 truncate text-base font-bold text-[color:var(--color-ink)]">{t("areaTitle", { name: nm(area.label, "—") })}</h3>
        <Tag tone="muted">{t("notForSale")}</Tag>
      </div>
      <Row label={t("areaName")} htmlFor={`${id}-th`}>
        {editable ? <input id={`${id}-th`} data-testid="trips-builder-area-name" maxLength={80} value={area.label.th} onChange={(e) => onLabel({ ...area.label, th: e.target.value })} className={FIELD} /> : <b className="text-sm">{area.label.th}</b>}
      </Row>
      <Row label={t("areaNameEn")} htmlFor={`${id}-en`}>
        {editable ? <input id={`${id}-en`} data-testid="trips-builder-area-name-en" maxLength={80} value={area.label.en} onChange={(e) => onLabel({ ...area.label, en: e.target.value })} className={FIELD} /> : <b className="text-sm">{area.label.en}</b>}
      </Row>
      <Row label={t("areaSize")}>
        <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("areaSizeV", { w: area.layout.w, h: area.layout.h })}</span>
      </Row>
      {editable ? (
        <div className="grid grid-cols-2 gap-2 pt-3">
          <button type="button" data-testid="trips-builder-area-duplicate" onClick={onDuplicate} className={BTN}>
            {t("duplicate")}
          </button>
          <button type="button" data-testid="trips-builder-area-delete" onClick={onDelete} className={BTN_DANGER}>
            {t("deleteArea")}
          </button>
        </div>
      ) : null}
      <p className="mt-3 flex items-start gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2.5 text-[12px] text-[color:var(--color-ink-soft)]">
        <Icon name="arrow" /> {t("areaTip")}
      </p>
    </section>
  );
}

// ═══════════════ ตรวจก่อนเผยแพร่ ═══════════════
export function Checklist({
  issues,
  checks,
  canPublish,
  publishLabel,
  publishDisabled,
  onPublish,
  onPick,
  labelOf,
}: {
  issues: Issue[];
  checks: { ok: boolean | null; text: string; sub?: string }[];
  canPublish: boolean;
  publishLabel: string | null;
  publishDisabled: boolean;
  onPublish: () => void;
  onPick: (ref: string) => void;
  labelOf: (i: Issue) => { title: string; detail: string };
}) {
  const t = useTranslations("trips.vessels.builder");
  const errs = issues.filter((i) => i.level !== "warn");
  return (
    <section data-testid="trips-builder-checklist" data-issues={errs.length} className={PANEL}>
      <div className="flex items-center justify-between gap-2 pb-3">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{t("checkTitle")}</h3>
        {errs.length ? <Tag tone="red">{t("issuesN", { n: errs.length })}</Tag> : null}
      </div>
      {issues.length ? (
        <ol className="flex flex-col">
          {issues.map((i) => {
            const l = labelOf(i);
            return (
              <li key={`${i.code}-${i.no}`} data-testid="trips-builder-issue" data-code={i.code} data-level={i.level} className="flex items-start gap-3 border-t border-[color:var(--color-line)] py-3">
                <span className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-[12px] font-bold ${i.level === "warn" ? "border border-[color:var(--color-line)] text-[color:var(--color-muted)]" : "bg-[color:var(--color-danger)] text-white"}`}>{i.level === "warn" ? "!" : i.no}</span>
                <button type="button" disabled={!i.refs.length} onClick={() => i.refs[0] && onPick(i.refs[0])} className="flex min-w-0 flex-1 flex-col text-left disabled:cursor-default">
                  <b className={`text-sm ${i.level === "warn" ? "text-[color:var(--color-ink)]" : "text-[color:var(--color-danger)]"}`}>{l.title}</b>
                  <span className="text-[12px] text-[color:var(--color-ink-soft)]">{l.detail}</span>
                </button>
                <span className="shrink-0">{i.level === "save" ? <Tag tone="red">{t("cantSave")}</Tag> : i.level === "publish" ? <Tag tone="muted">{t("cantPublish")}</Tag> : <Tag tone="muted">{t("notBlocking")}</Tag>}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <ul className="flex flex-col">
        {checks.map((c, k) => (
          <li key={k} data-testid="trips-builder-check" data-ok={c.ok === null ? "na" : c.ok ? "1" : "0"} className="flex items-start gap-3 border-t border-[color:var(--color-line)] py-3 text-sm">
            <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${c.ok ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : c.ok === null ? "border border-[color:var(--color-line)]" : "border-[1.5px] border-[color:var(--color-danger)] text-[color:var(--color-danger)]"}`}>{c.ok ? <Icon name="check" className="h-3.5 w-3.5" /> : c.ok === false ? <Icon name="x" className="h-3.5 w-3.5" /> : null}</span>
            <span className="flex min-w-0 flex-col">
              <span className={c.ok === false ? "font-bold text-[color:var(--color-danger)]" : "text-[color:var(--color-ink-soft)]"}>{c.text}</span>
              {c.sub ? <span className="text-[12px] text-[color:var(--color-muted)]">{c.sub}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {canPublish && publishLabel ? (
        <button type="button" data-testid="trips-builder-open-publish" disabled={publishDisabled} onClick={onPublish} className={`${BTN_PRIMARY} mt-3 min-h-12`}>
          {publishLabel}
        </button>
      ) : null}
    </section>
  );
}

// ═══════════════ เรือใหม่ผังว่าง: แม่แบบ (B5) ═══════════════
export function TemplatePicker({ vesselName, maxGuests, types, busy, onApply, onBlank, err }: { vesselName: string; maxGuests: number; types: TypeVM[]; busy: boolean; onApply: (n: 6 | 8 | 10 | 12, typeId: string | null) => void; onBlank: () => void; err: ReactNode }) {
  const t = useTranslations("trips.vessels.builder");
  const nm = useName();
  const active = types.filter((x) => x.status === "ACTIVE");
  const [n, setN] = useState<6 | 8 | 10 | 12>(maxGuests >= 16 ? 8 : 6);
  const [typeId, setTypeId] = useState<string>(active.find((x) => x.code === "STD")?.id ?? active[0]?.id ?? "");
  const id = useId();
  return (
    <section data-testid="trips-builder-templates" className="flex min-w-0 flex-col gap-5 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-[color:var(--color-ink)]">{t("tplTitle", { name: vesselName })}</h2>
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("tplMax", { n: maxGuests })}</span>
      </div>
      <div role="radiogroup" aria-label={t("tplAria")} className="grid min-w-0 gap-3 @min-[700px]:grid-cols-4 @max-[699px]:grid-cols-2">
        {([6, 8, 10, 12] as const).map((k) => {
          const on = k === n;
          const over = k * 2 > maxGuests;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              data-testid="trips-builder-tpl"
              data-n={k}
              onClick={() => setN(k)}
              className={`flex min-w-0 flex-col items-stretch gap-2.5 rounded-xl p-4 text-left ${on ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)] hover:bg-[color:var(--color-surface-2)]"}`}
            >
              <span className="flex w-full items-center justify-between">
                <b className="text-base text-[color:var(--color-ink)]">{t("tplN", { n: k })}</b>
                <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"}`}>{on ? <span className="h-2.5 w-2.5 rounded-full bg-[color:var(--color-ink)]" /> : null}</span>
              </span>
              <span aria-hidden="true" className="grid w-full gap-1 rounded-l-md border border-[color:var(--color-ink)] p-1.5 pr-5" style={{ gridTemplateColumns: `repeat(${Math.ceil(k / 2)}, minmax(0,1fr))`, borderRadius: "6px 40px 40px 6px / 6px 50% 50% 6px" }}>
                {Array.from({ length: k }, (_, i) => (
                  <span key={i} className="h-3 rounded-sm border border-[color:var(--color-ink)]" />
                ))}
              </span>
              <span className="text-[13px] text-[color:var(--color-ink)]">{t("tplMeta", { b: k * 2, last: k })}</span>
              <span className={`text-[12px] ${over ? "font-bold text-[color:var(--color-danger)]" : "text-[color:var(--color-muted)]"}`}>{over ? t("tplOver", { n: maxGuests }) : t("tplOk", { n: maxGuests })}</span>
            </button>
          );
        })}
      </div>
      <div className="grid min-w-0 gap-4 @min-[700px]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-type`} className="text-sm font-bold text-[color:var(--color-ink)]">
            {t("tplType")}
          </label>
          <select id={`${id}-type`} data-testid="trips-builder-tpl-type" value={typeId} onChange={(e) => setTypeId(e.target.value)} className={SELECT}>
            {active.map((x) => (
              <option key={x.id} value={x.id}>
                {nm(x.name, x.code)} · {x.vesselId ? t("typeOwn") : t("typeShared")}
              </option>
            ))}
            {!active.some((x) => x.vesselId) ? <option value="">{t("tplTypeAuto")}</option> : null}
          </select>
          <span className="text-[12px] text-[color:var(--color-muted)]">{t("tplTypeHint")}</span>
        </div>
        <p className="flex items-start gap-2 self-start rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-[13px] text-[color:var(--color-ink-soft)]">
          <Icon name="ship" />
          <span className="flex flex-col gap-0.5">
            <b className="text-[color:var(--color-ink)]">{t("tplGives", { n, b: n * 2, last: n })}</b>
            <span>{t("tplGivesSub")}</span>
          </span>
        </p>
      </div>
      {err}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("or")}</span>
        <button type="button" data-testid="trips-builder-blank" disabled={busy} onClick={onBlank} className={BTN}>
          {t("blank")}
        </button>
        <button type="button" data-testid="trips-builder-tpl-apply" disabled={busy} onClick={() => onApply(n, typeId || null)} className={`${BTN_PRIMARY} min-h-12 px-5`}>
          {busy ? t("working") : t("tplApply", { n })}
        </button>
      </div>
    </section>
  );
}

// ═══════════════ โหมด "รายการเคบิน" (B3) ═══════════════
const TH = "whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-bold text-[color:var(--color-muted)]";
const TD = "px-3 py-3 align-middle text-sm text-[color:var(--color-ink)]";
export function ListMode({
  doc,
  types,
  editable,
  sel,
  newRefs,
  badges,
  title,
  sub,
  onSelect,
  onType,
  onAdd,
  onDuplicate,
  onDelete,
  onBerth,
  onAddBerth,
}: {
  doc: Doc;
  types: TypeVM[];
  editable: boolean;
  sel: string | null;
  newRefs: Set<string>;
  badges: Map<string, number[]>;
  title: string;
  sub: string | null;
  onSelect: (ref: string) => void;
  onType: (ref: string, typeId: string) => void;
  onAdd: (deckRef: string) => void;
  onDuplicate: (ref: string) => void;
  onDelete: (ref: string) => void;
  onBerth: (ref: string, p: Partial<DBerth>) => void;
  onAddBerth: (cabinRef: string) => void;
}) {
  const t = useTranslations("trips.vessels.builder");
  const tv = useTranslations("trips.vessels");
  const nm = useName();
  const tmap = new Map(types.map((x) => [x.id, x]));
  return (
    <section data-testid="trips-builder-list" className="min-w-0 overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{title}</h3>
        <span className="flex items-center gap-3">
          {sub ? <span className="text-[13px] text-[color:var(--color-muted)]">{sub}</span> : null}
          {editable && doc.decks[0] ? (
            <button type="button" data-testid="trips-builder-list-add" onClick={() => onAdd(doc.decks[0]!.ref)} className={BTN_SM}>
              <Icon name="plus" /> {t("addCabin")}
            </button>
          ) : null}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead className="bg-[color:var(--color-surface-2)]">
            <tr>
              <th className={TH}>{t("thCode")}</th>
              <th className={TH}>{t("type")}</th>
              <th className={TH}>{t("bedType")}</th>
              <th className={TH}>{t("thBerths")}</th>
              <th className={TH}>{t("sellPerBerth")}</th>
              <th className={TH}>
                <span className="sr-only">{t("thActions")}</span>
              </th>
            </tr>
          </thead>
          {doc.decks.map((d) => {
            const cs = cabinsOf(doc, d.ref);
            const nb = cs.reduce((n, c) => n + berthsOf(doc, c.ref).length, 0);
            const areas = d.areas.map((a) => nm(a.label, a.key));
            return (
              <tbody key={d.ref} data-testid="trips-builder-list-deck">
                <tr className="border-t border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]">
                  <td colSpan={6} className="px-3 py-2.5 text-[13px]">
                    <b className="text-[color:var(--color-ink)]">
                      {nm(d.name, "—")} · {t("deckMeta", { c: cs.length, b: nb })}
                    </b>
                    {areas.length ? <span className="ml-3 text-[color:var(--color-muted)]">{t("areasLine", { list: areas.join(" · ") })}</span> : null}
                  </td>
                </tr>
                {cs.map((c) => {
                  const on = sel === c.ref;
                  const bs = berthsOf(doc, c.ref);
                  const ty = tmap.get(c.cabinTypeId);
                  const nums = badges.get(c.ref) ?? [];
                  return [
                    <tr
                      key={c.uid}
                      data-testid="trips-builder-list-row"
                      data-cabin={c.code}
                      aria-selected={on}
                      onClick={() => onSelect(c.ref)}
                      className={`cursor-pointer border-t border-[color:var(--color-line)] ${on ? "bg-[color:var(--color-accent-soft)] shadow-[inset_4px_0_0_var(--color-accent)]" : "hover:bg-[color:var(--color-surface-2)]"}`}
                    >
                      <td className={`${TD} font-bold`}>
                        <span className="flex flex-col items-start gap-1">
                          <span className="flex items-center gap-1.5">
                            {c.code || "—"}
                            {nums.map((n) => (
                              <span key={n} className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[color:var(--color-danger)] px-1 text-[11px] text-white">
                                {n}
                              </span>
                            ))}
                          </span>
                          {newRefs.has(c.ref) ? <Tag tone="blue">{t("new")}</Tag> : null}
                        </span>
                      </td>
                      <td className={TD} onClick={(e) => editable && e.stopPropagation()}>
                        {editable ? (
                          <select aria-label={t("typeOf", { code: c.code })} value={c.cabinTypeId} onChange={(e) => onType(c.ref, e.target.value)} className="min-h-10 max-w-[180px] rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-2 text-[13px] font-bold">
                            {!ty ? <option value={c.cabinTypeId}>{tv("plan.unknownType")}</option> : null}
                            {typeOptions(types, c.cabinTypeId).map((x) => (
                              <option key={x.id} value={x.id}>
                                {nm(x.name, x.code)}
                              </option>
                            ))}
                          </select>
                        ) : ty ? (
                          nm(ty.name, ty.code)
                        ) : (
                          tv("plan.unknownType")
                        )}
                      </td>
                      <td className={TD}>{tv(`bed.${c.bedType}`)}</td>
                      <td className={TD}>{bs.length}</td>
                      <td className={TD}>{c.sellPerBerth ? t("yes") : t("no")}</td>
                      <td className={`${TD} text-right`} onClick={(e) => e.stopPropagation()}>
                        {editable ? (
                          <span className="inline-flex gap-2">
                            <button type="button" aria-label={t("duplicateOf", { code: c.code })} onClick={() => onDuplicate(c.ref)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--color-line)]">
                              <Icon name="copy" />
                            </button>
                            <button type="button" aria-label={t("deleteOf", { code: c.code })} onClick={() => onDelete(c.ref)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--color-line)] text-[color:var(--color-danger)]">
                              <Icon name="x" />
                            </button>
                          </span>
                        ) : null}
                      </td>
                    </tr>,
                    on ? (
                      <tr key={`${c.uid}-b`} className="bg-[color:var(--color-accent-soft)] shadow-[inset_4px_0_0_var(--color-accent)]">
                        <td colSpan={6} className="px-3 pb-3">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] text-[color:var(--color-muted)]">{t("berthsOf", { code: c.code })}</span>
                            {bs.map((b) => (
                              <span key={b.uid} className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-2.5 py-1 text-[13px]">
                                <b>{b.code}</b> {tv(`berth.${b.bedKind}`)} · {b.sellable ? t("sellableOn") : t("sellableOff")}
                                <Toggle on={b.sellable} disabled={!editable} onChange={(v) => onBerth(b.ref, { sellable: v })} label={t("sellable", { code: b.code })} />
                              </span>
                            ))}
                            {editable ? (
                              <button type="button" onClick={() => onAddBerth(c.ref)} className={BTN_SM}>
                                <Icon name="plus" /> {t("addBerth")}
                              </button>
                            ) : null}
                          </span>
                        </td>
                      </tr>
                    ) : null,
                  ];
                })}
                {editable ? (
                  <tr className="border-t border-[color:var(--color-line)]">
                    <td colSpan={6} className="px-3 py-2">
                      <button type="button" data-testid="trips-builder-list-add-deck" onClick={() => onAdd(d.ref)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-[color:var(--color-accent)]">
                        <Icon name="plus" /> {t("addCabinIn", { deck: nm(d.name, "—") })}
                      </button>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            );
          })}
        </table>
      </div>
      <p className="border-t border-[color:var(--color-line)] px-5 py-3 text-[12px] text-[color:var(--color-muted)]">{t("listHint")}</p>
    </section>
  );
}

/** "C1–C8" ของรหัสเคบินที่ลงท้ายเลข */
export function cabinRange(codes: string[]): string {
  const m = codes.map((c) => c.match(/^(.*?)(\d+)$/));
  if (m.every((x) => x && x[1] === m[0]?.[1])) {
    const r = codeRange(m.map((x) => x![2]!));
    return r.includes("–") ? `${m[0]![1]}${r.replace("–", `–${m[0]![1]}`)}` : codes.join(" ");
  }
  return codes.join(" ");
}
