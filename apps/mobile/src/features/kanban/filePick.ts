// ตัวเลือกไฟล์ของเครื่อง: กล้อง · คลังรูป · ไฟล์ (โมดูลที่ติดตั้งอยู่แล้ว) — จอเรียก แล้วส่งรายการให้ store
//   รูปบีบอัดเป็น JPEG ก่อนเสมอ (คุณภาพ 0.5) เพราะส่งได้ไฟล์ละ 3MB · 🔴 ยังไม่เคยลองบนเครื่องจริง
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { FILE_TYPES, nameOf, typeOf, type Picked } from "./files";

export type PickFrom = "camera" | "library" | "file";
/** denied = ผู้ใช้ไม่ให้สิทธิ์ (จอบอกทางไปตั้งค่า) · broken = เปิดตัวเลือกไม่ได้ (เช่น เครื่องไม่มีกล้อง) */
export type PickResult = { files: Picked[] } | { no: "denied" | "broken" };

const two = (n: number) => String(n).padStart(2, "0");
/** ชื่อของรูปที่เพิ่งถ่าย ("photo 27-12 14.05.jpg") — เครื่องตั้งเป็นรหัสยาวอ่านไม่ออก */
const photoName = (word: string, i: number, d = new Date()) => `${word} ${two(d.getDate())}-${two(d.getMonth() + 1)} ${two(d.getHours())}.${two(d.getMinutes())}${i ? ` (${i + 1})` : ""}.jpg`;

export async function pickFiles(from: PickFrom, room: number, word: string): Promise<PickResult> {
  try {
    if (from === "file") {
      const r = await DocumentPicker.getDocumentAsync({ type: Object.keys(FILE_TYPES), multiple: true, copyToCacheDirectory: true });
      if (r.canceled) return { files: [] };
      return { files: r.assets.map((a) => ({ uri: a.uri, type: typeOf(a.mimeType, a.name), name: nameOf(a.name, typeOf(a.mimeType, a.name), word), size: a.size ?? 0 })) };
    }
    const camera = from === "camera";
    const may = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!may.granted) return { no: "denied" };
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.5, allowsEditing: false, exif: false };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync({ ...opts, allowsMultipleSelection: true, selectionLimit: Math.max(1, Math.min(10, room)) });
    if (r.canceled) return { files: [] };
    return {
      files: r.assets.map((a, i) => {
        const type = typeOf(a.mimeType ?? "image/jpeg", a.fileName ?? a.uri);
        return { uri: a.uri, type, name: nameOf(camera ? null : a.fileName, type, photoName(word, i)), size: a.fileSize ?? 0 };
      }),
    };
  } catch {
    return { no: "broken" };
  }
}
