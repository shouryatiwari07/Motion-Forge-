export type ValidatedUpload = { kind: "image" | "video" | "csv"; safeName: string };

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const videoTypes = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const extensions = { image: new Set(["jpg", "jpeg", "png", "webp", "gif"]), video: new Set(["mp4", "webm", "mov"]), csv: new Set(["csv"]) };
const safeFileName = (name: string) => name.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\\/]/g, "_").slice(0, 120) || "upload";

function mediaMetadata(file: File, kind: "image" | "video") {
  return new Promise<void>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(url);
    if (kind === "image") {
      const image = new Image();
      image.onload = () => { const valid = image.naturalWidth > 0 && image.naturalHeight > 0 && image.naturalWidth <= 8192 && image.naturalHeight <= 8192; cleanup(); valid ? resolve() : reject(new Error("Image dimensions must be between 1 and 8192 pixels.")); };
      image.onerror = () => { cleanup(); reject(new Error("The image is corrupted or unsupported.")); };
      image.src = url;
    } else {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => { const valid = Number.isFinite(video.duration) && video.duration > 0 && video.duration <= 600 && video.videoWidth <= 8192 && video.videoHeight <= 8192; cleanup(); valid ? resolve() : reject(new Error("Video must be valid, at most 10 minutes, and no larger than 8192 pixels.")); };
      video.onerror = () => { cleanup(); reject(new Error("The video is corrupted or unsupported.")); };
      video.src = url;
    }
  });
}

export async function validateUpload(file: File, allowCsv = true): Promise<ValidatedUpload> {
  const extension = file.name.toLowerCase().split(".").pop() || "";
  let kind: ValidatedUpload["kind"];
  if (imageTypes.has(file.type) && extensions.image.has(extension)) kind = "image";
  else if (videoTypes.has(file.type) && extensions.video.has(extension)) kind = "video";
  else if (allowCsv && file.type !== "text/html" && extensions.csv.has(extension) && ["text/csv", "application/csv", "application/vnd.ms-excel", ""].includes(file.type)) kind = "csv";
  else throw new Error("Unsupported file. Use JPG, PNG, WebP, GIF, MP4, WebM, MOV, or CSV.");
  const limit = kind === "video" ? 100 * 1024 * 1024 : kind === "csv" ? 5 * 1024 * 1024 : 15 * 1024 * 1024;
  if (!file.size || file.size > limit) throw new Error(`${kind === "video" ? "Video" : kind === "csv" ? "CSV" : "Image"} exceeds the allowed size.`);
  if (kind !== "csv") await mediaMetadata(file, kind);
  return { kind, safeName: safeFileName(file.name) };
}
