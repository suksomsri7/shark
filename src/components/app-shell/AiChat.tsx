"use client";

import { PlanSteps } from "@/components/ai/PlanSteps"; // H2-R1 ข้อ 1 ▸ ชื่องาน + ค่าจริงต่อขั้น ◂
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { emitProposalDone } from "@/lib/ui/ai-events"; // ACC T7.9 ◂
import {
  confirmPlanAction,
  confirmProposalAction,
  confirmProposalBatchAction,
  listPendingProposalsAction,
  loadAiChatAction,
  loadAiQuotaAction,
  loadPlansAction,
  rejectPlanAction,
  rejectProposalAction,
  sendAiFeedbackAction,
  sendAiMessageAction,
  type AiChatState,
  type AiQuotaView,
  type PendingPlan,
  type PendingProposal,
} from "@/lib/ai/actions";

// แชทผู้ช่วย AI ใน sheet ของ AiDock — โหลดบทสนทนาล่าสุด + ส่งข้อความ (optimistic)
// Phase 3.5: การ์ดยืนยันใต้แชท — AI "เสนอ" การกระทำ user กด "ยืนยันทำเลย" หรือ "ยกเลิก"
// สถานะยังไม่เปิดใช้ (ไม่มี key) = แจ้งสุภาพ ไม่พัง

type ClarifyOption = { label: string; value: string };
type Msg = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  images?: string[];
  clarify?: { question: string; options: ClarifyOption[] };
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // ~2MB ต่อรูป (base64 dataURL)

// POS P3.9U ▸ CD-P39U-2: seed = ข้อความตั้งต้นจาก AiDock (app:ai-open detail.prompt) — วางในช่องพิมพ์ให้ผู้ใช้กดส่งเอง (ไม่ส่งอัตโนมัติ) · ไม่มี seed = เหมือนเดิม ◂
export function AiChat({ seed = null }: { seed?: { text: string; n: number } | null } = {}) {
  const t = useTranslations("aiInbox"); // ถ้อยคำของงานที่ส่งถึงลูกค้า (ชุดเดียวกับหน้า "รออนุมัติจาก AI")
  const [state, setState] = useState<AiChatState | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [proposals, setProposals] = useState<PendingProposal[]>([]);
  // รอบแก้ MCP (A1) ▸ ข้อเสนอจากผู้ช่วยภายนอก (ห้องของคีย์ API) — การ์ด/ปุ่มเดียวกัน · ไม่ถูกแทนที่ตอน refresh ห้องตัวเองหลังส่งข้อความ ◂
  const [keyProposals, setKeyProposals] = useState<PendingProposal[]>([]);
  const updateProposals = (fn: (ps: PendingProposal[]) => PendingProposal[]) => {
    setProposals(fn);
    setKeyProposals(fn);
  };
  const [plans, setPlans] = useState<PendingPlan[]>([]);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // การ์ด destructive ที่ถูก "arm" ไว้ (กดยืนยันชั้นแรกแล้ว รอกดชั้นสอง)
  const [armedId, setArmedId] = useState<string | null>(null);
  // เหตุที่ยืนยันไม่ผ่าน ต่อการ์ด (ข้อเสนอ/แผนที่ยังรออยู่) — แสดงบนการ์ดใบนั้น ไม่ใช่ท้ายส่วนที่เลื่อน
  const [cardNotes, setCardNotes] = useState<Record<string, string>>({});
  const noteCard = (id: string, note: string) => setCardNotes((n) => ({ ...n, [id]: note }));
  // ACC T7.6 ▸ ช่องติ๊กรับทราบคำเตือนต่อการ์ด (คนติ๊กเท่านั้น — เลขาติ๊กแทนไม่ได้) ◂
  const [acks, setAcks] = useState<Record<string, string[]>>({});
  // feedback 👍👎 ใต้คำตอบ AI — เก็บ id ที่ให้ feedback แล้ว (กันกดซ้ำ) + ช่องหมายเหตุ 👎 ที่เปิดอยู่
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, boolean>>({});
  const [feedbackNoteId, setFeedbackNoteId] = useState<string | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackBusyId, setFeedbackBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // อ่านไฟล์รูปเป็น base64 dataURL (cap ~2MB) — ข้ามไฟล์ที่ใหญ่/ไม่ใช่รูป
  function onPickImages(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const list = Array.from(files);
    for (const file of list) {
      if (!file.type.startsWith("image/")) continue;
      if (file.size > MAX_IMAGE_BYTES) {
        setError("รูปต้องมีขนาดไม่เกิน 2MB ต่อรูป");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === "string" ? reader.result : "";
        if (url) setImages((imgs) => [...imgs, url]);
      };
      reader.readAsDataURL(file);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function removeImage(idx: number) {
    setImages((imgs) => imgs.filter((_, i) => i !== idx));
  }

  useEffect(() => {
    loadAiChatAction()
      .then((s) => {
        setState(s);
        setMessages(s.messages);
        setProposals(s.pendingProposals);
        setKeyProposals(s.keyRoomProposals ?? []);
        setPlans(s.pendingPlans);
      })
      .catch(() => {
        // โหลดพลาด/ช้า → เปิดแชทเปล่าให้ใช้งานได้เลย (ไม่ค้าง "กำลังโหลด" ตลอด)
        setState({ enabled: true, conversationId: null, messages: [], pendingProposals: [], pendingPlans: [], quota: null });
      });
  }, []);

  // MCP ▸ เลื่อนเฉพาะ "รายการข้อความ" ไปท้ายสุด — เดิม scrollIntoView เลื่อนทุกชั้น จึงดึงส่วนที่เลื่อนของแผง (การ์ดยืนยัน) กลับขึ้นบนสุดทุกครั้งที่กดยืนยัน/ส่ง ◂
  useEffect(() => {
    const list = bottomRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, proposals, plans, pending]);
  // ผลของการกดยืนยัน/ยกเลิก (notice/error) อยู่ท้ายส่วนที่เลื่อน ⇒ เลื่อนลงให้เห็น
  useEffect(() => {
    const el = scrollRef.current;
    if (el && (notice || error)) el.scrollTop = el.scrollHeight;
  }, [notice, error]);

  // POS P3.9U ▸ CD-P39U-2: อ่าน seed ครั้งเดียวต่อการเปิด (n) → ช่องพิมพ์ ◂
  useEffect(() => {
    if (seed) setText(seed.text);
  }, [seed]);

  // override = ส่งข้อความสำเร็จรูป (กดปุ่มตัวเลือกจาก ask_clarify) — ไม่มีรูปแนบ
  function send(override?: string) {
    const t = (override ?? text).trim();
    const imgs = override ? [] : images;
    // ส่งได้เมื่อมีข้อความหรือมีรูปแนบ — แนบรูปอย่างเดียว ใช้ข้อความเริ่มต้นให้ AI ช่วยอ่าน
    if ((!t && imgs.length === 0) || pending) return;
    const sendText = t || "ช่วยอ่านรูป/ใบเสร็จนี้ให้หน่อย";
    // MCP ▸ ส่งข้อความตอนเลื่อนลงไปอยู่ที่การ์ด ⇒ พากลับขึ้นไปที่รายการข้อความ (อยู่บนสุดของส่วนเลื่อน) ให้เห็นข้อความที่ส่งและคำตอบ ◂
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    if (!override) {
      setText("");
      setImages([]);
    }
    setError(null);
    setNotice(null);
    setMessages((m) => [
      ...m,
      { id: `tmp-${m.length}`, role: "USER", content: sendText, images: imgs.length ? imgs : undefined },
    ]);
    startTransition(async () => {
      const res = await sendAiMessageAction({
        conversationId: state?.conversationId ?? undefined,
        text: sendText,
        ...(imgs.length ? { imageUrls: imgs } : {}),
      });
      if (res.ok) {
        setState((s) => (s ? { ...s, conversationId: res.conversationId } : s));
        setMessages((m) => [
          ...m,
          { id: `a-${m.length}`, role: "ASSISTANT", content: res.reply, clarify: res.clarify },
        ]);
        // LLM อาจเสนอ proposal/แผนใหม่ระหว่างตอบ → refresh การ์ดยืนยันเสมอ
        const [fresh, freshPlans] = await Promise.all([
          listPendingProposalsAction(res.conversationId),
          loadPlansAction(res.conversationId),
        ]);
        setProposals(fresh);
        setPlans(freshPlans);
        // โควตาขยับทุกครั้งที่คุย → อัปเดตแถบให้ตรง (พลาด = คงค่าเดิม ไม่รบกวนแชท)
        loadAiQuotaAction()
          .then((q) => setState((s) => (s ? { ...s, quota: q } : s)))
          .catch(() => {});
      } else {
        setError(res.message);
        loadAiQuotaAction()
          .then((q) => setState((s) => (s ? { ...s, quota: q } : s)))
          .catch(() => {});
      }
    });
  }

  // คำถาม user ก่อนหน้าคำตอบนี้ (ไล่ย้อนหา role USER ตัวใกล้สุด) — ใช้เป็น userText ของ feedback
  function prevUserText(idx: number): string {
    for (let j = idx - 1; j >= 0; j--) {
      if (messages[j].role === "USER") return messages[j].content;
    }
    return "";
  }

  // ส่ง feedback 👍/👎 ของคำตอบ AI — กันกดซ้ำด้วย feedbackGiven[id]
  function sendFeedback(m: Msg, idx: number, rating: "UP" | "DOWN", note?: string) {
    if (feedbackBusyId || feedbackGiven[m.id]) return;
    setFeedbackBusyId(m.id);
    startTransition(async () => {
      await sendAiFeedbackAction({
        conversationId: state?.conversationId ?? undefined,
        userText: prevUserText(idx),
        replyText: m.content,
        rating,
        ...(note && note.trim() ? { note: note.trim() } : {}),
      });
      // best-effort — บันทึกพลาดก็ถือว่าให้ feedback แล้ว (ไม่รบกวน user ให้กดซ้ำ)
      setFeedbackGiven((g) => ({ ...g, [m.id]: true }));
      setFeedbackNoteId(null);
      setFeedbackNote("");
      setFeedbackBusyId(null);
    });
  }

  // กดปุ่มยืนยันบนการ์ด — destructive ต้อง 2 จังหวะ (arm ก่อน แล้วกดซ้ำจึงทำจริง)
  function onConfirm(p: PendingProposal) {
    if (busyId) return;
    if (p.risk === "DESTRUCTIVE" && armedId !== p.id) {
      // จังหวะแรก — arm ไว้ (ยังไม่ยิง server) เปลี่ยนปุ่มเป็น "แน่ใจนะ? ลบถาวร"
      setArmedId(p.id);
      noteCard(p.id, "");
      setError(null);
      setNotice(null);
      return;
    }
    doConfirm(p.id, p.risk === "DESTRUCTIVE");
  }

  function doConfirm(id: string, confirm2x: boolean) {
    setBusyId(id);
    noteCard(id, "");
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const ackCodes = acks[id] ?? [];
      const res = await confirmProposalAction(id, { ...(confirm2x ? { confirm2x: true } : {}), ...(ackCodes.length ? { ackCodes } : {}) });
      window.dispatchEvent(new Event("app:badges-refresh")); // MCP ▸ ตัวเลขบนปุ่มเลขาลดตามทันที (ท่าทางของคน ไม่ใช่ polling) ◂
      // server ยังกันชั้นสอง (เผื่อ risk ฝั่ง client ไม่ตรง) → arm ไว้ ไม่ลบการ์ด
      if (res.needsSecondConfirm) {
        setArmedId(id);
        setBusyId(null);
        return;
      }
      // ACC T7.6 ▸ ต้องรับทราบคำเตือนก่อน → การ์ดคงอยู่ + แสดงคำเตือนพร้อมช่องติ๊ก ◂
      if (res.needsAck) {
        const ws = res.warnings ?? [];
        updateProposals((ps) => ps.map((p) => (p.id === id ? { ...p, fence: { irreversible: p.fence?.irreversible ?? null, batch: p.fence?.batch ?? null, amountSatang: p.fence?.amountSatang ?? 0, warnings: ws } } : p)));
        setArmedId(null);
        noteCard(id, res.note);
        setBusyId(null);
        return;
      }
      // รอบแก้ 22 ธ.ค. ▸ ถูกปฏิเสธ (เช่น ตัดการเชื่อมแล้ว) แต่ใบยังรออยู่ ⇒ การ์ดคงไว้ให้กดยกเลิกได้ · ปิดไปแล้วเท่านั้นจึงเอาออก ◂
      if (res.ok || res.closed) updateProposals((ps) => ps.filter((p) => p.id !== id));
      setArmedId((a) => (a === id ? null : a));
      if (res.ok) {
        setNotice(res.note);
        emitProposalDone(1); // ACC T7.9 ▸ การ์ดบนหน้าโหลดใหม่เอง (ไม่ต้องรีโหลดหน้า) ◂
      } else if (res.closed) setError(res.note);
      else noteCard(id, res.note);
      setBusyId(null);
    });
  }

  // ACC T7.6 ▸ ยืนยันทั้งชุด (ชุดปิดเดือน/แก้ข้อค้นพบ) — มีรายการกลับไม่ได้ = 2 จังหวะ ◂
  function confirmBatch(batchId: string, hasIrreversible: boolean) {
    const key = `batch:${batchId}`;
    if (busyId) return;
    if (hasIrreversible && armedId !== key) {
      setArmedId(key);
      setError(null);
      setNotice(null);
      return;
    }
    setBusyId(key);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await confirmProposalBatchAction(batchId, { ...(hasIrreversible ? { confirm2x: true } : {}), ackCodes: acks });
      if (res.needsSecondConfirm) {
        setArmedId(key);
        setBusyId(null);
        return;
      }
      const done = new Set(res.items.filter((i) => i.ok).map((i) => i.id));
      updateProposals((ps) => ps.filter((p) => !done.has(p.id)));
      setCardNotes((n) => ({ ...n, ...Object.fromEntries(res.items.filter((i) => !i.ok).map((i) => [i.id, i.note])) }));
      setArmedId(null);
      emitProposalDone(done.size); // ACC T7.9 ◂
      // ACC T7c ▸ ใบที่ไม่ได้ทำเพราะขึ้นกับใบที่ล้ม — บอกชื่อใบและเหตุผลในข้อความผล (ใบยังรอยืนยันบนการ์ด) ◂
      const dep = res.items.filter((i) => i.dependencySkipped).map((i) => i.note);
      if (res.ok) setNotice(res.note);
      else setError(dep.length ? `${res.note} — ${dep.join(" · ")}` : res.note);
      setBusyId(null);
    });
  }

  function reject(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await rejectProposalAction(id);
      window.dispatchEvent(new Event("app:badges-refresh")); // MCP ▸ ตัวเลขบนปุ่มเลขาลดตามทันที ◂
      updateProposals((ps) => ps.filter((p) => p.id !== id));
      setArmedId((a) => (a === id ? null : a));
      setNotice(res.note);
      setBusyId(null);
    });
  }

  // กดปุ่ม "ทำทั้งหมด" บนการ์ดแผน — hasDestructive ต้อง 2 จังหวะ (arm ก่อน กดซ้ำจึงทำจริง)
  function onConfirmPlan(p: PendingPlan) {
    if (busyId) return;
    if (p.hasDestructive && armedId !== p.id) {
      setArmedId(p.id);
      noteCard(p.id, "");
      setError(null);
      setNotice(null);
      return;
    }
    doConfirmPlan(p.id, p.hasDestructive);
  }

  function doConfirmPlan(id: string, confirm2x: boolean) {
    setBusyId(id);
    noteCard(id, "");
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await confirmPlanAction(id, confirm2x ? { confirm2x: true } : undefined);
      // server ยังกันชั้นสอง (เผื่อ flag ฝั่ง client ไม่ตรง) → arm ไว้ ไม่ลบการ์ด
      if (res.needsSecondConfirm) {
        setArmedId(id);
        setBusyId(null);
        return;
      }
      if (res.ok || res.closed) setPlans((ps) => ps.filter((p) => p.id !== id)); // แผนที่ยังรออยู่คงการ์ดไว้ (แบบเดียวกับข้อเสนอ)
      setArmedId((a) => (a === id ? null : a));
      if (res.ok) setNotice(res.note);
      else if (res.closed) setError(res.note);
      else noteCard(id, res.note);
      setBusyId(null);
    });
  }

  function rejectPlanCard(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await rejectPlanAction(id);
      setPlans((ps) => ps.filter((p) => p.id !== id));
      setArmedId((a) => (a === id ? null : a));
      setNotice(res.note);
      setBusyId(null);
    });
  }

  const allProposals = [...proposals, ...keyProposals];

  if (!state) {
    return <p className="py-6 text-center text-sm text-[color:var(--color-muted)]">กำลังโหลด…</p>;
  }

  if (!state.enabled) {
    return (
      <div className="card text-center">
        <div className="text-sm font-medium">เร็ว ๆ นี้</div>
        <p className="mt-1 text-xs text-[color:var(--color-muted)]">
          ผู้ช่วย AI จะช่วยตอบคำถามและแนะนำระบบให้คุณ กำลังจะเปิดให้ใช้เร็ว ๆ นี้
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <AiQuotaBar quota={state.quota} />
      {/* MCP ▸ ส่วนที่เลื่อน = ข้อความ + การ์ดยืนยัน + ผลลัพธ์ · ช่องพิมพ์ด้านล่างอยู่กับที่เสมอ (แผงสูงไม่เกินจอ — ดู AiDock) ◂ */}
      <div ref={scrollRef} data-testid="ai-scroll" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <div className="flex max-h-[50vh] min-h-40 shrink-0 flex-col gap-2 overflow-y-auto">
        {messages.length === 0 && (
          <p className="py-6 text-center text-sm text-[color:var(--color-muted)]">
            สวัสดีครับ ถามเรื่องการใช้งาน ให้ช่วยคิดเรื่องธุรกิจ หรือสั่งให้ช่วยทำรายการแทนได้เลย
          </p>
        )}
        {messages.map((m, idx) => (
          <div key={m.id} className="flex flex-col gap-1">
            <div
              className={
                m.role === "USER"
                  ? "ml-8 self-end rounded-2xl rounded-br-sm bg-[color:var(--color-ink)] px-3 py-2 text-sm text-[color:var(--color-surface)]"
                  : "mr-8 self-start whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-[color:var(--color-surface-2)] px-3 py-2 text-sm"
              }
            >
              {m.images && m.images.length > 0 && (
                <div className="mb-1 flex flex-wrap gap-1">
                  {m.images.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={src}
                      alt={`รูปแนบ ${i + 1}`}
                      className="h-16 w-16 rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
              {m.content}
            </div>
            {/* ตัวเลือกจาก ask_clarify — แสดงเฉพาะข้อความล่าสุด · กด = ส่ง value เป็นข้อความถัดไป */}
            {m.clarify && m.clarify.options.length > 0 && idx === messages.length - 1 && (
              <div className="mr-8 flex flex-wrap gap-2">
                {m.clarify.options.map((opt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => send(opt.value)}
                    disabled={pending}
                    className="btn btn-ghost min-h-[40px] border border-[color:var(--color-ink)] disabled:opacity-50"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
            {/* feedback 👍👎 ใต้คำตอบ AI — กด 👍 ส่งทันที · กด 👎 เปิดช่องหมายเหตุ (optional) แล้วส่ง */}
            {m.role === "ASSISTANT" && (
              feedbackGiven[m.id] ? (
                <div className="mr-8 text-xs text-[color:var(--color-muted)]">ขอบคุณครับ 🙏</div>
              ) : feedbackNoteId === m.id ? (
                <div className="mr-8 flex flex-col gap-1.5">
                  <textarea
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    rows={2}
                    placeholder="บอกหน่อยได้ไหมว่าตรงไหนควรดีขึ้น (ไม่บังคับ)"
                    className="resize-none rounded-lg border px-2.5 py-1.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => sendFeedback(m, idx, "DOWN", feedbackNote)}
                      disabled={feedbackBusyId === m.id}
                      className="btn btn-primary min-h-[36px] px-3 text-sm disabled:opacity-50"
                    >
                      {feedbackBusyId === m.id ? "กำลังส่ง…" : "ส่งความเห็น"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setFeedbackNoteId(null); setFeedbackNote(""); }}
                      disabled={feedbackBusyId === m.id}
                      className="btn btn-ghost min-h-[36px] px-3 text-sm disabled:opacity-50"
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mr-8 flex gap-1">
                  <button
                    type="button"
                    onClick={() => sendFeedback(m, idx, "UP")}
                    disabled={feedbackBusyId === m.id}
                    aria-label="คำตอบนี้ดี"
                    className="btn btn-ghost min-h-[32px] px-2 text-sm disabled:opacity-50"
                  >
                    👍
                  </button>
                  <button
                    type="button"
                    onClick={() => { setFeedbackNoteId(m.id); setFeedbackNote(""); }}
                    disabled={feedbackBusyId === m.id}
                    aria-label="คำตอบนี้ยังไม่ดี"
                    className="btn btn-ghost min-h-[32px] px-2 text-sm disabled:opacity-50"
                  >
                    👎
                  </button>
                </div>
              )
            )}
          </div>
        ))}
        {pending && !busyId && (
          <div className="mr-8 self-start rounded-2xl rounded-bl-sm bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-muted)]">
            กำลังคิด…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* ACC T7.6 ▸ หัวชุดข้อเสนอ: รายการทั้งหมด + ปุ่มยืนยันทั้งชุด (ยืนยันทีละใบที่การ์ดของใบนั้น) ◂ */}
      {[...new Map(allProposals.filter((p) => p.fence?.batch).map((p) => [p.fence!.batch!.id, p.fence!.batch!])).values()].map((b) => {
        const items = allProposals.filter((p) => p.fence?.batch?.id === b.id);
        if (items.length < 2) return null; // ชุดใบเดียว = การ์ดของใบนั้นพอ (ไม่ต้องมีปุ่มทั้งชุดซ้ำ)
        const irr = items.some((p) => p.risk === "DESTRUCTIVE");
        const key = `batch:${b.id}`;
        const armed = armedId === key;
        return (
          <div key={key} data-testid="ai-batch-card" className="rounded-xl border bg-[color:var(--color-surface-2)] p-3" style={{ borderColor: "var(--color-ink)" }}>
            <div className="text-xs font-medium" style={{ color: "var(--color-muted)" }}>ชุดข้อเสนอ · {items.length} รายการรอยืนยัน</div>
            <p className="mt-1 text-sm font-semibold">{b.title}</p>
            <ol className="mt-1 list-decimal pl-5 text-xs" style={{ color: "var(--color-muted)" }}>
              {items.map((p) => (
                <li key={p.id} className="whitespace-pre-wrap break-words">{p.summary}{p.risk === "DESTRUCTIVE" ? " (ย้อนกลับไม่ได้)" : ""}</li>
              ))}
            </ol>
            <button
              type="button"
              data-testid="ai-batch-confirm-all"
              onClick={() => confirmBatch(b.id, irr)}
              disabled={busyId === key}
              className="btn btn-primary mt-3 min-h-[44px] w-full disabled:opacity-50"
              style={irr && armed ? { background: "var(--color-danger)", color: "var(--color-surface)" } : undefined}
            >
              {busyId === key ? "กำลังทำ…" : irr ? (armed ? `แน่ใจนะ? มีรายการที่ย้อนไม่ได้ กดอีกครั้ง` : `ยืนยันทั้งชุด (${items.length})`) : `ยืนยันทั้งชุด (${items.length})`}
            </button>
          </div>
        );
      })}

      {/* การ์ดยืนยัน — AI เสนอ user ตัดสินใจ · DESTRUCTIVE = ยืนยัน 2 จังหวะ */}
      {allProposals.map((p) => {
        const destructive = p.risk === "DESTRUCTIVE";
        const armed = armedId === p.id;
        const send = p.confirmKind === "send"; // ประเภทจากเซิร์ฟเวอร์ — จอไม่เดาจากชื่อชนิดงาน
        const confirmLabel =
          busyId === p.id
            ? "กำลังทำ…"
            : destructive && send
              ? t(armed ? "confirmSendAgain" : "confirmSend")
            : destructive
              ? armed
                ? p.fence?.irreversible
                  ? "แน่ใจนะ? ย้อนกลับไม่ได้ กดอีกครั้ง"
                  : p.neutralConfirm
                    ? "ยืนยันอีกครั้งเพื่อดำเนินการ"
                    : "แน่ใจนะ? ลบถาวร กดอีกครั้ง"
                : p.fence?.irreversible
                  ? `ยืนยัน${p.fence.irreversible.titleTh}`
                  : p.neutralConfirm
                    ? `ยืนยัน${p.neutralConfirm}`
                    : "ยืนยันลบ/ยกเลิก"
              : "ยืนยันทำเลย";
        return (
          <div
            key={p.id}
            className="rounded-xl border bg-[color:var(--color-surface-2)] p-3"
            style={destructive ? { borderColor: "var(--color-danger)" } : { borderColor: "var(--color-ink)" }}
            data-testid={p.origin ? "ai-key-room-card" : undefined}
          >
            {p.origin && (
              <div className="mb-1 text-xs font-semibold" data-testid="ai-card-origin">
                {p.origin}
              </div>
            )}
            <div
              className="text-xs font-medium"
              style={destructive ? { color: "var(--color-danger)" } : { color: "var(--color-muted)" }}
            >
              {destructive ? (send ? t("sendTitle") : p.fence?.irreversible ? "ผู้ช่วยขอยืนยันสองชั้น — งานนี้ย้อนกลับไม่ได้" : p.neutralConfirm ? `ผู้ช่วยขอยืนยันสองชั้น: ${p.neutralConfirm}` : "ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร") : "ผู้ช่วยขอยืนยันก่อนทำ"}
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{p.summary}</p>
            {p.fence?.irreversible && (
              <div data-testid="ai-fence-irreversible" className="mt-2 rounded-lg border p-2 text-xs" style={{ borderColor: "var(--color-danger)" }}>
                <div className="font-semibold" style={{ color: "var(--color-danger)" }}>{p.fence.irreversible.titleTh}</div>
                <div className="mt-0.5">สิ่งที่จะเกิด: {p.fence.irreversible.whatTh}</div>
                <div className="mt-0.5">ย้อนไม่ได้: {p.fence.irreversible.cannotUndoTh}</div>
              </div>
            )}
            {(p.fence?.warnings ?? []).length > 0 && (
              <div data-testid="ai-fence-warnings" className="mt-2 space-y-1.5 text-xs">
                {p.fence!.warnings.map((w) => {
                  const on = (acks[p.id] ?? []).includes(w.code);
                  return (
                    <div key={w.code} className="rounded-lg border p-2" style={{ borderColor: "var(--color-tag-amber)" }}>
                      <div>{w.messageTh}</div>
                      {w.lawTh && <div className="mt-0.5" style={{ color: "var(--color-muted)" }}>อ้างอิง: {w.lawTh}</div>}
                      {w.needsAck && (
                        <label className="mt-1 flex min-h-[32px] items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            data-testid={`ai-ack-${w.code}`}
                            checked={on}
                            onChange={(e) =>
                              setAcks((a) => ({ ...a, [p.id]: e.target.checked ? [...(a[p.id] ?? []), w.code] : (a[p.id] ?? []).filter((c) => c !== w.code) }))
                            }
                          />
                          รับทราบคำเตือนนี้และทำต่อ
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {cardNotes[p.id] && (
              <p role="alert" data-testid="ai-card-note" className="mt-2 break-words text-sm text-[color:var(--color-danger)]">{cardNotes[p.id]}</p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onConfirm(p)}
                disabled={busyId === p.id}
                className={`btn min-h-[44px] flex-1 disabled:opacity-50 ${destructive ? "" : "btn-primary"}`}
                style={
                  destructive && armed
                    ? { background: "var(--color-danger)", color: "var(--color-surface)" }
                    : destructive
                      ? { borderColor: "var(--color-danger)", color: "var(--color-danger)" }
                      : undefined
                }
              >
                {confirmLabel}
              </button>
              <button
                type="button"
                onClick={() => reject(p.id)}
                disabled={busyId === p.id}
                className="btn btn-ghost min-h-[44px] disabled:opacity-50"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        );
      })}

      {/* การ์ดแผนหลายขั้น — แสดง title + ทุกขั้น + ปุ่มยืนยันครั้งเดียว "ทำทั้งหมด" · hasDestructive = 2 จังหวะแดง */}
      {plans.map((pl) => {
        const destructive = pl.hasDestructive;
        const armed = armedId === pl.id;
        const send = pl.confirmKind === "send";
        const confirmLabel =
          busyId === pl.id
            ? "กำลังทำ…"
            : destructive && send
              ? t(armed ? "confirmSendAgain" : "confirmPlanSend")
            : destructive && pl.confirmKind === "important"
              ? t(armed ? "confirmAgain" : "confirmPlanImportant")
            : destructive
              ? armed
                ? "แน่ใจนะ? มีลบถาวร กดอีกครั้ง"
                : "ทำทั้งหมด (มีลบ/ยกเลิก)"
              : "ทำทั้งหมด";
        return (
          <div
            key={pl.id}
            className="rounded-xl border bg-[color:var(--color-surface-2)] p-3"
            style={destructive ? { borderColor: "var(--color-danger)" } : { borderColor: "var(--color-ink)" }}
          >
            <div
              className="text-xs font-medium"
              style={destructive ? { color: "var(--color-danger)" } : { color: "var(--color-muted)" }}
            >
              {destructive ? send ? t("sendTitle") : pl.confirmKind === "important" ? t("planImportant") : "ผู้ช่วยขอยืนยันแผน (มีรายการลบ/ยกเลิกถาวร)" : "ผู้ช่วยเสนอแผนงาน — ยืนยันครั้งเดียว ทำต่อเนื่อง"}
              {pl.alsoSends && ` · ${t("alsoSends")}`}
            </div>
            <p className="mt-1 text-sm font-medium">{pl.title}</p>
            <PlanSteps steps={pl.steps} dangerLabel="ย้อนกลับไม่ได้" sendLabel={t("stepSend")} importantLabel={t("stepImportant")} aiSays={(text) => `ผู้ช่วยเขียนไว้ว่า: ${text}`} />
            {cardNotes[pl.id] && (
              <p role="alert" data-testid="ai-card-note" className="mt-2 break-words text-sm text-[color:var(--color-danger)]">{cardNotes[pl.id]}</p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onConfirmPlan(pl)}
                disabled={busyId === pl.id}
                className={`btn min-h-[44px] flex-1 disabled:opacity-50 ${destructive ? "" : "btn-primary"}`}
                style={
                  destructive && armed
                    ? { background: "var(--color-danger)", color: "var(--color-surface)" }
                    : destructive
                      ? { borderColor: "var(--color-danger)", color: "var(--color-danger)" }
                      : undefined
                }
              >
                {confirmLabel}
              </button>
              <button
                type="button"
                onClick={() => rejectPlanCard(pl.id)}
                disabled={busyId === pl.id}
                className="btn btn-ghost min-h-[44px] disabled:opacity-50"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        );
      })}

      {notice && (
        <p className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink)]">
          {notice}
        </p>
      )}
      {error && <p className="text-sm text-[color:var(--color-danger)]">{error}</p>}
      </div>

      {/* รูปที่แนบไว้ (รอส่ง) — แตะกากบาทเพื่อลบ */}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((src, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`แนบ ${i + 1}`} className="h-16 w-16 rounded-lg object-cover" />
              <button
                type="button"
                onClick={() => removeImage(i)}
                aria-label="ลบรูป"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--color-ink)] text-xs text-[color:var(--color-surface)]"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => onPickImages(e.target.files)}
      />

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="แนบรูป"
          className="btn btn-ghost min-h-[44px] px-3"
        >
          รูป
        </button>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="พิมพ์ข้อความ…"
          className="min-h-[44px] flex-1 resize-none rounded-xl border px-3 py-2.5 text-base"
        />
        <button
          type="submit"
          disabled={pending || (!text.trim() && images.length === 0)}
          className="btn btn-primary min-h-[44px] disabled:opacity-50"
        >
          ส่ง
        </button>
      </form>
    </div>
  );
}

/**
 * แถบโควตาผู้ช่วย AI — โผล่เมื่อใช้ไปแล้วเกินครึ่งเท่านั้น (ไม่รก · เจ้าของร้านทั่วไปไม่ต้องเห็นตัวเลขทุกวัน)
 * ใกล้เต็ม = สีส้ม + บอกเวลาที่โควตากลับมา · ลดชั้นโมเดลแล้ว = บอกตรง ๆ ว่ายังคุยได้แต่ตอบสั้นลง
 */
function AiQuotaBar({ quota }: { quota: AiQuotaView | null }) {
  // โชว์เฉพาะตอนที่มีเรื่องต้องบอก: เครดิตหมด หรือใกล้หมด (ปกติ = หน้าสะอาด ไม่ยัดตัวเลข)
  if (!quota || (!quota.empty && !quota.low)) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2 text-xs">
      <span className={quota.empty ? "font-medium text-[color:var(--color-danger)]" : "font-medium text-amber-600"}>
        {quota.empty
          ? "เครดิตผู้ช่วย AI หมดแล้ว"
          : `เครดิตใกล้หมด เหลือ ${quota.balanceUsd} (สลับโหมดประหยัดอัตโนมัติ)`}
      </span>
      <a href="/app/settings/credit" className="shrink-0 font-medium text-[color:var(--color-accent)] underline">
        เติมเครดิต
      </a>
    </div>
  );
}
