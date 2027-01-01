import { getBranding } from "@/lib/branding";
import { json } from "@/lib/http";

export async function GET() {
  return json({ branding: await getBranding() });
}
