import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brandingSettings, schools } from "@/db/schema";
import { getBranding } from "@/lib/branding";
import { error, json, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  return json({ branding: await getBranding(auth.user.instituteId) });
}

export async function PUT(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (auth.user.role === "student") return error("Only staff can update branding", 403);
  const body = await request.json();
  if (!body.nameEn) return error("Institute name is required");

  const values = {
    instituteId: auth.user.instituteId,
    nameEn: String(body.nameEn),
    nameUr: String(body.nameUr ?? ""),
    nameAr: String(body.nameAr ?? ""),
    tagline: body.tagline ?? null,
    address: body.address ?? null,
    contactWhatsapp: body.contactWhatsapp ?? null,
    logoData: body.logoData ?? null,
    watermarkText: body.watermarkText ?? null,
    watermarkOpacity: Number(body.watermarkOpacity ?? 0.07),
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
    await db
      .update(schools)
      .set({
        nameEn: values.nameEn,
        nameUr: values.nameUr,
        nameAr: values.nameAr,
        tagline: values.tagline,
        address: values.address,
        contactWhatsapp: values.contactWhatsapp,
        logoData: values.logoData,
        watermarkText: values.watermarkText,
        watermarkOpacity: values.watermarkOpacity,
        headerStyle: values.headerStyle,
      })
      .where(eq(schools.id, school.id));
  }

  return json({ branding: await getBranding(auth.user.instituteId) });
}
