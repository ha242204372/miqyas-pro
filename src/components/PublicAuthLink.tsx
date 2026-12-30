"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function PublicAuthLink() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => setSignedIn(Boolean(data?.user)))
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <Link
      href={signedIn ? "/dashboard" : "/login?next=/dashboard"}
      className="btn-primary max-w-[11.5rem] whitespace-normal px-3 py-1.5 text-center text-xs leading-4 sm:max-w-none sm:whitespace-nowrap sm:text-sm sm:leading-5"
    >
      {signedIn ? "Open Dashboard" : "Open Dashboard / Sign in"}
    </Link>
  );
}
