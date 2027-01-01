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
      className="btn-ghost inline-flex min-h-11 items-center justify-center whitespace-nowrap px-3 py-2 text-sm"
    >
      {signedIn ? "Dashboard" : "Sign in"}
    </Link>
  );
}
