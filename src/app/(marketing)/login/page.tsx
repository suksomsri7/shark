import { cookies } from "next/headers";
import { AuthForm } from "@/components/auth-form";
import { LOGIN_RETURN_COOKIE, safeReturnPath } from "@/lib/oauth/return-to";

export default async function LoginPage() {
  // มาจากหน้าขอเชื่อมแอปภายนอก (คุกกี้ที่ /api/oauth/login ตั้ง · ตรวจซ้ำ) ⇒ บอกว่ากำลังเข้าสู่ระบบเพื่ออะไร
  //   ไม่แสดงชื่อแอป: ชื่อเป็นค่าที่แอปตั้งเอง ยังไม่ผ่านการตรวจ — หน้าความยินยอมแสดงพร้อมคำเตือนอยู่แล้ว
  const back = safeReturnPath((await cookies()).get(LOGIN_RETURN_COOKIE)?.value);
  const connecting = !!back?.startsWith("/oauth/authorize?");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24">
      {connecting && (
        <p className="w-full max-w-sm text-sm text-[color:var(--color-muted)]" data-testid="login-oauth-context">
          เข้าสู่ระบบเพื่อเชื่อมต่อแอปภายนอกกับเลขา
        </p>
      )}
      <AuthForm heading="เข้าสู่ระบบ" />
    </main>
  );
}
