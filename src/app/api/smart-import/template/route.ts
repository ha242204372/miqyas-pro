import { withImporter } from "@/lib/http";

export const runtime = "nodejs";

const TEMPLATE = "question,A,B,C,D,answer\nWhich organelle is the powerhouse of the cell?,Nucleus,Mitochondria,Ribosome,Golgi body,B\n";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  return new Response(TEMPLATE, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="miqyas-smart-import-template.csv"',
    },
  });
}
