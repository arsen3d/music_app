import type { VercelRequest, VercelResponse } from "@vercel/node";

export const config = {
  maxDuration: 300,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.LTX_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "LTX_API_KEY not configured" });
  }

  const { image_uri, audio_uri, prompt, model, resolution } = req.body;

  const response = await fetch("https://api.ltx.video/v1/audio-to-video", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      audio_uri,
      image_uri,
      prompt:
        prompt ||
        "A person singing and performing the song with natural lip sync, expressive facial movements, and subtle head movements",
      model: model || "ltx-2-3-pro",
      resolution: resolution || "1080x1920",
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    return res.status(response.status).json(err);
  }

  // Stream the binary video response back
  const arrayBuffer = await response.arrayBuffer();
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Content-Length", arrayBuffer.byteLength.toString());
  return res.status(200).send(Buffer.from(arrayBuffer));
}
