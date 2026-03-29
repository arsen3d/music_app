import type { VercelRequest, VercelResponse } from "@vercel/node";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "50mb",
    },
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const uploadUrl = req.headers["x-upload-url"] as string;
  const contentType = req.headers["x-file-content-type"] as string;
  const requiredHeadersRaw = req.headers["x-required-headers"] as string;

  if (!uploadUrl) {
    return res.status(400).json({ error: "Missing x-upload-url header" });
  }

  // Parse required headers from JSON string
  let requiredHeaders: Record<string, string> = {};
  if (requiredHeadersRaw) {
    try {
      requiredHeaders = JSON.parse(requiredHeadersRaw);
    } catch {}
  }

  // Get raw body as buffer
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const body = Buffer.concat(chunks);

  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      ...requiredHeaders,
      ...(contentType ? { "Content-Type": contentType } : {}),
    },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    return res.status(response.status).json({ error: text });
  }

  return res.status(200).json({ ok: true });
}
