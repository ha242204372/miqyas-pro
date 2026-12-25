import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brandingSettings, schools } from "@/db/schema";
import { getBranding } from "@/lib/branding";
import { error, json, readJson, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  return json({ branding: await getBranding(auth.user.instituteId) });
}

export async function PUT(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (auth.user.role === "student") return error("Only staff can update branding", 403);
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!String(body.nameEn ?? "").trim()) return error("Institute name is required");
  const watermarkOpacity = Number(body.watermarkOpacity ?? 0.07);
  if (!Number.isFinite(watermarkOpacity) || watermarkOpacity < 0 || watermarkOpacity > 0.3) {
    return error("Watermark opacity must be between 0 and 0.3");
  }

  const values = {
    instituteId: auth.user.instituteId,
    nameEn: String(body.nameEn).trim(),
    nameUr: String(body.nameUr ?? ""),
    nameAr: String(body.nameAr ?? ""),
    tagline: body.tagline ?? null,
    address: body.address ?? null,
    contactWhatsapp: body.contactWhatsapp ?? null,
    logoData: body.logoData ?? null,
    watermarkText: body.watermarkText ?? null,
    watermarkOpacity,
    headerStyle: body.headerStyle ?? "classic",
    updatedAt: new Date(),
  };

  const existing = (
    await db.select().from(brandingSettings).where(eq(brandingSettings.instituteId, auth.user.instituteId)).limit(1)
  )[0];
  if (!existing) await db.insert(brandingSettings).values(values);
  else await db.update(brandingSettings).set(values).where(eq(brandingSettings.id, existing.id));

  const school = (
    await db.select().from(schools).where(eq(schools.instituteId, auth.user.instituteId)).limit(1)
  )[0];
  if (school) {
    await db.update(schools).set({ nameEn: values.nameEn }).where(eq(schools.id, school.id));
    if (!existing?.schoolId) {
      await db
        .update(brandingSettings)
        .set({ schoolId: school.id })
        .where(eq(brandingSettings.instituteId, auth.user.instituteId));
    }
  }

  return json({ branding: await getBranding(auth.user.instituteId) });
}
