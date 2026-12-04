export async function uploadAssetFile(
  file: File,
  type: "video" | "image" | "audio",
): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`/api/assets/upload?type=${type}`, { method: "POST", body: fd });
  const data = await res.json() as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Error al subir");
  return data.url;
}

export function detectAssetType(file: File): "video" | "image" | "audio" {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  return "image";
}
