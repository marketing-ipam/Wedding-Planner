/**
 * Nén ảnh ở trình duyệt trước khi tải lên: cạnh dài tối đa 1600px, JPEG chất lượng 0.85.
 * Ảnh chụp điện thoại 5–10MB thường còn 300–600KB. Nếu trình duyệt không đọc được (VD HEIC
 * trên Chrome) thì trả về null để báo lỗi rõ ràng.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.85): Promise<File | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff"; // nền trắng cho PNG trong suốt
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  if (!blob) return null;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}
