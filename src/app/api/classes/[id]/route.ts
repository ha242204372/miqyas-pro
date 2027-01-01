import { archiveAcademyClass, renameAcademyClass } from "@/lib/academy-classes";
import { error, json, readJson, rejectBadUuid, withUser } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const parsed = await readJson<{ label?: string; level?: string; customLevel?: string; board?: string }>(request);
  if (parsed.response) return parsed.response;
  const result = await renameAcademyClass(auth.user, id, parsed.data);
  if ("error" in result) return error(result.error ?? "Could not rename the class.", result.status);
  return json({ academyClass: result.academyClass });
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const parsed = await readJson<{ action?: string }>(request, { allowEmpty: true });
  if (parsed.response) return parsed.response;
  if ((parsed.data.action ?? "archive") !== "archive") return error("Unknown class action.");
  const result = await archiveAcademyClass(auth.user, id);
  if ("error" in result) return error(result.error ?? "Could not archive the class.", result.status);
  return json(result);
}
