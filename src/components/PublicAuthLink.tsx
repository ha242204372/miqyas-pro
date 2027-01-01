"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function PublicAuthLink() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => setSignedIn(res.ok))
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <Link href={signedIn ? "/" : "/login"} className="btn-primary px-3 py-1.5">
      {signedIn ? "Dashboard" : "Institute login"}
    </Link>
  );
}
