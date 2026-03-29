import { Platform } from "react-native";

function getApiBase(): string {
  if (Platform.OS === "web") {
    // Works for both local dev (vercel dev) and production
    return "";
  }
  // On native, point to the deployed Vercel URL (set after first deploy)
  // For local dev with `vercel dev`, use your machine's IP
  return process.env.EXPO_PUBLIC_API_URL || "";
}

function getMimeType(nameOrUri: string): string {
  const lower = nameOrUri.toLowerCase();
  if (lower.includes(".png")) return "image/png";
  if (lower.includes(".webp")) return "image/webp";
  if (lower.includes(".jpg") || lower.includes(".jpeg")) return "image/jpeg";
  if (lower.includes(".mp3")) return "audio/mpeg";
  if (lower.includes(".wav")) return "audio/wav";
  if (lower.includes(".m4a")) return "audio/mp4";
  if (lower.includes(".ogg")) return "audio/ogg";
  if (lower.includes(".aac")) return "audio/aac";
  if (lower.includes(".webm")) return "audio/webm";
  if (lower.includes(".opus")) return "audio/opus";
  if (lower.includes(".flac")) return "audio/flac";
  return "application/octet-stream";
}

async function readFileAsBytes(uri: string): Promise<Uint8Array> {
  if (Platform.OS === "web") {
    const res = await fetch(uri);
    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  } else {
    const { File } = require("expo-file-system/next");
    const file = new File(uri);
    const buffer = await file.arrayBuffer();
    return new Uint8Array(buffer);
  }
}

/**
 * Upload a local file to LTX via our serverless API and return the storage URI.
 */
export async function uploadToLtx(
  localUri: string,
  originalName?: string
): Promise<string> {
  const base = getApiBase();

  // Step 1: Get a pre-signed upload URL from our API
  const urlRes = await fetch(`${base}/api/upload-url`, { method: "POST" });
  if (!urlRes.ok) {
    const err = await urlRes.json().catch(() => ({}));
    throw new Error(
      `Upload URL request failed (${urlRes.status}): ${err?.error ?? urlRes.statusText}`
    );
  }
  const { upload_url, storage_uri, required_headers } = await urlRes.json();

  // Step 2: Read the file and upload via our proxy endpoint
  const bytes = await readFileAsBytes(localUri);
  const contentType = getMimeType(originalName || localUri);

  const uploadRes = await fetch(`${base}/api/upload-file`, {
    method: "POST",
    headers: {
      "x-upload-url": upload_url,
      "x-file-content-type": contentType,
      "x-required-headers": JSON.stringify(required_headers),
      "Content-Type": "application/octet-stream",
    },
    body: bytes as any,
  });

  if (!uploadRes.ok) {
    const err = await uploadRes.json().catch(() => ({}));
    throw new Error(`File upload failed (${uploadRes.status}): ${err?.error ?? ""}`);
  }

  return storage_uri;
}

async function saveVideoToFile(arrayBuffer: ArrayBuffer): Promise<string> {
  if (Platform.OS === "web") {
    const blob = new Blob([arrayBuffer], { type: "video/mp4" });
    return URL.createObjectURL(blob);
  } else {
    const { File, Paths } = require("expo-file-system/next");
    const outputFile = new File(Paths.cache, `lipsync_${Date.now()}.mp4`);
    const writer = outputFile.writableStream().getWriter();
    await writer.write(new Uint8Array(arrayBuffer));
    await writer.close();
    return outputFile.uri;
  }
}

/**
 * Generate a lipsync video from image + audio.
 * Returns a local file URI (or blob URL on web) to the generated mp4.
 */
export async function generateLipSyncVideo(
  imageStorageUri: string,
  audioStorageUri: string,
  onProgress?: (status: string) => void
): Promise<string> {
  onProgress?.("Sending generation request...");
  const base = getApiBase();

  const res = await fetch(`${base}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_uri: imageStorageUri,
      audio_uri: audioStorageUri,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      `Video generation failed (${res.status}): ${err?.error?.message ?? res.statusText}`
    );
  }

  onProgress?.("Downloading video...");
  const arrayBuffer = await res.arrayBuffer();
  return saveVideoToFile(arrayBuffer);
}
