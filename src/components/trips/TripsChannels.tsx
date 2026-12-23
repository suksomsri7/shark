"use client";
// TRIPS W3.2b ▸ จอ "หน้าจองและช่องทาง" (ภาพ 06b ฉากหลัก + ฉากสถานะ · ใบ W3.2 §3.1 · มติรอบ 1 S11 · รอบ 4 D1–D5)
//   1440: แถว 1 ลิงก์+QR | เปิดดู · แถว 2 ฝังบนเว็บ (เต็มกว้าง) · แถว 3 เว็บที่ฝังได้ (เต็มกว้าง) · 1024/390: เรียงลงตามลำดับเดียวกัน
//   🔴 แสดงผลจาก VM เท่านั้น · token/หลักฐานมีเฉพาะเมื่อ VM ให้ (canEdit) · ไม่มีป้ายตั้งโต๊ะ A5 / การ์ด LINE (ใบ §1 · S11)
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { TripsChannelsVM } from "@/lib/modules/trips";
import { CHANNEL_VIEW_DAYS } from "@/lib/modules/trips/channels-core";
import TripsChannelsLink from "./TripsChannelsLink";
import TripsChannelsEmbed from "./TripsChannelsEmbed";
import TripsChannelsDomains, { type ChannelActions } from "./TripsChannelsDomains";
import { CH_CARD, CH_H2, CH_SEG, CH_SEG_OFF, CH_SEG_ON, ChNote, useChDates } from "./TripsChannelsParts";

function ViewsCard({ vm, unitSlug }: { vm: TripsChannelsVM; unitSlug: string }) {
  const t = useTranslations("trips");
  const D = useChDates(vm.timezone);
  const v = vm.views;
  const max = Math.max(0, ...v.rows.map((r) => r.views));
  const empty = max === 0;
  const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (
    <section data-testid="trips-channels-views" className={CH_CARD}>
      <h2 className={CH_H2}>{t("channels.views.title")}</h2>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <nav data-testid="trips-channels-views-range" data-days={v.days ?? ""} className={CH_SEG}>
          {CHANNEL_VIEW_DAYS.map((d) => (
            <Link key={d} href={`/app/u/${unitSlug}/trips/channels?days=${d}`} scroll={false} aria-current={v.days === d ? "true" : undefined} className={v.days === d ? CH_SEG_ON : CH_SEG_OFF}>
              {t(`channels.views.range.d${d}`)}
            </Link>
          ))}
        </nav>
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("channels.views.rangeText", { from: D.ymd(v.from, v.from.slice(0, 4) !== v.to.slice(0, 4)), to: D.ymd(v.to) })}</span>
      </div>
      <ul className="flex min-w-0 flex-col">
        {v.rows.map((r) => (
          <li key={r.key} data-testid={`trips-channels-views-${r.key}`} data-views={r.views} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-[color:var(--color-line)] py-2.5 last:border-b-0">
            <span className="flex min-w-0 flex-col">
              <b className="text-sm font-semibold">{t(`channels.views.ch.${r.key}.label`)}</b>
              {!empty ? <small className="text-[13px] text-[color:var(--color-muted)]">{t(`channels.views.ch.${r.key}.sub`)}</small> : null}
            </span>
            <span className="text-right text-base font-bold tabular-nums">{fmt(r.views)}</span>
            {!empty ? (
              <span aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded bg-[color:var(--color-line)]">
                <i className="block h-full bg-[color:var(--color-ink)]" style={{ width: `${max > 0 ? Math.round((r.views / max) * 100) : 0}%` }} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {empty ? (
        <p data-testid="trips-channels-views-empty" className="text-[13px] text-[color:var(--color-muted)]">
          {t("channels.views.empty")}
        </p>
      ) : null}
      <ChNote>
        <span>{t("channels.views.note")}</span>
        <Link data-testid="trips-channels-views-report" href={`/app/u/${unitSlug}/trips/reports?tab=channel`} className="w-fit text-[color:var(--color-accent)] underline underline-offset-2">
          {t("channels.views.report")}
        </Link>
      </ChNote>
    </section>
  );
}

export default function TripsChannels({ vm, unitSlug, actions }: { vm: TripsChannelsVM; unitSlug: string; actions: ChannelActions }) {
  const t = useTranslations("trips");
  return (
    <div data-testid="trips-channels" data-can-edit={vm.canEdit ? "1" : "0"} className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="text-xl font-bold text-[color:var(--color-ink)]">{t("channels.title")}</h1>
        <p className="text-sm text-[color:var(--color-muted)]">{t("channels.intro")}</p>
      </div>
      <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <TripsChannelsLink vm={vm} unitSlug={unitSlug} />
        <ViewsCard vm={vm} unitSlug={unitSlug} />
        <div className="min-w-0 xl:col-span-2">
          <TripsChannelsEmbed vm={vm} />
        </div>
        <div className="min-w-0 xl:col-span-2">
          <TripsChannelsDomains vm={vm} actions={actions} />
        </div>
      </div>
    </div>
  );
}
