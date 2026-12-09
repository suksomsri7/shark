"use client";
// TRIPS T1.10d ▸ ประวัติการนำเข้า (ภาพ 07-import ฉาก A) + สถานะว่าง (07-import-states ฉาก F) + ดูอย่างเดียว (ฉาก L)
//   ตาราง → การ์ดบนจอเล็ก · ปุ่ม "ย้อน" ซ่อนเมื่อหมดเวลา/ไม่มีสิทธิ์ย้อนชนิดนั้น · ข้อมูลจาก loadTripImportVM (บริการตรวจสิทธิ์)
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { TripImportScreenVM } from "@/lib/modules/trips";
import { BTN_DG, BTN_PRI, BTN_SM, CARD, IMP_KINDS, INK2, LNK, MUT, Note, Pill, importBase, isImpKind, templateHref, useImpDates, type ImpKind, type PillTone } from "./ImportParts";
import ImportUndo, { type UndoAction, type UndoTarget } from "./ImportUndo";

type Item = TripImportScreenVM["items"][number];
const STATUS_TONE: Record<string, PillTone> = { DRAFT: "draft", APPLYING: "run", APPLIED: "ok", UNDOING: "run", UNDONE: "undone" };

export default function ImportHistory({ vm, unitSlug, undo }: { vm: TripImportScreenVM; unitSlug: string; undo: UndoAction | null }) {
  const t = useTranslations("trips.import");
  const D = useImpDates(vm.timezone);
  const base = importBase(unitSlug);
  const [undoing, setUndoing] = useState<UndoTarget | null>(null);
  const canNew = IMP_KINDS.some((k) => vm.caps.kinds[k]);
  const readonly = !canNew;
  const items = vm.items.filter((x) => isImpKind(x.kind));

  const header = (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-[1_1_320px]">
        <h2 className="text-[19px] font-bold leading-snug text-[color:var(--color-ink)] sm:text-[22px]">{t("title")}</h2>
        <p className={`mt-0.5 ${INK2}`}>{items.length ? t("lead", { days: vm.settings.undoDays }) : t("leadEmpty")}</p>
      </div>
      {canNew && items.length ? (
        <div className="flex w-full gap-2 sm:w-auto">
          <Link data-testid="trips-import-new" href={`${base}/new`} className={`${BTN_PRI} flex-1 sm:flex-none`}>
            {t("new")}
          </Link>
        </div>
      ) : null}
    </div>
  );

  return (
    <section data-testid="trips-import" data-readonly={readonly ? "true" : undefined} className="flex min-w-0 flex-col gap-[18px]">
      {header}
      {readonly ? <Note tone="plain">{t("readonly")}</Note> : null}
      {items.length === 0 ? (
        <div data-testid="trips-import-empty" className="flex min-w-0 flex-col items-center gap-4 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5 text-center sm:p-6">
          <div>
            <h3 className="text-base font-bold">{t("empty.title")}</h3>
            <p className={`mt-1 text-[13.5px] ${INK2}`}>{t("empty.body")}</p>
          </div>
          <div className="grid w-full min-w-0 grid-cols-1 gap-3 text-left md:grid-cols-3">
            {IMP_KINDS.map((k, i) => (
              <div key={k} className={CARD}>
                <span className={`text-xs ${INK2}`}>{i + 1}</span>
                <b className="text-sm">{t(`kind.${k}`)}</b>
                <span className={`text-[12.5px] ${MUT}`}>
                  {t(`kindHint.${k}`)} · {t("empty.rows", { n: k === "BOOKINGS" ? vm.settings.bookingsMaxRows : vm.settings.maxRows })}
                </span>
                <a data-testid={`trips-import-template-${k}`} href={templateHref(unitSlug, k)} download className={`${BTN_SM} mt-2 self-start`}>
                  {t("template", { kind: t(`kind.${k}`) })}
                </a>
              </div>
            ))}
          </div>
          {canNew ? (
            <Link data-testid="trips-import-new" href={`${base}/new`} className={BTN_PRI}>
              {t("empty.cta")}
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <Note tone="info" title={t("order.title")}>
            {t("order.body")}{" "}
            {IMP_KINDS.map((k, i) => (
              <span key={k}>
                <a data-testid={`trips-import-template-${k}`} href={templateHref(unitSlug, k)} download className={LNK}>
                  {t(`kind.${k}`)}
                </a>
                {i < IMP_KINDS.length - 1 ? " · " : ` ${t("order.csv")}`}
              </span>
            ))}
          </Note>
          <HistoryTable items={items} vm={vm} unitSlug={unitSlug} D={D} onUndo={undo ? setUndoing : null} />
        </>
      )}
      <p className={`text-xs ${MUT}`}>
        {t("purgeNote", { days: Math.max(vm.settings.undoDays, vm.settings.keepFileDays) })}
        <Link href={`/app/u/${unitSlug}/trips/settings?section=import`} className={LNK}>
          {t("purgeLink")}
        </Link>
      </p>
      {undoing && undo ? <ImportUndo target={undoing} action={undo} unitSlug={unitSlug} onClose={() => setUndoing(null)} /> : null}
    </section>
  );
}

const TH = "whitespace-nowrap border-b border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-2 text-left text-[12.5px] font-bold text-[color:var(--color-ink-soft)]";
const TD = "block border-0 px-0 py-0.5 align-top md:table-cell md:border-b md:border-[color:var(--color-line)] md:px-2.5 md:py-2.5";
const NUM = `${TD} tabular-nums md:text-right md:whitespace-nowrap inline-block w-auto mr-3.5 md:mr-0 md:w-auto`;
/** ป้ายหัวคอลัมน์บนจอเล็ก (ตาราง → การ์ด) */
function L({ text, inline }: { text: string; inline?: boolean }) {
  return <span className={`${inline ? "mr-1.5 inline" : "block"} text-[11.5px] ${MUT} md:hidden`}>{text}</span>;
}

function HistoryTable({ items, vm, unitSlug, D, onUndo }: { items: Item[]; vm: TripImportScreenVM; unitSlug: string; D: ReturnType<typeof useImpDates>; onUndo: ((t: UndoTarget) => void) | null }) {
  const t = useTranslations("trips.import");
  const base = importBase(unitSlug);
  return (
    <div className="min-w-0">
      <table data-testid="trips-import-list" className="block w-full border-collapse text-[13.5px] md:table">
        <thead className="hidden md:table-header-group">
          <tr>
            <th className={TH}>{t("col.kind")}</th>
            <th className={TH}>{t("col.file")}</th>
            <th className={TH}>{t("col.when")}</th>
            <th className={TH}>{t("col.status")}</th>
            <th className={`${TH} text-right`}>{t("col.created")}</th>
            <th className={`${TH} text-right`}>{t("col.skipped")}</th>
            <th className={`${TH} text-right`}>{t("col.failed")}</th>
            <th className={TH}>{t("col.undo")}</th>
            <th className={TH}>
              <span className="sr-only">{t("col.actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {items.map((it) => {
            const kind = it.kind as ImpKind;
            const st = it.status;
            const closed = st === "UNDONE";
            const left = it.undoDeadline ? D.daysUntil(it.undoDeadline) : null;
            const canUndo = !!onUndo && st === "APPLIED" && !!it.undoDeadline && left !== null && left >= 0 && vm.caps.undo[kind];
            const noNums = st === "DRAFT";
            const by = it.createdByName ? t("by", { name: it.createdByName, role: it.createdByRole ?? "STAFF" }) : "";
            return (
              <tr
                key={it.batchId}
                data-testid="trips-import-row"
                data-batch-id={it.batchId}
                data-status={st}
                data-kind={kind}
                className={`mb-2.5 block rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0 ${closed ? MUT : ""}`}
              >
                <td className={TD}>
                  <b>{t(`kind.${kind}`)}</b>
                </td>
                <td className={TD}>
                  <span className="[overflow-wrap:anywhere]">{it.fileName}</span>
                  <div className={`text-xs ${closed ? "" : MUT}`}>
                    {t("rowsN", { n: it.rowCount })}
                    {it.sheet && it.format === "XLSX" ? ` · ${t("sheetN", { name: it.sheet })}` : ""}
                  </div>
                </td>
                <td className={TD}>
                  {D.dateTime(it.committedAt ?? it.createdAt)}
                  {by ? <div className={`text-xs ${closed ? "" : MUT}`}>{by}</div> : null}
                </td>
                <td className={TD}>
                  <Pill tone={STATUS_TONE[st] ?? "draft"}>{st === "APPLIED" ? `✓ ${t(`status.${st}`)}` : t(`status.${st}`)}</Pill>
                  {st === "DRAFT" && it.draftExpiresAt ? <div className={`text-xs ${MUT}`}>{t("draftExpires", { date: D.short(it.draftExpiresAt) })}</div> : null}
                  {st === "APPLYING" ? <div className={`text-xs ${MUT}`}>{t("applyingNote")}</div> : null}
                  {st === "UNDONE" && it.undoneAt ? <div className="text-xs">{t("undoneOn", { date: D.short(it.undoneAt), reason: it.undoReason ?? "" })}</div> : null}
                  {it.halted ? <div className="text-xs text-[color:var(--color-danger)]">{t("haltedRow")}</div> : null}
                </td>
                <td className={NUM}>
                  <L text={t("col.created")} inline />
                  {noNums ? "–" : st === "UNDONE" ? <span data-testid="trips-import-undone-n">{t("undoneN", { n: it.undone })}</span> : it.done}
                </td>
                <td className={NUM}>
                  <L text={t("col.skipped")} inline />
                  {noNums ? "–" : it.skipped}
                </td>
                <td className={NUM}>
                  <L text={t("col.failed")} inline />
                  {noNums ? "–" : it.failed}
                </td>
                <td className={`${TD} ${st === "APPLIED" && it.undoDeadline && left !== null && left >= 0 ? "" : MUT}`}>
                  <L text={t("col.undo")} inline />
                  {st === "APPLIED" && it.undoDeadline ? (
                    left !== null && left >= 0 ? (
                      <>
                        {t("undoUntil", { date: D.short(it.undoDeadline) })}
                        <div className={`text-xs ${MUT}`}>{left === 0 ? t("undoLastDay") : t("undoLeft", { n: left })}</div>
                      </>
                    ) : (
                      t("undoExpired", { date: D.short(it.undoDeadline) })
                    )
                  ) : (
                    "–"
                  )}
                </td>
                <td className={`${TD} pt-1.5 md:pt-2.5`}>
                  <div className="flex flex-wrap gap-2">
                    {(st === "DRAFT" || st === "APPLYING") && vm.caps.kinds[kind] ? (
                      <Link data-testid="trips-import-resume" href={`${base}/${it.batchId}`} className={BTN_SM}>
                        {t("resume")}
                      </Link>
                    ) : (
                      <Link data-testid="trips-import-open" href={`${base}/${it.batchId}`} className={BTN_SM}>
                        {t("open")}
                      </Link>
                    )}
                    {canUndo ? (
                      <button
                        type="button"
                        data-testid="trips-import-undo"
                        className={BTN_DG}
                        onClick={() => onUndo!({ batchId: it.batchId, kind, fileName: it.fileName, n: it.done, deadlineText: it.undoDeadline ? D.date(it.undoDeadline) : null })}
                      >
                        {t("undoShort")}
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
