"use client";

// ACC T7c ▸ หัวข้อ "ตั้งค่า › สิทธิ์ผู้ใช้งาน › วงเงินของเลขา" — วงเงินต่อรายการที่เลขา AI เสนอรายการเงินแทนคนในบทบาทนั้นได้
//   ค่าเริ่มต้น = "ตามวงเงินอนุมัติของบทบาท" (ไม่เก็บค่า · ใช้เพดานอนุมัติของแต่ละคน) · ไม่จำกัด · จำนวนบาท
//   ตัวบังคับใช้อยู่ที่รั้วของเลขา (src/lib/ai/account-fence.ts) — หน้านี้ตั้งค่าเดียวกับ op `settings.assistant-limits.update`
import { useState, useTransition } from "react";
import { useOwnAi } from "@/lib/ui/own-ai-context"; // H2-R1 ข้อ 4 ◂

export type AssistantLimitView = {
  roleKey: string;
  roleName: string;
  /** null = ไม่จำกัด · undefined = ตามวงเงินอนุมัติของบทบาท */
  limitSatang: number | null | undefined;
  approveCapSatang: number | null;
  /** บทบาทของแพลตฟอร์ม (เจ้าของ/ผู้จัดการ) */
  system: boolean;
};

const bahtText = (s: number) => `฿${(s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const helpCls = "text-xs text-[color:var(--color-muted)]";

type Mode = "default" | "unlimited" | "amount";
const modeOf = (r: AssistantLimitView): Mode => (r.limitSatang === undefined ? "default" : r.limitSatang === null ? "unlimited" : "amount");

export function AssistantLimitsCard({
  systemId,
  rows,
  noteTh,
  save,
}: {
  systemId: string;
  rows: AssistantLimitView[];
  noteTh: string;
  save: (fd: FormData) => Promise<{ ok: true } | { ok: false; reason: string }>;
}) {
  const ownAi = useOwnAi();
  return (
    <section className="card flex flex-col gap-3" data-testid="assistant-limits">
      <div>
        <h2 className="text-base font-semibold">{ownAi ? "วงเงินของเลขา" : "วงเงินของ AI ภายนอก"}</h2>
        <p className={helpCls}>{noteTh}</p>
      </div>
      <ul className="flex flex-col divide-y">
        {rows.map((r) => (
          <LimitRow key={r.roleKey} systemId={systemId} row={r} save={save} />
        ))}
      </ul>
    </section>
  );
}

function LimitRow({ systemId, row, save }: { systemId: string; row: AssistantLimitView; save: (fd: FormData) => Promise<{ ok: true } | { ok: false; reason: string }> }) {
  const ownAi = useOwnAi();
  const [mode, setMode] = useState<Mode>(modeOf(row));
  const [amount, setAmount] = useState(row.limitSatang ? String(row.limitSatang / 100) : "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const capText = row.approveCapSatang === null ? "ไม่จำกัด" : bahtText(row.approveCapSatang);
  const current =
    row.limitSatang === undefined ? `ตามวงเงินอนุมัติของบทบาท (${row.system ? "ตามเพดานอนุมัติของแต่ละคน" : capText})` : row.limitSatang === null ? "ไม่จำกัด" : `${bahtText(row.limitSatang)} ต่อรายการ`;
  const onSave = () =>
    start(async () => {
      const fd = new FormData();
      fd.set("systemId", systemId);
      fd.set("roleKey", row.roleKey);
      fd.set("mode", mode);
      fd.set("amountBaht", amount);
      const res = await save(fd);
      setMsg(res.ok ? { ok: true, text: "บันทึกแล้ว" } : { ok: false, text: res.reason });
    });
  const name = `mode-${row.roleKey}`;
  return (
    <li className="flex flex-col gap-2 py-3" data-testid="assistant-limit-row" data-role={row.roleKey}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{row.roleName}</span>
        <span className={helpCls} data-testid="assistant-limit-current">
          ตอนนี้: {current}
        </span>
      </div>
      <div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
        <label className="flex min-h-[36px] items-center gap-2">
          <input type="radio" name={name} checked={mode === "default"} onChange={() => setMode("default")} data-testid="assistant-limit-default" />
          ตามวงเงินอนุมัติของบทบาท
        </label>
        <label className="flex min-h-[36px] items-center gap-2">
          <input type="radio" name={name} checked={mode === "unlimited"} onChange={() => setMode("unlimited")} data-testid="assistant-limit-unlimited" />
          ไม่จำกัด
        </label>
        <label className="flex min-h-[36px] items-center gap-2">
          <input type="radio" name={name} checked={mode === "amount"} onChange={() => setMode("amount")} data-testid="assistant-limit-amount" />
          ไม่เกิน
          <input
            type="text"
            inputMode="decimal"
            className="input w-32"
            value={amount}
            disabled={mode !== "amount"}
            onChange={(e) => setAmount(e.target.value)}
            aria-label={`${ownAi ? "วงเงินของเลขา" : "วงเงินของ AI ภายนอก"}สำหรับ ${row.roleName} (บาท)`}
            data-testid="assistant-limit-amount-input"
          />
          บาทต่อรายการ
        </label>
        <button type="button" className="btn btn-sm min-h-[36px] sm:ml-auto" disabled={pending} onClick={onSave} data-testid="assistant-limit-save">
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
      {msg && (
        <span className="text-xs" style={{ color: msg.ok ? "var(--color-muted)" : "var(--color-danger)" }} data-testid="assistant-limit-msg">
          {msg.text}
        </span>
      )}
    </li>
  );
}
