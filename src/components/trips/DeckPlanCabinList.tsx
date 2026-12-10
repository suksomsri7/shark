"use client";
// TRIPS L1.2 b1 ▸ ผังเรือแบบ "รายการเคบิน" อ่านอย่างเดียว (ฐานของ b2 · ภาพ 09b-builder-modes B3 แบบอ่านอย่างเดียว = โหมดเดียวบนมือถือ)
//   ข้อมูลจาก loadDeckPlanVM ทั้งหมด: ดาดฟ้า (เรียง sortOrder) → เคบิน → เตียง · ประเภท = cabinTypes ของ VM · พื้นที่ไม่ขาย = deck.areas · ข้อผิดตรวจผัง = vm.issues (อ่านอย่างเดียว)
//   b2 แทนที่ส่วนนี้ด้วยตัวสร้างผัง (วาดผัง/รายการเคบิน) แต่คงชิ้นนี้ไว้เป็นมุมมองบนมือถือได้
import { useTranslations } from "next-intl";
import type { DeckPlanVM } from "@/lib/modules/trips";
import { codeRange } from "./DeckPlanParts";
import { Icon, Tag, V_H2, isRec, useName } from "./VesselParts";

const TH = "whitespace-nowrap px-4 py-2.5 text-left text-[13px] font-bold text-[color:var(--color-muted)]";
const TD = "px-4 py-3 align-top text-sm text-[color:var(--color-ink)]";

export default function DeckPlanCabinList({ vm }: { vm: DeckPlanVM }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const types = new Map(vm.cabinTypes.map((x) => [x.id, x]));
  const decks = [...vm.decks].sort((a, b) => a.sortOrder - b.sortOrder);
  const cabinsOf = (deckId: string) => vm.cabins.filter((c) => c.deckId === deckId).sort((a, b) => a.sortOrder - b.sortOrder);
  const berthsOf = (cabinId: string) => vm.berths.filter((b) => b.cabinId === cabinId).sort((a, b) => a.sortOrder - b.sortOrder);
  const sellable = vm.berths.filter((b) => b.sellable).length;
  const issues = vm.version?.status === "DRAFT" ? vm.issues.filter((i) => i.level === "ERROR") : [];
  if (!vm.version) return <p className="rounded-2xl border border-dashed border-[color:var(--color-line)] px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">{t("plan.noVersion")}</p>;
  if (!decks.length)
    return (
      <section data-testid="trips-deckplan-empty" className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-5 py-10 text-center">
        <Icon name="ship" className="h-6 w-6" />
        <b className="text-base text-[color:var(--color-ink)]">{t("plan.emptyTitle")}</b>
        <p className="text-sm text-[color:var(--color-ink-soft)]">{t("plan.emptyBody")}</p>
      </section>
    );
  return (
    <section data-testid="trips-deckplan-list" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={V_H2}>{t("plan.listTitle")}</h2>
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("plan.summary", { c: vm.cabins.length, b: vm.berths.length, s: sellable })}</span>
      </div>
      {decks.map((d) => {
        const cabins = cabinsOf(d.id);
        const areas: unknown[] = Array.isArray(d.areas) ? d.areas : [];
        const areaNames = areas.map((x) => (isRec(x) ? nm(x.label, typeof x.key === "string" ? x.key : "") : "")).filter(Boolean);
        return (
          <div key={d.id} data-testid="trips-deckplan-deck" className="min-w-0 overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
            <div className="flex flex-wrap items-baseline gap-3 px-5 py-3.5">
              <b className="text-base text-[color:var(--color-ink)]">{nm(d.name, "—")}</b>
              <span className="text-[13px] text-[color:var(--color-muted)]">{t("plan.deckMeta", { c: cabins.length, b: cabins.reduce((n, c) => n + berthsOf(c.id).length, 0) })}</span>
            </div>
            {/* ≥ 641: ตาราง · ≤ 640: การ์ดเคบินเรียงลง */}
            <table className="hidden w-full border-collapse sm:table">
              <thead className="bg-[color:var(--color-surface-2)]">
                <tr>
                  <th className={TH}>{t("plan.thCabin")}</th>
                  <th className={TH}>{t("plan.thType")}</th>
                  <th className={TH}>{t("plan.thBed")}</th>
                  <th className={TH}>{t("plan.thBerths")}</th>
                  <th className={TH}>{t("plan.thSell")}</th>
                </tr>
              </thead>
              <tbody>
                {cabins.map((c) => {
                  const bs = berthsOf(c.id);
                  const ty = types.get(c.cabinTypeId);
                  return (
                    <tr key={c.id} data-testid="trips-deckplan-cabin" data-cabin={c.code} className="border-t border-[color:var(--color-line)]">
                      <td className={`${TD} font-bold`}>{c.code}</td>
                      <td className={TD}>
                        {ty ? nm(ty.name, ty.code) : t("plan.unknownType")}
                        {ty && ty.status !== "ACTIVE" ? (
                          <span className="ml-2">
                            <Tag tone="red">{t("issue.CABIN_TYPE_ARCHIVED")}</Tag>
                          </span>
                        ) : null}
                      </td>
                      <td className={TD}>{t(`bed.${c.bedType}`)}</td>
                      <td className={TD}>
                        <span className="flex flex-wrap gap-1.5">
                          {bs.map((b) => (
                            <span key={b.id} className={`rounded-md border px-2 py-0.5 text-[13px] ${b.sellable ? "border-[color:var(--color-line)]" : "border-dashed border-[color:var(--color-line)] text-[color:var(--color-muted)]"}`}>
                              {b.code} · {t(`berth.${b.bedKind}`)}
                              {b.sellable ? "" : ` · ${t("plan.notForSale")}`}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className={TD}>{c.sellPerBerth ? t("plan.perBerth") : t("plan.perCabin")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <ul className="flex flex-col sm:hidden">
              {cabins.map((c) => {
                const bs = berthsOf(c.id);
                const ty = types.get(c.cabinTypeId);
                return (
                  <li key={c.id} data-testid="trips-deckplan-cabin-card" className="flex flex-col gap-0.5 border-t border-[color:var(--color-line)] px-5 py-3">
                    <span className="flex items-baseline justify-between gap-2">
                      <b className="text-sm text-[color:var(--color-ink)]">{c.code}</b>
                      <span className="text-[13px] text-[color:var(--color-muted)]">{c.sellPerBerth ? t("plan.perBerth") : t("plan.perCabin")}</span>
                    </span>
                    <span className="text-[13px] text-[color:var(--color-ink-soft)]">
                      {ty ? nm(ty.name, ty.code) : t("plan.unknownType")} · {t(`bed.${c.bedType}`)} · {t("plan.thBerths")} {codeRange(bs.map((b) => b.code))}
                    </span>
                  </li>
                );
              })}
            </ul>
            {areaNames.length ? (
              <p className="border-t border-[color:var(--color-line)] px-5 py-3 text-[13px] text-[color:var(--color-muted)]">
                {t("plan.areas")}: {areaNames.join(" · ")}
              </p>
            ) : null}
          </div>
        );
      })}
      {issues.length ? (
        <div data-testid="trips-deckplan-issues" className="flex flex-col gap-2 rounded-2xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-5 py-4">
          <b className="flex items-center justify-between text-sm text-[color:var(--color-ink)]">
            {t("plan.issuesTitle")} <Tag tone="red">{t("plan.issuesN", { n: issues.length })}</Tag>
          </b>
          <ol className="flex flex-col gap-1.5">
            {issues.map((i, k) => (
              <li key={k} className="flex items-start gap-2 text-[13px]">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-danger)] text-[11px] font-bold text-white">{k + 1}</span>
                <span className="flex flex-col">
                  <b className="text-[color:var(--color-danger)]">{t.has(`issue.${i.code}`) ? t(`issue.${i.code}`) : t("issue.OTHER")}</b>
                  <span className="text-[color:var(--color-ink-soft)]">{i.messageTh}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
