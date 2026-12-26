"use client";

// ACC T6.12 ▸ การ์ด "ผู้ช่วย AI ภายนอก (MCP)" ใต้ ตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API
//   เปิด/ปิด MCP ต่อคีย์ · ค่าเชื่อมต่อให้คัดลอก · ข้อเสนอที่รอยืนยันจากผู้ช่วยภายนอก (ยืนยัน/ไม่ทำ ได้จากที่นี่ — งานกลับไม่ได้ = สองจังหวะ)
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmProposalAction, rejectProposalAction } from "@/lib/ai/actions";

export type McpKeyView = { id: string; name: string; prefix: string; revoked: boolean; enabled: boolean; scopesCount: number };
export type McpPendingView = { id: string; summary: string; keyName: string; createdAt: string; destructive: boolean };

const helpCls = "text-xs text-[color:var(--color-muted)]";

export function McpCard({
  systemId,
  endpoint,
  keys,
  pending,
  pendingCount,
  pendingHidden,
  setMcp,
}: {
  systemId: string;
  endpoint: string;
  keys: McpKeyView[];
  pending: McpPendingView[];
  /** จำนวนที่รอทั้งหมด · `pendingHidden` = คนนี้ดูเนื้อหาไม่ได้ (เฉพาะเจ้าของร้าน) */
  pendingCount: number;
  pendingHidden: boolean;
  setMcp: (fd: FormData) => Promise<{ ok: true } | { ok: false; reason: string }>;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const config = JSON.stringify(
    { mcpServers: { "shark-account": { type: "http", url: endpoint, headers: { Authorization: "Bearer <คีย์ API ของคุณ>", "X-Shark-System": systemId } } } },
    null,
    2,
  );
  const toggle = (k: McpKeyView) =>
    start(async () => {
      const fd = new FormData();
      fd.set("systemId", systemId);
      fd.set("id", k.id);
      fd.set("enabled", k.enabled ? "0" : "1");
      const r = await setMcp(fd);
      setMsg(r.ok ? { ok: true, text: k.enabled ? `ปิด MCP ของคีย์ "${k.name}" แล้ว` : `เปิด MCP ของคีย์ "${k.name}" แล้ว` } : { ok: false, text: r.reason });
      router.refresh();
    });
  const confirm = (p: McpPendingView) =>
    start(async () => {
      if (p.destructive && armed !== p.id) {
        setArmed(p.id);
        return;
      }
      const r = await confirmProposalAction(p.id, p.destructive ? { confirm2x: true } : undefined);
      setArmed(null);
      setMsg({ ok: r.ok, text: r.note });
      router.refresh();
    });
  const reject = (p: McpPendingView) =>
    start(async () => {
      const r = await rejectProposalAction(p.id);
      setMsg({ ok: r.ok, text: r.ok ? "ไม่ทำรายการนี้แล้ว" : r.note });
      router.refresh();
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(config);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg({ ok: false, text: "คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง" });
    }
  };
  return (
    <section className="card mt-4 flex flex-col gap-4" data-testid="mcp-card">
      <div>
        <h2 className="text-base font-semibold">ผู้ช่วย AI ภายนอก (MCP)</h2>
        <p className={helpCls}>
          ให้ผู้ช่วย AI ที่ร้านใช้อยู่ (เช่นแอปผู้ช่วยบนคอมพิวเตอร์) อ่านสมุดบัญชีนี้ได้ตามสิทธิ์ของคีย์ — งานที่จะเปลี่ยนข้อมูลทุกอย่างเป็น "ข้อเสนอ" ที่คนในร้านต้องกดยืนยันใน SHARK เสมอ ผู้ช่วยภายนอกเขียนเองไม่ได้ และกดรับทราบคำเตือนกฎหมายแทนคนไม่ได้
        </p>
      </div>
      {msg && (
        <p className="text-sm" style={{ color: msg.ok ? "var(--color-ink)" : "var(--color-danger)" }} data-testid="mcp-msg">
          {msg.text}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">เปิดใช้ต่อคีย์</h3>
        {keys.length === 0 ? (
          <p className={helpCls}>ยังไม่มีคีย์ของบัญชี — สร้างคีย์ด้านบนก่อน แล้วกลับมาเปิดใช้ MCP</p>
        ) : (
          <ul className="flex flex-col divide-y" data-testid="mcp-keys">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" data-testid="mcp-key" data-enabled={k.enabled ? "1" : "0"}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-medium">
                    {k.name}
                    {/* ACC T7.9 ▸ ชิปสถานะต่อคีย์ (เพิกถอน · ใช้ MCP ได้ · ปิดอยู่) ◂ */}
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-normal ${k.revoked ? "border-red-300 bg-red-50 text-red-700" : k.enabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-[color:var(--color-border)] text-[color:var(--color-muted)]"}`}
                      data-testid="mcp-key-status"
                      data-status={k.revoked ? "revoked" : k.enabled ? "on" : "off"}
                    >
                      {k.revoked ? "เพิกถอนแล้ว" : k.enabled ? "ใช้ MCP ได้" : "ปิด MCP อยู่"}
                    </span>
                  </div>
                  <div className={helpCls}>
                    {k.prefix}… · สิทธิ์ {k.scopesCount} รายการ
                  </div>
                </div>
                <button type="button" className={`btn btn-sm min-h-[36px] ${k.enabled ? "" : "btn-primary"}`} disabled={busy || k.revoked} onClick={() => toggle(k)} data-testid="mcp-key-toggle">
                  {k.enabled ? "ปิด MCP" : "เปิด MCP"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">ค่าเชื่อมต่อ</h3>
          <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={copy} data-testid="mcp-copy">
            {copied ? "คัดลอกแล้ว" : "คัดลอก"}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="mcp-config">
          {config}
        </pre>
        <p className={helpCls}>ปลายทาง MCP แบบ HTTP (Streamable HTTP · ไม่มี session) · ใส่คีย์ API ที่เปิด MCP แทนข้อความในวงเล็บ · เพดานการเรียกเท่ากับ API ปกติ</p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">ข้อเสนอจากผู้ช่วยภายนอกที่รอยืนยัน ({pendingCount})</h3>
        {pendingHidden && pendingCount > 0 && (
          <p className={helpCls} data-testid="mcp-pending-hidden">
            มี {pendingCount.toLocaleString("th-TH")} รายการรออนุมัติ · เฉพาะเจ้าของร้านดูได้
          </p>
        )}
        {pendingHidden && pendingCount > 0 && pending.length === 0 ? null : pending.length === 0 ? (
          <p className={helpCls} data-testid="mcp-pending-empty">
            ยังไม่มีข้อเสนอที่รอยืนยัน
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="mcp-pending">
            {pending.map((p) => (
              <li key={p.id} className="rounded-lg border p-2 text-sm" data-testid="mcp-pending-item" style={p.destructive ? { borderColor: "var(--color-danger)" } : undefined}>
                <div className="whitespace-pre-wrap break-words">{p.summary}</div>
                <div className={helpCls}>
                  ผ่านผู้ช่วยภายนอก {p.keyName} · {p.createdAt}
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  <button type="button" className="btn btn-sm min-h-[36px]" disabled={busy} onClick={() => confirm(p)} data-testid="mcp-pending-confirm" style={p.destructive && armed === p.id ? { background: "var(--color-danger)", color: "var(--color-surface)" } : undefined}>
                    {p.destructive ? (armed === p.id ? "แน่ใจนะ? ย้อนไม่ได้ กดอีกครั้ง" : "ยืนยัน (สองชั้น)") : "ยืนยัน"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" disabled={busy} onClick={() => reject(p)} data-testid="mcp-pending-reject">
                    ไม่ทำ
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
