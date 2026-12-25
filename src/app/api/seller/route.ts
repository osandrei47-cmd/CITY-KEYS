import { getPayloadClient } from "@/lib/payload-client";
import { sellerData } from "@/lib/seller";
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return Response.json({ success: false }, { status: 415 });
  if (Number(request.headers.get("content-length")) > 16000)
    return Response.json({ success: false }, { status: 413 });
  const body = await request.json().catch(() => null);
  const data = sellerData(body);
  if (!data || body.website)
    return Response.json({ success: false }, { status: 400 });
  try {
    const payload = await getPayloadClient();
    await payload.create({ collection: "leads", data });
    return Response.json({ success: true });
  } catch {
    return Response.json({ success: false }, { status: 503 });
  }
}
