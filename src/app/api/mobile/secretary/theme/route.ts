// GET/PUT /api/mobile/secretary/theme — ธีมสีของแอป Lekaa ผูกกับบัญชี (22 ธ.ค. 2026 · เจ้าของสั่ง "ธีมผูกกับบัญชี")
//   เส้นระดับผู้ใช้ (ไม่ต้องมี x-tenant-id): อ่าน/เขียน User.prefs.appTheme ของผู้เรียกเท่านั้น
//   GET → { theme: AppThemePrefs | null } (null = ยังไม่เคยบันทึก ⇒ แอปใช้ค่าในเครื่อง/ค่าเริ่มต้น)
//   PUT { themes, mainId, perSystem, bySystem } → { theme } = ค่าที่เก็บจริงหลังกรอง · 30/นาที ต่อผู้ใช้
import { z } from "zod";
import { APP_THEME_MAX, APP_THEME_TONES, getAppTheme, setAppTheme } from "@/lib/core/user-preferences";
import { ok, readBody, thrown, userGate, withErrors, withRateLimit } from "../_shared";

const Body = z
  .object({
    themes: z
      .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), name: z.string().max(24), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/), tone: z.enum(APP_THEME_TONES) }).strict())
      .max(APP_THEME_MAX),
    mainId: z.string().max(40),
    perSystem: z.boolean(),
    bySystem: z.record(z.string().max(80), z.string().max(40)),
  })
  .strict();

async function GET_(req: Request) {
  const a = await userGate(req);
  if (!a.ok) return a.res;
  try {
    return ok({ theme: await getAppTheme(a.userId) });
  } catch (e) {
    return thrown(e, "theme");
  }
}

async function PUT_(req: Request) {
  const a = await userGate(req);
  if (!a.ok) return a.res;
  const rl = await withRateLimit(a.userId, "theme", 30);
  if (rl) return rl;
  const b = await readBody(req, Body);
  if (!b.ok) return b.res;
  try {
    return ok({ theme: await setAppTheme(a.userId, b.v) });
  } catch (e) {
    return thrown(e, "theme");
  }
}

// R-Z20: exception ที่หลุด ⇒ {error, message} + logOps (ไม่มี 500 ดิบ)
export const GET = withErrors("secretary/theme GET", GET_);
export const PUT = withErrors("secretary/theme PUT", PUT_);
