import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { canImportTripKind, getProduct, loadProductEditorVM, loadProductListVM, tripsPageGate } from "@/lib/modules/trips";
import ImportEntry from "@/components/trips/import/ImportEntry"; // T1.10d ◂
import TripsForbidden from "@/components/trips/TripsForbidden";
import ProductsScreen from "@/components/trips/ProductsScreen";
import { loadSetupGate } from "@/lib/modules/trips";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

// TRIPS T1.1 ▸ จอสินค้าทัวร์ฝั่งร้าน (ภาพ 16 · ใบสั่ง T1.1 §4) — หน้าบาง: ด่าน → ตัวโหลด → คอมโพเนนต์
//   ผู้กระทำ/ร้าน/สิทธิ์มาจาก session · URL เลือกได้แค่ตัวกรอง/สินค้า/รอบตัวอย่าง (?type= &q= &archived=1 &p= &ex=) — ของหน่วยอื่น ⇒ notFound
export default async function TripsProductsPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "products" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const typeRaw = one(sp.type);
  const type = typeRaw === "TOUR" || typeRaw === "LIVEABOARD" ? typeRaw : null;
  const q = (one(sp.q) ?? "").slice(0, 100);
  const archived = one(sp.archived) === "1";
  const list = await loadProductListVM(ctx, { unitId: unit.id, ...(type ? { type } : {}), ...(q ? { q } : {}), ...(archived ? { includeArchived: true } : {}) });
  if (!list.ok) {
    if (list.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const productId = one(sp.p) ?? list.vm.items[0]?.id ?? null;
  let editor = null;
  let editorSource: string | null = null; // TRIPS S1.1 b r1 m8 ▸ ที่มาของสินค้า (ปุ่มเผยแพร่ปิดตั้งแต่ HTML แรก) ◂
  if (productId) {
    const ex = one(sp.ex);
    const r = await loadProductEditorVM(ctx, { unitId: unit.id, productId, ...(ex ? { exampleDepartureId: ex } : {}) });
    if (!r.ok) {
      if (r.code === "FORBIDDEN") return <TripsForbidden />;
      notFound();
    }
    editor = r.vm;
    const src = await getProduct(ctx, { unitId: unit.id, productId });
    editorSource = src.ok ? src.product.sourceKind : null;
  }
  // TRIPS T1.9b ▸ ปุ่ม "เริ่มด้วยตัวช่วยเปิดร้าน" ในกล่องว่าง (M-1): canSetup จากด่านของตัวช่วย (ไม่คิดสิทธิ์เอง · ไม่แตะตัวโหลด T1.1) ◂
  const setup = await loadSetupGate(ctx, { unitId: unit.id });
  Object.assign(list.vm, { canSetup: setup.ok && setup.canSetup });
  const canImport = await canImportTripKind(ctx, { unitId: unit.id, kind: "PRODUCTS" }); // T1.10d r2 ▸ ปุ่มทางเข้าเฉพาะผู้นำเข้าชนิดนี้ได้ (มติรอบ 8 ข้อ 6) ◂
  return <ProductsScreen unitSlug={unitSlug} list={list.vm} editor={editor} editorSource={editorSource} filters={{ type, q, archived, productId }} importEntry={canImport ? <ImportEntry unitSlug={unitSlug} kind="PRODUCTS" /> : null} />;
}
