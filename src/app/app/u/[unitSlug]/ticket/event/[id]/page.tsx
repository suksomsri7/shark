import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { listSessionOrders, loadTicketEventVM } from "@/lib/modules/ticket";
import { PageHeader } from "@/components/ui/PageHeader";
import EventScreen from "@/components/ticket/EventScreen";
import { ReadonlyBar } from "@/components/ticket/ui";
import type { EventVM, OrdersVM } from "@/components/ticket/fmt";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const ymd = (v: string | undefined) => (v && YMD.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) ? v : undefined);
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

// TRIPS K1.2 b1a ▸ หน้าอีเวนต์ฝั่งร้าน B2–B5 B7 (ภาพ 26) — หน้าบาง: ด่าน → ตัวอ่าน a2v (loadTicketEventVM · listSessionOrders) → คอมโพเนนต์
//   query: ?tab=sessions|types|sell · sessions: &from&to&session · sell: &day&session&opage
//   สิทธิ์ที่ VM ไม่มีช่อง (สถานะงาน · เก็บถาวร · ปิดประเภท · ยกเลิกออเดอร์) ใช้แสดง/ซ่อนปุ่มเท่านั้น — บริการตรวจเองทุกคำสั่ง ◂
export default async function TicketEventPage({ params, searchParams }: { params: Promise<{ unitSlug: string; id: string }>; searchParams: SearchP }) {
  const { unitSlug, id } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const tabRaw = one(sp.tab);
  const tab = tabRaw === "types" || tabRaw === "sell" ? tabRaw : "sessions";
  const session = one(sp.session)?.slice(0, 128);
  const day = ymd(one(sp.day)) ?? todayBkk();
  const range = tab === "sell" ? { from: day, to: day } : tab === "sessions" ? { from: ymd(one(sp.from)), to: ymd(one(sp.to)) } : {};
  const base = { unitId: unit.id, eventId: id.slice(0, 128) };
  const clean = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

  let rangeError = false;
  let vm = await loadTicketEventVM(ctx, { ...base, ...clean({ ...range, sessionId: tab !== "types" ? session : undefined }) });
  if (!vm.ok && vm.code === "VALIDATION") {
    rangeError = true;
    vm = await loadTicketEventVM(ctx, { ...base, ...clean({ sessionId: tab !== "types" ? session : undefined }) });
  }
  if (!vm.ok && vm.code === "NOT_FOUND" && session) vm = await loadTicketEventVM(ctx, { ...base, ...clean(range) }); // รอบไม่ใช่ของอีเวนต์นี้ ⇒ ปิดแผง
  if (!vm.ok) {
    if (vm.code !== "FORBIDDEN") notFound();
    const t = await getTranslations("ticket");
    return (
      <div className="flex min-w-0 flex-col gap-6">
        <PageHeader title={t("list.title")} back={{ href: `/app/u/${unitSlug}/ticket`, label: t("event.back") }} />
        <ReadonlyBar testId="ticket-forbidden">{t("common.notAllowed")}</ReadonlyBar>
      </div>
    );
  }
  const ok = vm as EventVM;
  const selected = ok.panel ? session ?? null : null;

  let orders: OrdersVM | null = null;
  if (tab === "sell" && selected) {
    const page = Math.max(1, Math.min(100_000, Number.parseInt(one(sp.opage) ?? "1", 10) || 1));
    const r = await listSessionOrders(ctx, { unitId: unit.id, sessionId: selected, page, pageSize: 20 });
    if (r.ok) orders = r as OrdersVM;
  }

  const m: MembershipCtx = { role: auth.active.role, unitAccess: auth.active.unitAccess as string[], permissions: auth.active.permissions as Record<string, unknown> };
  const can = (action: string) => evaluate(m, { module: "ticket", action, unitId: unit.id });
  const sp2 = {
    canSetStatus: can("ticket.event.setStatus"),
    canArchive: can("ticket.event.archive"),
    canEditEvent: ok.perms.canCreate,
    // MINOR-9 (QA3-6): ยอดเงินเห็นเมื่อรับเงินได้ หรือมีสิทธิ์ค่าตั้งเงิน หรือ OWNER/MANAGER
    showMoney: ok.perms.canMarkPaid || ok.perms.canSettingsMoney || auth.active.role === "OWNER" || auth.active.role === "MANAGER",
    canTypeDelete: can("ticket.type.delete"),
    canCancelOrder: can("ticket.order.cancel"),
  };
  return <EventScreen unitSlug={unitSlug} vm={ok} tab={tab} selected={selected} day={day} orders={orders} sp={sp2} rangeError={rangeError} />;
}
