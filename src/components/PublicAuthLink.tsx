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
    <Link href={signedIn ? "/" : "/login"} className="btn-primary whitespace-nowrap px-3 py-1.5">
      {signedIn ? "Dashboard" : "Sign in"}
    </Link>
  );
}
