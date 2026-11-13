import { NextRequest, NextResponse } from "next/server";

const KAUNTY_BASE_URL = (
  process.env.KAUNTY_EXTRACTION_API_URL ||
  "https://kaunty-api-72527471091.us-central1.run.app"
).replace(/\/+$/, "");

/**
 * Next.js API Proxy Route for Kaunty eTIMS Extraction API.
 * Accepts either:
 * 1. multipart/form-data containing `file`
 * 2. application/json containing `{ fileUrl, fileName, mimeType }`
 *
 * Forwards multipart/form-data (`file`) to POST ${KAUNTY_BASE_URL}/extract
 * and returns the normalized ETIMSInvoiceCanonical payload.
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const upstreamFormData = new FormData();

    if (contentType.includes("multipart/form-data")) {
      const incomingFormData = await req.formData();
      const fileEntry = incomingFormData.get("file");

      if (!fileEntry || typeof fileEntry === "string") {
        return NextResponse.json(
          { error: "Bad Request", detail: "Missing or invalid 'file' binary field in form data." },
          { status: 400 }
        );
      }

      const fileName = fileEntry instanceof File ? fileEntry.name : "invoice.pdf";
      upstreamFormData.append("file", fileEntry, fileName);
    } else if (contentType.includes("application/json")) {
      const body = await req.json().catch(() => null);
      if (!body || !body.fileUrl) {
        return NextResponse.json(
          { error: "Bad Request", detail: "Missing required 'fileUrl' in JSON payload." },
          { status: 400 }
        );
      }

      const { fileUrl, fileName, mimeType } = body;

      if (!fileUrl || fileUrl === "#") {
        return NextResponse.json(
          { error: "Bad Request", detail: "fileUrl must be a valid Firebase Storage URL." },
          { status: 400 }
        );
      }

      // Server-side fetch PDF bytes from the remote storage URL with 30s timeout
      const remoteRes = await fetch(fileUrl, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!remoteRes.ok) {
        return NextResponse.json(
          {
            error: "Bad Gateway",
            detail: `Failed to download file from fileUrl (${remoteRes.status} ${remoteRes.statusText})`,
          },
          { status: 502 }
        );
      }

      const arrayBuffer = await remoteRes.arrayBuffer();
      const blob = new Blob([arrayBuffer], {
        type: mimeType || "application/pdf",
      });
      const resolvedName = fileName || "invoice.pdf";

      upstreamFormData.append("file", blob, resolvedName);
    } else {
      return NextResponse.json(
        {
          error: "Unsupported Media Type",
          detail: "Content-Type must be either multipart/form-data or application/json.",
        },
        { status: 415 }
      );
    }

    const targetUrl = `${KAUNTY_BASE_URL}/extract`;

    const upstreamRes = await fetch(targetUrl, {
      method: "POST",
      body: upstreamFormData,
      signal: AbortSignal.timeout(55_000),
    });

    const responseText = await upstreamRes.text();

    if (!upstreamRes.ok) {
      let errorDetail: unknown = responseText;
      try {
        errorDetail = JSON.parse(responseText);
      } catch {
        // Keep raw text detail
      }

      return NextResponse.json(
        {
          error: "Extraction Service Error",
          status: upstreamRes.status,
          detail: errorDetail,
        },
        { status: upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502 }
      );
    }

    let parsedPayload;
    try {
      parsedPayload = JSON.parse(responseText);
    } catch (parseError) {
      return NextResponse.json(
        {
          error: "Bad Gateway",
          detail: `Upstream returned non-JSON response: ${String(parseError)}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(parsedPayload, { status: 200 });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : "Unknown internal error";
    // Normalize fetch timeout errors to a clear 504 extraction timeout
    const isTimeout =
      (err instanceof Error && err.name === "TimeoutError") ||
      /timeout/i.test(rawMessage) ||
      /aborted/i.test(rawMessage);
    const message = isTimeout ? "Extraction timed out" : rawMessage;
    return NextResponse.json(
      { error: isTimeout ? "Gateway Timeout" : "Internal Server Error", detail: message },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
