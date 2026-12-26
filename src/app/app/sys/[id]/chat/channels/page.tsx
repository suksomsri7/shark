import { ownAiEnabled } from "@/lib/core/own-ai"; // H2 ▸ สวิตช์ AI ของเราเอง ◂
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { ChatChannelsSection, chatTabs } from "@/lib/modules/chat/ui";
import { canReadChat } from "@/lib/modules/chat/guard";
import { ChatQuickReplySection } from "@/lib/modules/chat/quick-reply-ui";
import { ChatTagsOverview } from "@/lib/modules/chat/tags-ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ModuleTabs } from "@/components/module-tabs";

// หน้าย่อย "เชื่อมช่องทาง" ของระบบแชท — LINE OA · แชทหน้าเว็บ · เชื่อมระบบสมาชิก
export default async function ChatChannelsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  // `?err=<ข้อความไทย>` — แสดง inline ในการ์ด (แบบเดียวกับโมดูลบัญชี/คลินิก) ไม่ใช่ Alert
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const errRaw = sp?.err;
  const err = Array.isArray(errRaw) ? errRaw[0] : errRaw;
  const auth = await requireTenant();
  const tenantId = auth.active.tenantId;

  const sys = await prisma.appSystem.findFirst({ where: { id, tenantId, type: "CHAT" } });
  if (!sys) notFound();
  // audit 1214 รอบ 2 (D2) ▸ ทุกส่วนของหน้านี้เรียก requireChatRead() (ForbiddenError ⇒ HTTP 500 "This page couldn't load")
  //   ⇒ ผู้ไม่มีสิทธิ์อ่านแชทได้หน้า "ไม่พบ" ปกติ (แบบด่านหน้าของบัญชี/คลัง: ไม่มีสิทธิ์ = ไม่พบ) · เมนูไม่พามาที่นี่แล้ว (nav-systems) ◂
  if (!canReadChat(auth)) notFound();

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <PageHeader
        title={sys.name}
        back={{ href: `/app/sys/${id}`, label: sys.name }}
        desc={ownAiEnabled() ? "เชื่อมช่องทาง · ผู้ช่วย AI · คลังตัวอย่างคำตอบ · คำตอบสำเร็จรูป" : "เชื่อมช่องทาง · คำตอบสำเร็จรูป"}
      />
      <ModuleTabs items={chatTabs(id)} />
      <ChatChannelsSection systemId={id} tenantId={tenantId} err={err} />
      {/* WO-CV6 — คลังคำตอบสำเร็จรูป + ภาพรวมป้ายกำกับ (ทั้งคู่ใช้ `?err=` ก้อนเดียวกับด้านบน) */}
      <ChatQuickReplySection systemId={id} tenantId={tenantId} err={err} />
      <ChatTagsOverview systemId={id} tenantId={tenantId} />
    </div>
  );
}
