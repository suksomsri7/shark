"use client";

// audit 1214 H-10 — ขอบเขต error ของทุกหน้า/ทุก server action ในโมดูลบัญชี (อยู่ใต้ layout ⇒ แถบเมนูบัญชียังอยู่)
//   เดิมไม่มี error.tsx เลย ⇒ action ที่ถูกปฏิเสธเพราะไม่มีสิทธิ์ (ForbiddenError) = หน้า error 500 อังกฤษเต็มจอ
//   ตอนนี้: ไม่มีสิทธิ์ (digest จาก assertAccountCan) = ข้อความปฏิเสธไทย + ปุ่มกลับไปหน้าเดิม · error อื่น = ข้อความไทยทั่วไป + ลองใหม่
//   (ฟอร์มที่ต้องเก็บข้อมูลที่กรอกไว้ จับ error เองก่อนถึงที่นี่ — เช่น DocEditorV2)
import { useEffect } from "react";
import { ACCOUNT_FORBIDDEN_MESSAGE, isAccountForbiddenError } from "@/lib/modules/account/forbidden-shared";

export default function AccountError({
  error,
  reset,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  unstable_retry?: () => void;
}) {
  const forbidden = isAccountForbiddenError(error);
  useEffect(() => {
    if (!forbidden) console.error(error);
  }, [error, forbidden]);

  return (
    <div className="card flex max-w-xl flex-col gap-3" role="alert" data-testid={forbidden ? "account-forbidden" : "account-error"}>
      <h2 className="text-base font-semibold">{forbidden ? "ไม่มีสิทธิ์ทำรายการนี้" : "ทำรายการไม่สำเร็จ"}</h2>
      <p className="text-sm text-[color:var(--color-muted)]">
        {forbidden
          ? ACCOUNT_FORBIDDEN_MESSAGE
          : "ระบบขัดข้องระหว่างทำรายการ — ลองใหม่อีกครั้ง หากยังไม่ได้ให้แจ้งผู้ดูแลระบบ"}
        {!forbidden && error.digest ? <span className="block pt-1 text-xs">รหัสอ้างอิง {error.digest}</span> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {/* reset = แสดงหน้าเดิมอีกครั้ง (ไม่โหลดใหม่) · ไม่มีสิทธิ์ลองซ้ำก็ไม่ผ่าน ⇒ ไม่มีปุ่มลองใหม่ */}
        <button type="button" className="btn btn-primary text-sm" onClick={() => reset()} data-testid="account-error-back">
          กลับไปหน้าเดิม
        </button>
        {!forbidden && (
          <button type="button" className="btn btn-ghost text-sm" onClick={() => (unstable_retry ? unstable_retry() : reset())} data-testid="account-error-retry">
            ลองอีกครั้ง
          </button>
        )}
      </div>
    </div>
  );
}
