import { createAcademyClass, listAcademyClasses } from "@/lib/academy-classes";
import { error, json, readJson, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const classes = await listAcademyClasses(auth.user.instituteId, true);
  return json({
    classes: classes.map((row) => ({
      id: row.id,
      gradeId: row.gradeId,
      label: row.label,
      level: row.level,
      board: row.board,
      archivedAt: row.archivedAt?.toISOString() ?? null,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{ label?: string; level?: string; customLevel?: string; board?: string }>(request);
  if (parsed.response) return parsed.response;
  const result = await createAcademyClass(auth.user, parsed.data);
  if ("error" in result) return error(result.error ?? "Could not add the class.", result.status);
  return json({ academyClass: result.academyClass }, 201);
}
