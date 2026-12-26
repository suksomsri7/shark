// ต่อ RuleFormStore เข้ากับ React (K7c) — หนึ่งจอหนึ่ง store · ปิดจอ = ทิ้งร่างทั้งหมด
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/src/lib/auth-context";
import { kbErrorText, newKey, ruleFormApi } from "./api";
import { emitChanged, emitLate } from "./bus";
import { blockOf, shutBy, shutEntry } from "./gate";
import { leaveWord, RuleFormStore, type FormState } from "./ruleFormStore";
import { useKbT } from "./strings";

/** กฎสร้าง/แก้ในแอปไม่ได้เพราะเซิร์ฟเวอร์รุ่นนี้ไม่มีคำสั่ง (จำจนปิดแอป) — จอรายการซ่อนปุ่ม + และ "แก้กฎ" */
export const RULE_WRITE = "ruleWrite";

export type RuleFormCtl = ReturnType<typeof useRuleForm>;
/** `ruleId` null = สร้างใหม่ · `leave` = ออกจากจอ */
export function useRuleForm({ ruleId, boardId, boardName, sys, tenantId, leave }: { ruleId: string | null; boardId: string; boardName: string; sys: string; tenantId: string; leave: () => void }) {
  const t = useKbT();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const ref = useRef({ t, leave });
  ref.current = { t, leave };
  const box = useRef<RuleFormStore | null>(null);
  const [store] = useState(
    () =>
      (box.current = new RuleFormStore({
        ruleId,
        api: ruleFormApi({ tenantId, systemId: sys }, boardId),
        t: () => ref.current.t,
        errorText: kbErrorText,
        newKey,
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        onState: (s) => setState(s),
        onBlocked: (e) => {
          const why = blockOf(e);
          if (why === "missing" && box.current?.state.phase === "ready") shutEntry(owner, RULE_WRITE, why);
          else if (why) shutBy(owner, `rules:${boardId}`, why);
        },
        onSaved: (name, same) => {
          leaveWord(`${owner}:${boardId}`, same ? "ruleSame" : "ruleSaved", name);
          if (!same) emitChanged("board", boardId);
          ref.current.leave();
        },
        onLateFail: (text) => emitLate({ owner, cardId: `rule:${boardId}:${ruleId ?? "new"}`, title: boardName, text: [boardName, text].filter(Boolean).join(" · ") }),
      })),
  );
  const [state, setState] = useState<FormState>(store.state);
  useEffect(() => {
    store.setAlive();
    void store.load();
    return () => store.dispose();
  }, [store]);
  return { store, state, t, w: store.words() };
}
