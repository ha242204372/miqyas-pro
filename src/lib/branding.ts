import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brandingSettings } from "@/db/schema";

export type BrandingDTO = {
  nameEn: string;
  nameUr: string;
  nameAr: string;
  tagline: string | null;
  address: string | null;
  contactWhatsapp: string | null;
  logoData: string | null;
  watermarkText: string | null;
  watermarkOpacity: number;
  headerStyle: string;
};

const FALLBACK: BrandingDTO = {
  nameEn: "Miqyas Demo Academy",
  nameUr: "مقیاس ڈیمو اکیڈمی",
  nameAr: "أكاديمية مقياس التجريبية",
  tagline: "Pakistan + GCC assessment suite",
  address: "Lahore, Pakistan",
  contactWhatsapp: null,
  logoData: "/logo.svg",
  watermarkText: "Miqyas Pro",
  watermarkOpacity: 0.07,
  headerStyle: "classic",
};

export async function getBranding(instituteId?: string | null): Promise<BrandingDTO> {
  if (instituteId) {
    const row = (
      await db.select().from(brandingSettings).where(eq(brandingSettings.instituteId, instituteId)).limit(1)
    )[0];
    if (row) {
      return {
        nameEn: row.nameEn,
        nameUr: row.nameUr,
        nameAr: row.nameAr,
        tagline: row.tagline,
        address: row.address,
        contactWhatsapp: row.contactWhatsapp,
        logoData: row.logoData,
        watermarkText: row.watermarkText,
        watermarkOpacity: row.watermarkOpacity,
        headerStyle: row.headerStyle,
      };
    }
  }
  return { ...FALLBACK };
}
