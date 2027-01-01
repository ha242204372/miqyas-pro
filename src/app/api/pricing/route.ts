import { json } from "@/lib/http";
import { loadPilotPricing } from "@/lib/pilot-pricing";

export async function GET() {
  return json(loadPilotPricing());
}
