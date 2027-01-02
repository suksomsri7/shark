// หน้าแรกสมาชิก (จอ 1 · แท็บเล็ต: คอลัมน์กลางจอ `col`) — ค้นหา · ต้องทำวันนี้ · เปิดล่าสุด · ปุ่มหลัก "สแกนบัตรสมาชิก"
// ปุ่ม → คำสั่ง: ค้น=members.search · รอรับของ=rewards.redemptions.list · เปิดล่าสุด=members.brief · สแกน=/api/mobile/member/scan (ทางเดิม)
// 🔴 กล้อง (expo-camera) เป็นของเสริม: แอปรุ่นนี้ยังไม่มี native module ⇒ โหลดแบบ optional ไม่มี = โฟกัสช่องค้นหาให้พิมพ์รหัสบัตร
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type TextInput as RNTextInput, type ViewStyle } from "react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";
import { useFocusEffect } from "expo-router";
import { Glass, Icon, IconBtn, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Avatar, Empty, GhostButton, Heading, List, MbTopBar, Msg, Row } from "@/src/components/member/parts";
import { AddFab } from "@/src/components/ui/Fab";
import { FAB, FAB_GAP } from "@/src/components/ui/shell";
import { Text, TextInput } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { getTenantId } from "@/src/lib/session";
import { useTheme } from "@/src/theme/index";
import { size } from "@/src/theme/tokens";
import { isDenied, isHidden, isNoScope, isShopRefused, isSysMismatch, mbErrorText, memberApi, memberSystemId, type MemberRow } from "./api";
import { HeldStrip } from "./HeldStrip";
import { useMbT } from "./strings";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { clearEarnDenied } from "./api";
import { loadRecent, recentScope, tierLine, useMemberSystem } from "./util";

type CameraViewProps = { style?: object; facing?: "back" | "front"; barcodeScannerSettings?: { barcodeTypes: string[] }; onBarcodeScanned?: (e: { data: string }) => void };
type PermissionFn = () => Promise<{ granted: boolean }>;
type CameraModule = { CameraView?: ComponentType<CameraViewProps>; Camera?: { requestCameraPermissionsAsync?: PermissionFn }; requestCameraPermissionsAsync?: PermissionFn };
function loadCamera(): { View: ComponentType<CameraViewProps>; ask: PermissionFn | null } | null {
  try {
    const mod = require("expo-camera") as CameraModule;
    if (!mod?.CameraView) return null;
    return { View: mod.CameraView, ask: mod.Camera?.requestCameraPermissionsAsync ?? mod.requestCameraPermissionsAsync ?? null };
  } catch {
    return null;
  }
}
const CAMERA = loadCamera();
// เว็บ (RN-web) วาดกรอบโฟกัสของเบราว์เซอร์ซ้อนในช่องค้นหาที่อยู่ในการ์ดอยู่แล้ว — ปิด (ไม่มีผลบนเครื่องจริง)
const NO_OUTLINE = { outlineStyle: "none" } as object;
const QR_PREFIX = "SHARK-MC:";

export function MemberHome({ sys, selectedId, onOpen, onNew, onFulfil, onGift, wide = false, col, onBack, lead, refreshKey = 0, sheetOpen = false, onSys }: { /** เซิร์ฟเวอร์ตอบแล้วว่าระบบใน `sys` เป็นของร้านนี้ (true) หรือของร้านอื่น (false ⇒ ผู้เรียกทิ้ง `sys` แล้วจอหาระบบของร้านนี้เอง) */ onSys?: (tenantId: string | null, mine: boolean) => void; /** แท็บเล็ต: ความกว้างของคอลัมน์รายการ (listColumn) · อยู่ที่เดิมเสมอ · พื้นที่เลื่อนยังเต็มความกว้างจอ */ col?: StyleProp<AnimatedStyle<ViewStyle>>; sys?: string; /** เปลี่ยนค่า = โหลดตัวเลขในรายการใหม่ (แท็บเล็ต: ทำรายการในแผงแล้วรายการข้างหลังต้องตรงกัน) */ refreshKey?: number; /** แท็บเล็ต: แผ่นของคนในแผงเปิดอยู่ (ผลสแกนที่มาช้าห้ามสลับแผง) */ sheetOpen?: boolean; selectedId?: string | null; onOpen: (id: string, systemId: string) => void; onNew: (systemId: string) => void; onFulfil: (systemId: string) => void; onGift: (systemId: string) => void; wide?: boolean; /** โทรศัพท์แบบเดิม (เปิด AI ของเรา): ปุ่มกลับ */ onBack?: () => void; /** โทรศัพท์: ไอคอนกิจการซ้ายหัวจอ */ lead?: ReactNode }) {
  const { c } = useTheme();
  const t = useMbT();
  const { activeTenantId, user } = useAuth();
  const sysState = useMemberSystem(sys);
  const systemId = sysState.systemId;
  const openWeb = useOpenAsWeb(systemId);
  const input = useRef<RNTextInput>(null);

  const [q, setQ] = useState("");
  const [results, setResults] = useState<MemberRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [recent, setRecent] = useState<MemberRow[] | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [pendingHidden, setPendingHidden] = useState(false); // ไม่มีสิทธิ์ดูรายการแลก = ซ่อนแถวเงียบ ๆ
  const [pendingFail, setPendingFail] = useState(false); // โหลดรายการแลกล้มด้วยเหตุอื่น = บอกให้ดึงลงลองใหม่ (ไม่ค้าง "กำลังโหลด")
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const lock = useRef(false);
  const seq = useRef(0); // แถว "ต้องทำวันนี้" + เปิดล่าสุด
  const searchSeq = useRef(0); // การค้น (แยกจาก seq: พิมพ์ค้นระหว่างโหลดหน้าแรกต้องไม่ทิ้งผลของกันและกัน)

  const loadHome = useCallback(async () => {
    if (!systemId) return;
    const my = ++seq.current;
    const ids = await loadRecent(recentScope(user?.id, activeTenantId, systemId));
    const shop = await getTenantId(); // ร้านที่คำขอแนบจริง (ระหว่างสลับร้าน จออาจยังถือร้านเดิม)
    const [r, p] = await Promise.allSettled([memberApi.brief(systemId, ids), memberApi.pending(systemId)]);
    // ไม่มีสิทธิ์อ่านสมาชิก = บอกตรง ๆ · ยังไม่เคยเปิดใคร = brief ไม่ได้ถามเซิร์ฟเวอร์ ⇒ ถามด้วยคำสั่งอ่านเบา (สิทธิ์เดียวกัน) เฉพาะเมื่อรายการแลกถูกปฏิเสธด้วย
    //   (มีสิทธิ์สมาชิกแต่ไม่มีสิทธิ์รายการแลก = ผ่าน ใช้จอได้ตามเดิม · ถามไม่สำเร็จด้วยเหตุอื่น = ไม่ตัดสินว่าไม่มีสิทธิ์)
    let denied: unknown = r.status === "rejected" && isNoScope(r.reason) ? r.reason : null;
    if (ids.length === 0 && p.status === "rejected" && isNoScope(p.reason)) denied = await memberApi.units(systemId).then(() => null, (e) => (isNoScope(e) ? e : null)); // op units.mine
    const tag = sys && shop === (await getTenantId()); // สลับร้านกลางคัน = ไม่รู้ว่าคำตอบเป็นของร้านไหน ไม่จำ
    if (my !== seq.current) return;
    // 403 ที่ไม่ใช่เรื่องสิทธิ์: `sys` เป็นของร้านอื่น (หน้านี้ค้างจากก่อนสลับร้าน) · ร้านถูกระงับ/ถูกถอดจากร้าน
    const why: unknown[] = [r, p].flatMap((x) => (x.status === "rejected" ? [x.reason] : []));
    const wrong = why.find(isSysMismatch);
    if (tag && wrong) onSys?.(shop, false);
    else if (tag && (p.status === "fulfilled" || why.some(isNoScope))) onSys?.(shop, true);
    const refused = denied ?? wrong ?? why.find(isShopRefused);
    if (refused) return setError(refused);
    if (r.status === "rejected" && p.status === "rejected" && !isHidden(p.reason)) {
      setError(r.reason);
      return;
    }
    setError(null);
    setPendingHidden(p.status === "rejected" && isHidden(p.reason));
    setPendingFail(p.status === "rejected" && !isHidden(p.reason));
    // brief ไม่รับประกันลำดับ — เรียงตามลำดับที่เปิดล่าสุด
    setRecent(r.status === "fulfilled" ? ids.map((i) => r.value.find((x) => x.id === i)).filter((x): x is MemberRow => !!x) : []);
    setPending(p.status === "fulfilled" ? p.value.length : null);
  }, [sys, systemId, activeTenantId, user?.id, onSys]);
  useFocusEffect(
    useCallback(() => {
      void loadHome();
    }, [loadHome]),
  );
  // ผลสแกนใช้ได้เฉพาะเมื่อพนักงานยังไม่ได้ไปทำอย่างอื่น: เปิดคนอื่น (scanSeq) · เปิดแผ่น · ออกจากจอนี้ = ทิ้งผลที่มาช้า
  const scanSeq = useRef(0);
  const sheetRef = useRef(sheetOpen);
  sheetRef.current = sheetOpen;
  const [looking, setLooking] = useState(false); // ถามเซิร์ฟเวอร์ว่าเป็นบัตรของใคร
  const dropScan = useCallback(() => (scanSeq.current++, setLooking(false)), []);
  useFocusEffect(useCallback(() => () => void dropScan(), [dropScan]));

  useEffect(() => {
    if (refreshKey > 0) void loadHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  // ค้นแบบหน่วง 350ms · ผลของคำค้นเก่าที่มาช้าถูกทิ้ง
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2 || !systemId) {
      searchSeq.current++; // ทิ้งผลค้นที่ยังค้างมา
      setResults(null);
      setSearching(false);
      return;
    }
    const my = ++searchSeq.current;
    setSearching(true);
    const h = setTimeout(async () => {
      try {
        const r = await memberApi.search(systemId, text);
        if (my !== searchSeq.current) return;
        setResults(r);
        setMsg(null);
      } catch (e) {
        if (my === searchSeq.current) setMsg(mbErrorText(e));
      } finally {
        if (my === searchSeq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(h);
  }, [q, systemId, refreshKey]);

  async function lookupToken(raw: string) {
    const token = raw.trim();
    if (!token || !systemId) return;
    const my = ++scanSeq.current;
    const late = () => my !== scanSeq.current || sheetRef.current;
    setLooking(true);
    setMsg(null);
    try {
      const r = await memberApi.scan(token.startsWith(QR_PREFIX) ? token : `${QR_PREFIX}${token}`);
      // คำตอบของการสแกนไม่บอกว่าเป็นของระบบใบไหน (ใช้ใบแรกของร้านเสมอ) ⇒ ถามว่าระบบของจอนี้มีคนนี้ไหม ก่อนเปิดแล้วเจอ "ไม่พบ" · ถามไม่สำเร็จ = เปิดตามเดิม
      const here = await memberApi.brief(systemId, [r.id]).then((x) => x.length > 0, () => true); // op members.brief
      if (late()) return;
      if (!here) return setMsg(t("scanOtherMember"));
      setMsg(null);
      setQ("");
      onOpen(r.id, systemId);
    } catch (e) {
      // ทางสแกนเดิมรองรับเฉพาะระบบสมาชิกตัวแรกของร้าน — ถ้าจอนี้เป็นระบบอื่น บอกทางพิมพ์รหัสแทน
      const first = await memberSystemId().catch(() => null);
      if (late()) return;
      setMsg(first && first !== systemId ? `${mbErrorText(e)} · ${t("scanOtherSys")}` : mbErrorText(e));
    } finally {
      if (my === scanSeq.current) setLooking(false);
      lock.current = false;
    }
  }
  async function scan() {
    setMsg(null);
    if (!CAMERA) {
      setMsg(t("scanNoCam"));
      input.current?.focus();
      return;
    }
    try {
      const perm = CAMERA.ask ? await CAMERA.ask() : { granted: true };
      if (!perm.granted) {
        setMsg(t("scanNoPerm"));
        input.current?.focus();
        return;
      }
      lock.current = false;
      setCamOpen(true);
    } catch {
      setMsg(t("scanNoCam"));
      input.current?.focus();
    }
  }

  const denied = isDenied(error); // ถูกปฏิเสธทั้งจอ: เหลือข้อความ (เหตุจริง: ไม่มีสิทธิ์ · ร้านถูกระงับ · ระบบของร้านอื่น) + เมนู ⋯ (เปิดแบบเว็บ)
  const bar = (
    <Animated.View style={col}>
      <MbTopBar
        testID="member.home"
        title={t("title")}
        wide={wide}
        onBack={onBack}
        backLabel={t("back")}
        lead={lead}
        right={
          <IconBtn testID="member.home.menu" icon="more-horizontal" label={t("menu")} onPress={() => setMenu((v) => !v)} />
        }
      />
      <HeldStrip />
    </Animated.View>
  );

  // ทางถอย "เปิดแบบเว็บ" ใช้ได้ทุกสถานะของจอ รวมตอนโหลด/โหลดระบบไม่ได้ (ยังไม่รู้ระบบ = หน้าหลักของร้าน แบบเดียวกับบอร์ดงาน/CRM)
  const menuBox = menu ? (
    <Animated.View pointerEvents="box-none" style={[styles.menuWrap, wide ? styles.menuWide : styles.menuPhone, col]}>
      <Glass pad={false} style={styles.menu}>
        {systemId && !denied ? <Row first chevron={false} testID="member.home.gift" title={t("giftTitle")} onPress={() => (setMenu(false), onGift(systemId))} /> : null}
        <Row first={!systemId || denied} chevron={false} testID={openWeb.testID} title={openWeb.label} onPress={() => (setMenu(false), openWeb.open())} />
      </Glass>
    </Animated.View>
  ) : null;

  if (sysState.loading) return <View style={styles.fill}>{bar}{menuBox}<Loading testID="member.home.loading" label={t("loading")} /></View>;
  if (!systemId) {
    return (
      <View style={styles.fill}>
        {bar}
        {menuBox}
        {sysState.error ? <Animated.View style={[styles.pad, col]}><LoadError testID="member.home.load-error" message={mbErrorText(sysState.error)} onRetry={sysState.reload} /></Animated.View> : <Empty testID="member.home.no-system" title={t("noSystem")} sub={t("noSystemSub")} />}
      </View>
    );
  }

  const showResults = !denied && q.trim().length >= 2;
  const open = (m: MemberRow) => (dropScan(), onOpen(m.id, systemId));
  const CameraView = CAMERA?.View;
  return (
    <View style={styles.fill}>
      {bar}
      {menuBox}
      {denied ? null : (
      <Animated.View style={[styles.pad, col]}>
        <Glass pad={false} radius={22} style={styles.search}>
          <Icon name="search" size={20} color={c.iconDim} />
          <TextInput
            {...({ ref: input } as object)} // ตัวห่อ TextInput กลางส่ง ref ต่อ (React 19) แต่ชนิดยังไม่ประกาศ
            testID="member.home.search"
            value={q}
            onChangeText={setQ}
            placeholder={t("searchPlaceholder")}
            placeholderTextColor={c.placeholder}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => q.trim().startsWith(QR_PREFIX) && void lookupToken(q)}
            style={[styles.searchIn, { color: c.text }, NO_OUTLINE]}
          />
          {q ? (
            <Pressable testID="member.home.search-clear" onPress={() => setQ("")} accessibilityRole="button" accessibilityLabel={t("searchClear")} hitSlop={10} style={styles.clear}>
              <Icon name="x" size={20} color={c.iconDim} />
            </Pressable>
          ) : null}
        </Glass>
      </Animated.View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (clearEarnDenied(), setRefreshing(true), await loadHome(), setRefreshing(false))} tintColor={c.textMuted} />}>
        <Animated.View style={[styles.page, col]}>
        <Msg testID="member.home.msg" text={msg} tone="bad" />
        {looking ? <Loading testID="member.home.scan-looking" label={t("scanLooking")} /> : null}
        {error && !showResults ? <LoadError testID="member.home.load-error" denied={denied && !isSysMismatch(error)} message={mbErrorText(error)} onRetry={() => void loadHome()} /> : null}
        {showResults ? (
          <>
            {searching && !results ? <Loading testID="member.home.searching" label={t("loading")} /> : null}
            {results && results.length > 0 ? (
              <>
                <Heading>{t("results")}</Heading>
                <List>
                  {results.map((m, i) => (
                    <Row key={m.id} first={i === 0} testID={`member.home.result.${m.id}`} left={<Avatar name={m.name} />} title={m.name} sub={tierLine(t, m.tier, m.points, m.phoneMasked)} selected={selectedId === m.id} onPress={() => open(m)} />
                  ))}
                </List>
              </>
            ) : null}
            {results && results.length === 0 ? (
              <Empty testID="member.home.no-result" title={t("noResult", { q: q.trim() })} sub={t("noResultSub")} />
            ) : null}
          </>
        ) : !error ? (
          <>
            {pendingHidden ? null : <Heading>{t("today")}</Heading>}
            {pendingHidden ? null : pending && pending > 0 ? (
              <List>
                <Row first testID="member.home.pending" title={t("pendingRow")} sub={`${t("pendingSub")} · ${t("pendingCount", { n: pending })}`} onPress={() => onFulfil(systemId)} />
              </List>
            ) : (
              <Text testID="member.home.nothing" style={[styles.plain, { color: c.textDim }]}>
                {pendingFail ? t("pendingFail") : pending === null ? t("loading") : t("nothingToday")}
              </Text>
            )}
            <Heading>{t("recent")}</Heading>
            {recent && recent.length > 0 ? (
              <List>
                {recent.map((m, i) => (
                  <Row key={m.id} first={i === 0} testID={`member.home.recent.${m.id}`} left={<Avatar name={m.name} />} title={m.name} sub={tierLine(t, m.tier, m.points)} selected={selectedId === m.id} onPress={() => open(m)} />
                ))}
              </List>
            ) : recent ? (
              <Empty testID="member.home.empty" title={t("recentEmpty")} sub={t("recentEmptySub")} />
            ) : (
              <Loading testID="member.home.recent-loading" label={t("loading")} />
            )}
          </>
        ) : null}
        </Animated.View>
      </ScrollView>
      {denied ? null : (
      <Animated.View style={[styles.foot, col]}>
        {/* ทางเดิม /api/mobile/member/scan */}
        <View style={styles.fill}>
          {/* แผงเปิดอยู่: ปุ่มหลักของจอคือ "ให้แต้ม" ในแผง ⇒ สแกนคนต่อไปเป็นปุ่มรอง */}
          {selectedId ? <GhostButton testID="member.home.scan" label={t("scan")} onPress={() => void scan()} /> : <PrimaryButton testID="member.home.scan" label={t("scan")} onPress={() => void scan()} />}
        </View>
        {/* สมัครสมาชิกใหม่ · แผงรายละเอียดเปิดอยู่ (แท็บเล็ต) = ซ่อน */}
        {selectedId ? null : <AddFab inline testID="member.home.new" label={t("newMember")} onPress={() => onNew(systemId)} />}
      </Animated.View>
      )}
      {CameraView ? (
        <Modal visible={camOpen} animationType="slide" onRequestClose={() => setCamOpen(false)}>
          <View style={[styles.cam, { backgroundColor: c.bg.base }]}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => {
                if (lock.current) return;
                lock.current = true;
                setCamOpen(false);
                void lookupToken(String(data ?? ""));
              }}
            />
            <View style={styles.camBar}>
              <IconBtn testID="member.home.cam-close" icon="x" label={t("close")} onPress={() => setCamOpen(false)} />
              <Glass radius={16} style={styles.camHint}><Text style={{ color: c.text, fontSize: 16 }}>{t("scanHint")}</Text></Glass>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 24 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingLeft: 16, paddingRight: 6 },
  searchIn: { flex: 1, minWidth: 0, fontSize: 17, minHeight: 54 },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  plain: { fontSize: 16, lineHeight: 22, paddingHorizontal: 4 },
  foot: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 20, paddingRight: FAB_GAP, paddingTop: 8, paddingBottom: FAB_GAP - (size.btnH - FAB) / 2 }, // ปุ่ม + อยู่กลางแถวของปุ่มสแกน ⇒ ห่างขอบล่าง FAB_GAP พอดี
  menuWrap: { position: "absolute", zIndex: 5, alignItems: "flex-end", paddingRight: 16 },
  menuPhone: { top: 56, left: 0, right: 0 },
  menuWide: { top: 44 },
  menu: { width: 220, overflow: "hidden" },
  cam: { flex: 1 },
  camBar: { position: "absolute", left: 0, right: 0, top: 0, padding: 20, paddingTop: 52, gap: 12, alignItems: "flex-start" },
  camHint: { alignSelf: "stretch" },
});
