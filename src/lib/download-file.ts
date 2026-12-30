export async function downloadResponseFile(res: Response, fallback: string) {
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  link.href = href;
  link.download = match?.[1] ?? fallback;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

export async function readErrorMessage(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({ error: fallback }));
  return (data as { error?: string }).error ?? fallback;
}
