// จอแชท (id = conversationId) — bubble USER/ASSISTANT + การ์ด proposal + แนบรูป + SSE
// ส่งผ่าน sendChat() (SSE) · ระหว่างรอโชว์ "กำลังคิด…" · error = bubble แดง + ปุ่มส่งใหม่
// รอบแก้ 22 ธ.ค.: ห้องของแอปที่เชื่อม OAuth (`u~…` — ดูจากรหัสไม่รู้) = แบบเดียวกัน: กล่องรออนุมัติส่ง ?ro=1 · ทางอื่นรู้จาก `readOnly`/`origin` ของเซิร์ฟเวอร์
// MCP มือถือ (20 ธ.ค.): ห้องของคีย์ API (ผู้ช่วยภายนอก · รหัส `k~<keyId>~…` หรือ ?ro=1 จากกล่องรออนุมัติ) = อ่านอย่างเดียว —
//   ไม่มีช่องพิมพ์/แนบ/ปุ่มชวนเริ่ม · หัวจอ = ป้ายที่มา (?title= หรือ origin ของข้อเสนอ) · ย้อนกลับ = จอก่อนหน้า
//   ยืนยันแล้วเซิร์ฟเวอร์ตอบไม่ผ่าน (ok:false เช่น ข้อมูลเปลี่ยนหลังเสนอ) ⇒ การ์ดยังรออยู่ + แสดงเหตุผล แล้วโหลดรายการใหม่ (ไม่ทำเป็นว่าเสร็จ)
// MOBILE-CARDS (22 ธ.ค.): อนุมัติผ่าน useApprovalFlow ตัวเดียวกับกล่องรออนุมัติ/ห้องงาน (ยังยิงเส้นเดิม /api/mobile/proposals/confirm) —
//   การ์ดหลายบรรทัด/ยาว = เปิดใบเต็ม เลื่อนถึงท้ายก่อนปุ่มอนุมัติจะกดได้ · งาน DESTRUCTIVE = ยืนยันครั้งที่ 2 ในใบเต็มอีกครั้ง (confirm2x) · ส่ง `seenFull`
//   (เซิร์ฟเวอร์เก่าไม่สนใจช่องนี้)
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/src/components/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import { ApiError, ChatStreamError, api, apiErrorText, sendChat } from "@/src/api/client";
import { useT } from "@/src/i18n";
import { confirmKindOf, DEFAULT_SECRETARY_NAME, isExternalOrigin, isNonMemberConversation, moduleOfKind, needsFullCard, originOf, secPostId, type ApprovalItem, type ApproveRes, type Origin } from "@/src/api/secretary";
import { useApprovalFlow, type ApprovalActions, type ApprovalDone, type ApprovalIds } from "@/src/components/secretary/ApprovalCard";
import { originText } from "@/src/components/secretary/labels";
import { ChatBubble } from "@/src/components/chat/ChatBubble";
import { ProposalCard, type ProposalView } from "@/src/components/chat/ProposalCard";
import { TypingIndicator } from "@/src/components/chat/TypingIndicator";
import { C, R, S } from "@/src/theme";
import { PageColumn } from "@/src/components/ui/page";
import { useBrand } from "@/src/lib/brand";

type Message = { key: string; role: "USER" | "ASSISTANT"; content: string; images?: string[] };
type ServerMessage = { id?: string; role: "USER" | "ASSISTANT"; content: string; images?: string[] };

/** testID ของใบเต็ม/ชีตยืนยัน (การ์ดของจอนี้ = ProposalCard) */
const AP_IDS: ApprovalIds = {
  card: "chat-approval",
  approve: "chat-approve",
  reject: "chat-reject",
  edit: "chat-edit",
  why: "chat-why",
  auto: "chat-auto",
  steps: "chat-steps",
  step: "chat-step",
  confirm2x: "chat-confirm2x",
  rejectSheet: "chat-reject-sheet",
  editSheet: "chat-edit-sheet",
  full: "chat-full",
};
/** การ์ดของจอนี้ → รูปกลางของการอนุมัติ (สิทธิ์ให้เซิร์ฟเวอร์ตัดสินตอนกด) */
const toItem = (p: ProposalView): ApprovalItem => ({
  type: "proposal",
  id: p.id,
  kind: p.kind,
  module: moduleOfKind(p.kind),
  summary: p.summary,
  destructive: p.risk === "DESTRUCTIVE",
  confirmKind: p.confirmKind ?? null,
  money: false,
  customerFacing: false,
  piiExport: false,
  why: null,
  editable: false,
  input: null,
  edited: false,
  canApprove: true,
  at: "",
  kindLabel: p.kindLabel ?? null,
  origin: p.origin ?? null,
});

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

// รวมทุกอย่างเป็น item เดียวเพื่อ render ใน FlatList inverted (ล่าสุดล่าง)
type Item =
  | { kind: "msg"; key: string; msg: Message }
  | { kind: "typing"; key: string; label: string }
  | { kind: "proposal"; key: string; p: ProposalView }
  | { kind: "error"; key: string; text: string };

export default function ChatScreen() {
  const tr = useT(); // ข้อความกลางเมื่อ SSE error ไม่มี message (จอ 1.0 ยังฝังไทยส่วนอื่นตามเดิม)
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const brand = useBrand();
  const params = useLocalSearchParams<{ id: string; title?: string; chips?: string; ro?: string; fresh?: string }>();
  const conversationId = params.id;
  const [serverReadOnly, setServerReadOnly] = useState(false);
  const readOnly = params.ro === "1" || serverReadOnly || isNonMemberConversation(conversationId); // (b) k~ + s~ ตรงกับเซิร์ฟเวอร์
  // ห้องเดิม: ยังไม่รู้ว่าดูอย่างเดียวไหมจนกว่าจะได้คำตอบแรกของ messages ⇒ ยังไม่วาดช่องพิมพ์ · ห้องที่เพิ่งสร้าง (fresh / ห้องทักที่ส่ง chips) = พิมพ์ได้ทันที
  const [accessKnown, setAccessKnown] = useState(!conversationId || params.fresh === "1" || !!params.chips);
  const canCompose = accessKnown && !readOnly;
  const [originLabel, setOriginLabel] = useState<string | null>(null);
  // ห้องดูอย่างเดียว: ป้ายที่มามาก่อนชื่อห้อง — เปิดจากรายการแชทหรือกล่องรออนุมัติได้หัวจอเดียวกัน
  const title = params.title?.trim() ? params.title : null;
  const headerTitle = readOnly ? (originLabel ?? title ?? tr("sec.origin.keyUnknown")) : (title ?? "แชท");

  // ปุ่มชวนเริ่ม (welcome) — parse ครั้งเดียวจาก param · เพี้ยน = ไม่โชว์
  const [chips] = useState<string[]>(() => {
    try {
      const raw = params.chips;
      if (typeof raw === "string" && raw) {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) return arr.filter((x): x is string => typeof x === "string");
      }
    } catch {
      /* chips เพี้ยน — ข้าม */
    }
    return [];
  });
  const [chipsHidden, setChipsHidden] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [proposals, setProposals] = useState<ProposalView[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [statusLabel, setStatusLabel] = useState("กำลังคิด…");
  const [error, setError] = useState<string | null>(null);
  // proposal actions
  const [busyId, setBusyId] = useState<string | null>(null);
  /** ผลที่ต้องบอกหลังการ์ดหายไปแล้ว (ถูกจัดการที่อื่น) — แยกจาก error ของการส่งข้อความ (อันนั้นมีปุ่มส่งใหม่) */
  const [notice, setNotice] = useState<string | null>(null);
  // ข้อความล่าสุดที่ส่งไม่สำเร็จ (สำหรับปุ่ม "ส่งใหม่")
  const [failed, setFailed] = useState<{ text: string; images: string[] } | null>(null);

  /** คืนรหัสที่ยังรออยู่ (null = โหลดไม่ได้) */
  const loadProposals = useCallback(async (): Promise<string[] | null> => {
    try {
      const res = await api<{ proposals: { id: string; kind?: string; kindLabel?: string; summary: string; risk: "NORMAL" | "DESTRUCTIVE"; confirmKind?: unknown; origin?: unknown }[] }>(
        "/api/mobile/proposals?conversationId=" + encodeURIComponent(conversationId),
      );
      const o = res.proposals.map((p) => originOf(p.origin)).find((x) => !!x);
      if (o) {
        setOriginLabel(originText(tr, o));
        if (isExternalOrigin(o)) setServerReadOnly(true);
      }
      setProposals((prev) => {
        // คงสถานะ resolved/note ของการ์ดเดิมไว้ (server ส่งเฉพาะ PENDING) · การ์ดที่ยังรออยู่คงเหตุผลล่าสุด (note) ไว้
        const done = prev.filter((p) => p.resolved);
        const doneIds = new Set(done.map((p) => p.id));
        const noteOf = new Map(prev.filter((p) => !p.resolved && p.note).map((p) => [p.id, p.note]));
        const fresh = res.proposals.filter((p) => !doneIds.has(p.id)).map((p) => ({ id: p.id, kind: p.kind ?? "", kindLabel: p.kindLabel ?? null, origin: originOf(p.origin), summary: p.summary, risk: p.risk, confirmKind: confirmKindOf(p.confirmKind), ...(noteOf.has(p.id) ? { note: noteOf.get(p.id) } : {}) }));
        return [...done, ...fresh];
      });
      return res.proposals.map((p) => p.id);
    } catch {
      return null; // โหลด proposal พลาด — ไม่ขวางแชท
    }
  }, [conversationId]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api<{ messages: ServerMessage[]; readOnly?: boolean; origin?: unknown }>(
          "/api/mobile/conversations/" + conversationId + "/messages",
        );
        if (res.readOnly === true) setServerReadOnly(true);
        const from = originOf(res.origin);
        if (from) setOriginLabel(originText(tr, from));
        setAccessKnown(true);
        setMessages(
          res.messages.map((m, i) => ({
            key: m.id ?? "s-" + i,
            role: m.role,
            content: m.content,
            images: m.images,
          })),
        );
      } catch (e) {
        setError(apiErrorText(e));
        // โหลดข้อความพลาด ⇒ ไม่ทิ้งคนไว้กับจอที่พิมพ์ไม่ได้ · ห้องดูอย่างเดียวที่รู้จากรหัส/ลิงก์ยังซ่อนช่องพิมพ์ · ห้องของแอปที่เชื่อม เซิร์ฟเวอร์ปฏิเสธการส่ง (409) อยู่แล้ว
        setAccessKnown(true);
      } finally {
        setLoading(false);
      }
      await loadProposals();
    })();
  }, [conversationId, loadProposals]);

  async function pickImage() {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("ต้องอนุญาตให้เข้าถึงรูปภาพก่อนถึงจะแนบได้");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.5,
    });
    if (res.canceled) return;
    const asset = res.assets[0];
    if (!asset?.base64) return;
    // base64 → bytes โดยประมาณ (len * 3/4) เพื่อคุมไม่เกิน 2MB
    if (asset.base64.length * 0.75 > MAX_IMAGE_BYTES) {
      setError("รูปใหญ่เกิน 2MB ลองเลือกรูปที่เล็กลง");
      return;
    }
    const mime = asset.mimeType ?? "image/jpeg";
    setImages((imgs) => [...imgs, `data:${mime};base64,${asset.base64}`]);
  }

  function removeImage(idx: number) {
    setImages((imgs) => imgs.filter((_, i) => i !== idx));
  }

  async function doSend(sendText: string, imgs: string[]) {
    setError(null);
    setNotice(null);
    setSending(true);
    setStatusLabel("กำลังคิด…");
    try {
      const result = await sendChat(
        {
          conversationId,
          text: sendText,
          ...(imgs.length ? { imageUrls: imgs } : {}),
        },
        (ev) => {
          if (ev.type === "status") setStatusLabel(ev.label);
        },
      );
      const reply = result?.reply;
      if (reply) {
        setMessages((m) => [...m, { key: "a-" + Date.now(), role: "ASSISTANT", content: reply }]);
      }
      await loadProposals();
    } catch (e) {
      // ผิดพลาด — โชว์ bubble แดง + ปุ่มส่งใหม่ (เก็บข้อความไว้ retry)
      // SSE error (§Z.4): ข้อความไทยของ server (`message`) · ไม่มี ⇒ ข้อความกลางของ i18n
      setError(e instanceof ChatStreamError ? (e.detail ?? tr("chat.sse.error")) : apiErrorText(e));
      if (e instanceof ApiError && e.code === "system_room") {
        // ห้องดูอย่างเดียว (เซิร์ฟเวอร์ปฏิเสธ) ⇒ ซ่อนช่องพิมพ์ · ไม่มีปุ่มส่งใหม่ (ส่งกี่ครั้งก็ถูกปฏิเสธ)
        setServerReadOnly(true);
        setFailed(null);
      } else setFailed({ text: sendText, images: imgs });
    } finally {
      setSending(false);
    }
  }

  function send() {
    const t = text.trim();
    const imgs = images;
    if ((!t && imgs.length === 0) || sending) return;
    const sendText = t || "ช่วยอ่านรูป/ใบเสร็จนี้ให้หน่อย";
    setText("");
    setImages([]);
    setFailed(null);
    setChipsHidden(true);
    setMessages((m) => [
      ...m,
      { key: "u-" + Date.now(), role: "USER", content: sendText, images: imgs.length ? imgs : undefined },
    ]);
    void doSend(sendText, imgs);
  }

  // แตะปุ่มชวนเริ่ม = ส่งข้อความนั้นผ่าน flow ปกติ + ซ่อนแถวปุ่ม
  function sendChip(chipText: string) {
    if (sending) return;
    setChipsHidden(true);
    setFailed(null);
    setMessages((m) => [...m, { key: "u-" + Date.now(), role: "USER", content: chipText }]);
    void doSend(chipText, []);
  }

  function retry() {
    if (!failed || sending) return;
    const f = failed;
    setError(null);
    setFailed(null);
    void doSend(f.text, f.images);
  }

  // ── proposal confirm/reject ──
  const actions: ApprovalActions = useMemo(
    () => ({
      // เส้นเดิมของห้องแชท 1.0 — การ์ดแสดงข้อความทั้งใบ (ใบยาวผ่านใบเต็มแล้ว) ⇒ seenFull เสมอ
      approve: async (item, confirm2x) => {
        const res = await api<ApproveRes & { resultNote?: string }>("/api/mobile/proposals/confirm", { body: { id: item.id, seenFull: true, ...(confirm2x ? { confirm2x: true } : {}) } });
        const note = res.resultNote ?? res.note;
        return { ...res, ok: res.ok === true && !res.needsSecondConfirm, note };
      },
      // เส้นเดียวกับกล่องรออนุมัติ/ห้องงาน — รับหมายเหตุ + "จำเป็นกฎ" จริง และบอกเหตุเมื่อตีกลับไม่ได้ (เส้น 1.0 `proposals/reject` ทิ้งทั้งสองอย่าง)
      reject: (item, body) => secPostId("secretary/proposals/[id]/reject", item.id, body),
      edit: async () => ({ ok: false }),
    }),
    [],
  );
  const onDone: ApprovalDone = useCallback(
    (item, result, note) => {
      // อนุมัติ/ตีกลับแล้ว = การ์ดคงอยู่พร้อมผลของมันเอง (คนละข้อความ คนละสี) · ไม่ผ่าน = โหลดใหม่ (หายไป = ถูกจัดการแล้ว ⇒ บอกท้ายจอ · ยังรอ = คงไว้พร้อมเหตุผล)
      if (result === "approved" || result === "rejected") {
        setNotice(null);
        setProposals((ps) => ps.map((p) => (p.id === item.id ? { ...p, resolved: true, outcome: result, note: note ?? undefined } : p)));
      } else
        void loadProposals().then((live) => {
          if (live && !live.includes(item.id)) setNotice(note || tr("sec.inbox.detail.gone"));
        });
    },
    [loadProposals, tr],
  );
  const flow = useApprovalFlow({ actions, onDone, name: DEFAULT_SECRETARY_NAME, ids: AP_IDS });

  /** ปุ่ม "ไม่ทำ" บนการ์ด = ตีกลับทันทีแบบไม่มีหมายเหตุ · ไม่ผ่าน = การ์ดยังรออยู่พร้อมเหตุผลของเซิร์ฟเวอร์ */
  async function onReject(p: ProposalView) {
    const id = p.id;
    if (busyId || flow.busyId) return;
    setBusyId(id);
    try {
      const r = await secPostId("secretary/proposals/[id]/reject", id, { remember: "JOB" });
      if (r.ok !== true) throw new Error(tr("sec.room.ap.err"));
      onDone(toItem(p), "rejected", tr("sec.room.ap.rejected"));
    } catch (e) {
      const msg = e instanceof ApiError ? apiErrorText(e) : tr("sec.room.ap.err");
      setProposals((ps) => ps.map((x) => (x.id === id ? { ...x, note: msg } : x)));
      onDone(toItem(p), "failed", msg);
    } finally {
      setBusyId(null);
    }
  }

  // ประกอบ item ตามลำดับเวลา แล้วกลับด้านให้ FlatList inverted
  const items: Item[] = [
    ...messages.map<Item>((m) => ({ kind: "msg", key: m.key, msg: m })),
    ...(sending ? [{ kind: "typing", key: "typing", label: statusLabel } as Item] : []),
    ...proposals.map<Item>((p) => ({ kind: "proposal", key: "p-" + p.id, p })),
    ...(error && failed && !sending ? [{ kind: "error", key: "err", text: error } as Item] : []),
  ];
  const reversed = items.slice().reverse();

  function renderItem({ item }: { item: Item }) {
    if (item.kind === "msg") {
      return <ChatBubble role={item.msg.role} content={item.msg.content} images={item.msg.images} />;
    }
    if (item.kind === "typing") return <TypingIndicator label={item.label} />;
    if (item.kind === "proposal") {
      return (
        <ProposalCard
          proposal={{ ...item.p, note: item.p.resolved ? item.p.note : (flow.notes[item.p.id] ?? item.p.note) }}
          long={!readOnly && needsFullCard(toItem(item.p))} // ห้องดูอย่างเดียว = แสดงทั้งใบ (อนุมัติที่กล่องรออนุมัติ)
          busy={busyId === item.p.id || flow.busyId === item.p.id}
          onOpen={() => flow.openFull(toItem(item.p))}
          onConfirm={() => void flow.approve(toItem(item.p), false)}
          onReject={() => void onReject(item.p)}
          // รอบแก้ 21 ธ.ค. (f) ▸ ห้องดูอย่างเดียว: ไม่มีปุ่มยืนยัน/ไม่ทำแบบเดิม — ชี้ไปกล่องรออนุมัติ (มีด่านอ่านเต็ม + ที่มา)
          readOnly={readOnly ? { hint: tr("chat.readonly.proposalHint"), action: tr("chat.readonly.openInbox"), onOpen: () => router.push("/secretary/inbox") } : undefined}
        />
      );
    }
    return (
      <View style={styles.errorBubble}>
        <Text style={styles.errorText}>{item.text}</Text>
        <Pressable onPress={retry} style={styles.retryBtn}>
          <Text style={styles.retryText}>ส่งใหม่</Text>
        </Pressable>
      </View>
    );
  }

  const canSend = (text.trim().length > 0 || images.length > 0) && !sending;
  // โชว์ปุ่มชวนเริ่มเฉพาะตอนยังไม่เคยส่งข้อความ (ห้องทัก welcome มี 1 ข้อความ)
  const showChips = chips.length > 0 && !chipsHidden && messages.length <= 1;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <PageColumn>
      <View style={styles.header}>
        <Pressable
          onPress={() => (readOnly && router.canGoBack() ? router.back() : router.replace("/sessions"))}
          hitSlop={10}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {headerTitle}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={insets.top + 44}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={brand.accent} />
          </View>
        ) : (
          <FlatList
            data={reversed}
            keyExtractor={(it) => it.key}
            renderItem={renderItem}
            inverted
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            keyboardShouldPersistTaps="handled"
          />
        )}

        {error && !failed && <Text style={styles.errorBar}>{error}</Text>}
        {notice ? <Text testID="chat-notice" style={styles.errorBar}>{notice}</Text> : null}

        {readOnly ? (
          <Text testID="chat-readonly" style={[styles.readOnly, { paddingBottom: insets.bottom + S.sm }]}>
            {tr("chat.readonly.note")}
          </Text>
        ) : null}

        {canCompose && images.length > 0 && (
          <View style={styles.attachRow}>
            {images.map((src, i) => (
              <View key={i} style={styles.attachThumbWrap}>
                <Image source={{ uri: src }} style={styles.attachThumb} />
                <Pressable style={styles.attachRemove} onPress={() => removeImage(i)} hitSlop={6}>
                  <Text style={styles.attachRemoveText}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {canCompose && showChips && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {chips.map((c, i) => (
              <Pressable key={i} onPress={() => sendChip(c)} style={styles.chip}>
                <Text style={styles.chipText} numberOfLines={1}>{c}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {!canCompose ? null : (
        <View style={[styles.inputBar, { paddingBottom: insets.bottom + S.sm }]}>
          <Pressable onPress={pickImage} style={styles.clipBtn} hitSlop={6}>
            <Text style={styles.clip}>📎</Text>
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="พิมพ์ข้อความ…"
            placeholderTextColor={C.textFaint}
            style={styles.input}
            multiline
          />
          <Pressable
            onPress={send}
            disabled={!canSend}
            style={[styles.sendBtn, { backgroundColor: brand.accent }, !canSend && styles.disabled]}
          >
            {sending ? <ActivityIndicator color="#ffffff" size="small" /> : <FontAwesome6 name="paper-plane" size={16} color="#ffffff" solid />}
          </Pressable>
        </View>
        )}
      </KeyboardAvoidingView>
      </PageColumn>
      {flow.sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: S.sm,
    paddingVertical: S.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  backBtn: { width: 40, height: 32, alignItems: "center", justifyContent: "center" },
  backText: { color: C.text, fontSize: 30, lineHeight: 32 },
  headerTitle: { flex: 1, color: C.text, fontSize: 17, fontFamily: "IBMPlexSansThai_700Bold", textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  listContent: { padding: S.md, gap: 0 },
  sep: { height: S.sm },
  errorBubble: {
    alignSelf: "flex-start",
    backgroundColor: C.dangerDim,
    borderRadius: R.lg,
    borderBottomLeftRadius: R.sm,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
    marginRight: 40,
    gap: S.xs,
  },
  readOnly: {
    color: C.textDim,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: S.md,
    paddingTop: S.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  errorBar: { color: C.danger, fontSize: 13, paddingHorizontal: S.md, paddingBottom: S.sm },
  errorText: { color: C.text, fontSize: 14 },
  retryBtn: { alignSelf: "flex-start", backgroundColor: C.danger, borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: 6 },
  retryText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  chipsRow: { flexDirection: "row", gap: S.sm, paddingHorizontal: S.md, paddingBottom: S.sm },
  chip: {
    backgroundColor: C.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
    borderRadius: R.full,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },
  chipText: { color: C.text, fontSize: 14 },
  attachRow: { flexDirection: "row", flexWrap: "wrap", gap: S.sm, paddingHorizontal: S.md, paddingBottom: S.sm },
  attachThumbWrap: { position: "relative" },
  attachThumb: { width: 64, height: 64, borderRadius: R.md, backgroundColor: C.surfaceHi },
  attachRemove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: C.surfaceHi,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  attachRemoveText: { color: C.text, fontSize: 13, lineHeight: 15 },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: S.sm,
    paddingHorizontal: S.md,
    paddingTop: S.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  clipBtn: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  clip: { fontSize: 20 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    paddingHorizontal: S.md,
    paddingTop: S.sm,
    paddingBottom: S.sm,
    color: C.text,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: R.full,
    alignItems: "center",
    justifyContent: "center",
  },
  sendArrow: { color: "#ffffff", fontSize: 22, fontWeight: "700", lineHeight: 24 },
  disabled: { opacity: 0.4 },
});
