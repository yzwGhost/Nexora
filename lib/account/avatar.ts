const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_PIXEL_SIZE = 256;

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取图片文件。"));
    reader.readAsDataURL(file);
  });
}

export async function createAvatarDataUrl(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("请选择 PNG、JPG、WEBP 或 GIF 图片。");
  if (file.size > MAX_AVATAR_FILE_BYTES) throw new Error("图片不能超过 5MB。");
  const dataUrl = await readFileAsDataUrl(file);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("无法解析该图片。"));
    image.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_PIXEL_SIZE;
  canvas.height = AVATAR_PIXEL_SIZE;
  const context = canvas.getContext("2d");
  if (!context) return dataUrl;
  const scale = Math.max(AVATAR_PIXEL_SIZE / image.width, AVATAR_PIXEL_SIZE / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  context.drawImage(image, (AVATAR_PIXEL_SIZE - width) / 2, (AVATAR_PIXEL_SIZE - height) / 2, width, height);
  return canvas.toDataURL("image/webp", 0.85);
}
