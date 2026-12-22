// Leka MCP phase 2 (20 ธ.ค.) ▸ "แอปที่เชื่อมไว้" — แอปผู้ช่วยที่คนในร้านเชื่อมด้วยการล็อกอิน (OAuth) · ตัดการเชื่อมได้ทันที
//   คนทั่วไปเห็นของตัวเอง · เจ้าของร้านเห็นของทุกคนในร้าน (ป้ายชื่อคน) — ข้อมูลจาก src/lib/oauth/grants.ts listConnections
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatThaiDateTime } from "@/lib/ui/date";
import type { ConnectionView } from "@/lib/oauth/grants";

const muted = "text-xs text-[color:var(--color-muted)]";

export function OAuthConnections({ rows, owner, revoke, tenantId }: { rows: ConnectionView[]; owner: boolean; revoke: (fd: FormData) => Promise<void>; /** หน้า /oauth/connections (หลายร้าน) ส่งร้านไปกับฟอร์ม */ tenantId?: string }) {
  if (rows.length === 0) return <EmptyState text={tenantId ? "ยังไม่มีแอปที่เชื่อมไว้ในร้านนี้" : "ยังไม่มีแอปที่เชื่อมไว้ — เชื่อม Claude ได้ตามขั้นตอนในหัวข้อผู้ช่วย AI ภายนอกด้านบน"} />;
  return (
    <div className="flex flex-col gap-2" data-testid="oauth-connections">
      {owner && <p className={muted}>คุณเป็นเจ้าของร้าน จึงเห็นแอปที่ทุกคนในร้านเชื่อมไว้ และตัดได้ทุกรายการ</p>}
      {rows.map((c) => (
        <div key={c.id} className="flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between" data-testid="oauth-connection">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{c.clientName}</span>
              <span className="rounded-full border px-2 py-0.5 text-xs">{c.readOnly ? "อ่านอย่างเดียว" : "อ่าน + เสนอการเปลี่ยนแปลง"}</span>
            </div>
            <div className={muted}>
              ส่งกลับไปที่ {c.redirectHost} · เชื่อมเมื่อ {formatThaiDateTime(c.createdAt)} · {c.lastUsedAt ? `ใช้ล่าสุด ${formatThaiDateTime(c.lastUsedAt)}` : "ยังไม่เคยใช้"}
            </div>
            <div className={muted} data-testid="oauth-connection-systems">
              ระบบที่ใช้ได้: {c.systems === null ? "ทุกระบบที่บัญชีนั้นใช้ได้ ยกเว้นงานบุคคล (เชื่อมก่อนมีตัวเลือก)" : c.systems.length ? c.systems.join(" · ") : "พื้นฐานเท่านั้น"}
            </div>
            <div className={muted}>ถ้าต้องการเปลี่ยนระบบที่แอปนี้ใช้ได้ ให้ตัดการเชื่อมก่อน แล้วเชื่อมใหม่จากแอปนั้น</div>
            {owner && <div className={muted}>{c.mine ? "ของคุณ" : `ของ ${c.userLabel || "คนในร้าน"}`}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ConfirmDialog
              triggerLabel="ตัดการเชื่อม"
              triggerClassName="btn btn-ghost btn-sm"
              title="ตัดการเชื่อมแอปนี้?"
              detail={`"${c.clientName}" จะใช้เลขาในนามของ${c.mine ? "คุณ" : "คนนี้"}ไม่ได้อีกทันที ถ้าต้องการใช้อีกต้องเชื่อมใหม่`}
              confirmLabel="ยืนยันตัดการเชื่อม"
              danger
              action={revoke}
              fields={tenantId ? { id: c.id, tenantId } : { id: c.id }}
              testId={`oauth-connection-revoke-${c.id}`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
