import Link from "next/link";

export function BrandMark({
  href = "/",
  label = "Miqyas Pro",
  compact = false,
}: {
  href?: string;
  label?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="brand-mark min-h-11 min-w-0 max-w-full">
      <span className="brand-mark-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <rect x="4" y="5" width="16" height="3.2" rx="1.2" fill="currentColor" />
          <rect x="4" y="10.4" width="11" height="3.2" rx="1.2" fill="currentColor" />
          <rect x="4" y="15.8" width="14" height="3.2" rx="1.2" fill="currentColor" />
        </svg>
      </span>
      <span className={`truncate ${compact ? "text-sm" : "text-base"}`}>{label}</span>
    </Link>
  );
}
