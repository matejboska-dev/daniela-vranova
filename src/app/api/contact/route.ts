import { NextResponse } from "next/server";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_TO_EMAIL = "daniela.vranova@seznam.cz";
const DEFAULT_FROM_EMAIL = "Webový formulář <onboarding@resend.dev>";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isAllowedFile(file: File): boolean {
  return ALLOWED_MIME_TYPES.has(file.type) || ALLOWED_EXTENSIONS.test(file.name);
}

/**
 * Přijme poptávkový formulář jako `multipart/form-data` (včetně příloh)
 * a odešle ho přes Resend API.
 */
export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("RESEND_API_KEY is not configured.");
    return NextResponse.json(
      { success: false, error: "Email service is not configured." },
      { status: 500 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid form data." },
      { status: 400 },
    );
  }

  // Honeypot — bot pole vyplní, člověk ne. Tichý úspěch bez odeslání e-mailu.
  if (formData.get("botcheck")) {
    return NextResponse.json({ success: true });
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const documentType = String(formData.get("typ-dokumentu") ?? "").trim();
  const deadline = String(formData.get("termin") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const subject =
    String(formData.get("subject") ?? "").trim() ||
    "Nová poptávka z webu soudni-anglictina.cz";

  if (!name || !email || !message) {
    return NextResponse.json(
      { success: false, error: "Missing required fields." },
      { status: 400 },
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { success: false, error: "Invalid email address." },
      { status: 400 },
    );
  }

  const rawFiles = formData
    .getAll("dokument")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  const attachments: Array<{ filename: string; content: string }> = [];
  for (const file of rawFiles) {
    if (!isAllowedFile(file)) {
      return NextResponse.json(
        { success: false, error: `Unsupported file type: ${file.name}` },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: `File too large: ${file.name}` },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    attachments.push({
      filename: file.name,
      content: buffer.toString("base64"),
    });
  }

  const from = process.env.RESEND_FROM?.trim() || DEFAULT_FROM_EMAIL;
  const to = process.env.RESEND_TO?.trim() || DEFAULT_TO_EMAIL;

  const textLines = [
    `Jméno: ${name}`,
    `E-mail: ${email}`,
    documentType ? `S čím pomoci: ${documentType}` : null,
    deadline ? `Požadovaný termín: ${deadline}` : null,
    attachments.length > 0
      ? `Přílohy (${attachments.length}): ${attachments.map((a) => a.filename).join(", ")}`
      : null,
    "",
    "Zpráva:",
    message,
  ].filter((line): line is string => line !== null);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0B1F3A; line-height: 1.6;">
      <h2 style="margin: 0 0 16px; font-size: 18px;">${escapeHtml(subject)}</h2>
      <table style="border-collapse: collapse; width: 100%; max-width: 600px; margin-bottom: 20px;">
        <tr>
          <td style="padding: 6px 12px 6px 0; font-weight: 600; vertical-align: top; width: 160px;">Jméno:</td>
          <td style="padding: 6px 0;">${escapeHtml(name)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 12px 6px 0; font-weight: 600; vertical-align: top;">E-mail:</td>
          <td style="padding: 6px 0;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td>
        </tr>
        ${
          documentType
            ? `<tr>
          <td style="padding: 6px 12px 6px 0; font-weight: 600; vertical-align: top;">S čím pomoci:</td>
          <td style="padding: 6px 0;">${escapeHtml(documentType)}</td>
        </tr>`
            : ""
        }
        ${
          deadline
            ? `<tr>
          <td style="padding: 6px 12px 6px 0; font-weight: 600; vertical-align: top;">Požadovaný termín:</td>
          <td style="padding: 6px 0;">${escapeHtml(deadline)}</td>
        </tr>`
            : ""
        }
      </table>
      <div style="padding: 16px; background: #F5F7FA; border-radius: 8px; max-width: 600px;">
        <div style="font-weight: 600; margin-bottom: 8px;">Zpráva:</div>
        <div style="white-space: pre-wrap;">${escapeHtml(message)}</div>
      </div>
    </div>
  `;

  try {
    const resendResponse = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject,
        text: textLines.join("\n"),
        html,
        ...(attachments.length > 0 ? { attachments } : {}),
      }),
    });

    if (!resendResponse.ok) {
      const errorBody = await resendResponse.text();
      console.error("Resend API error:", resendResponse.status, errorBody);
      return NextResponse.json(
        { success: false, error: "Failed to send email." },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Resend request failed:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reach email service." },
      { status: 502 },
    );
  }
}
