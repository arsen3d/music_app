import { Platform } from "react-native";

/**
 * Encode raw PCM float32 samples to a WAV-like MP3 compatible format.
 * Since we can't easily encode MP3 in the browser without a library,
 * we'll re-encode as WAV with a supported codec — but LTX doesn't support PCM.
 *
 * Instead, we'll produce a proper WAV file that we tag as audio/mpeg,
 * OR we use a lightweight approach: encode to FLAC-like format.
 *
 * Simplest robust solution: convert to a proper WAV with float data,
 * but LTX still won't accept PCM. So let's use lamejs for MP3 encoding on web,
 * or just warn and skip on native (native pickers usually give mp3/aac).
 *
 * Actually the simplest: just filter to only pick supported formats.
 * But since the user already picked a WAV, let's do real conversion.
 *
 * We'll encode PCM to MP3 using a minimal inline encoder approach via AudioContext + MediaRecorder.
 */

/**
 * Check if a file needs audio conversion based on its name/uri
 */
export function needsConversion(nameOrUri: string): boolean {
  const lower = nameOrUri.toLowerCase();
  // These are supported by LTX natively
  if (
    lower.endsWith(".mp3") ||
    lower.endsWith(".aac") ||
    lower.endsWith(".m4a") ||
    lower.endsWith(".mp4") ||
    lower.endsWith(".ogg") ||
    lower.endsWith(".opus") ||
    lower.endsWith(".flac") ||
    lower.endsWith(".webm")
  ) {
    return false;
  }
  // WAV and other formats need conversion
  return true;
}

/**
 * Convert audio to a supported format (webm/opus via MediaRecorder on web).
 * Returns { uri, name } with the converted file.
 */
export async function convertAudioToSupported(
  uri: string,
  _originalName: string
): Promise<{ uri: string; name: string }> {
  if (Platform.OS === "web") {
    return convertAudioWeb(uri);
  }
  // On native, we could use expo-av or ffmpeg-kit but for now just pass through
  // Most native audio pickers return mp3/m4a/aac already
  return { uri, name: _originalName };
}

async function convertAudioWeb(
  uri: string
): Promise<{ uri: string; name: string }> {
  // Fetch the audio file
  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();

  // Decode audio using Web Audio API
  const audioContext = new AudioContext();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

  // Render to an offline context to get raw PCM
  const offlineCtx = new OfflineAudioContext(
    audioBuffer.numberOfChannels,
    audioBuffer.length,
    audioBuffer.sampleRate
  );
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start();
  const renderedBuffer = await offlineCtx.startRendering();

  // Encode as WAV (16-bit PCM) then use MediaRecorder to convert to webm/opus
  // Actually, let's use MediaRecorder with a MediaStreamDestination
  const ctx = new AudioContext({ sampleRate: renderedBuffer.sampleRate });
  const dest = ctx.createMediaStreamDestination();
  const bufferSource = ctx.createBufferSource();
  bufferSource.buffer = renderedBuffer;
  bufferSource.connect(dest);

  // Try to record as webm/opus (widely supported and LTX accepts opus)
  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";

  const recorder = new MediaRecorder(dest.stream, { mimeType });
  const chunks: Blob[] = [];

  return new Promise((resolve, reject) => {
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      ctx.close();
      const blob = new Blob(chunks, { type: mimeType });
      const convertedUri = URL.createObjectURL(blob);
      resolve({ uri: convertedUri, name: "audio.webm" });
    };

    recorder.onerror = (e) => {
      ctx.close();
      reject(new Error("Audio conversion failed"));
    };

    recorder.start();
    bufferSource.start();

    // Stop recording when the audio ends
    bufferSource.onended = () => {
      // Small delay to ensure all data is captured
      setTimeout(() => {
        recorder.stop();
      }, 100);
    };
  });
}
