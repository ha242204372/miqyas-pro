import { loadClassShelf } from "@/lib/coverage";
import { json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  const classes = await loadClassShelf(user);
  return json({ classes });
}
