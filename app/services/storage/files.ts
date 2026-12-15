export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type ImageContentType = keyof typeof IMAGE_TYPES;

export function maxUploadBytes() {
  const mb = Number(process.env.MAX_UPLOAD_MB || "10");
  return (Number.isFinite(mb) && mb > 0 ? mb : 10) * 1024 * 1024;
}

// Browsers report whatever the file extension claims, so the type is decided
// from the leading bytes instead.
export function detectImageType(bytes: Uint8Array): ImageContentType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function isSafeStorageKey(key: string) {
  return (
    key.length > 0 &&
    key.length < 400 &&
    /^[A-Za-z0-9/_.-]+$/.test(key) &&
    !key.split("/").some((part) => part === "" || part === "." || part === "..")
  );
}

export async function readUploadedImage(file: File) {
  if (!file || typeof file === "string" || file.size === 0) {
    throw new Error("Choose an image to upload.");
  }
  if (file.size > maxUploadBytes()) {
    throw new Error(
      `Images must be smaller than ${Math.round(maxUploadBytes() / 1024 / 1024)} MB.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = detectImageType(bytes);
  if (!contentType) {
    throw new Error("Only JPEG, PNG and WebP images are accepted.");
  }
  return { bytes, contentType, extension: IMAGE_TYPES[contentType] };
}

export function decodePngDataUrl(value: string) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value.trim());
  if (!match) throw new Error("The signature could not be read.");
  const bytes = new Uint8Array(Buffer.from(match[1], "base64"));
  if (detectImageType(bytes) !== "image/png") {
    throw new Error("The signature could not be read.");
  }
  if (bytes.length > 2 * 1024 * 1024) throw new Error("The signature is too large.");
  return bytes;
}
