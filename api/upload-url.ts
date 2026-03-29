import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.LTX_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "LTX_API_KEY not configured" });
  }

  const response = await fetch("https://api.ltx.video/v1/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();
  return res.status(response.status).json(data);
}
