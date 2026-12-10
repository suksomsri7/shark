// หัวจอหลังเข้าระบบ (RUN TRIPS A1.2b รอบ b) — server component (ไม่ async): ชื่อเอเจนซี่ · "ชื่อ · บทบาท" · วงกลมไปบัญชีของฉัน
// รับเฉพาะ AgentMe (ไม่มีโทเค็น/ id ภายใน)
import { useTranslations } from "next-intl";
import { AgentTopBar } from "@/components/agent/ui";
import { firstName } from "@/components/agent/format";
import type { AgentMe } from "@/lib/platform/agent-web";

export function AgentTop({ me }: { me: AgentMe }) {
  const t = useTranslations("agent");
  const role = (["OWNER", "ADMIN", "SALES", "ACCOUNTING"] as const).find((r) => r === me.role);
  return (
    <AgentTopBar
      agency={me.identity.displayName}
      person={me.displayName}
      who={t("home.role", { name: firstName(me.displayName), role: role ? t(`roles.${role}`) : me.role })}
      accountHref="/agent/me"
      accountLabel={t("common.openAccount", { name: me.displayName })}
    />
  );
}
