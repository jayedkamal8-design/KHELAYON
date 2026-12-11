"use client";

import { useEffect } from "react";
import { Button } from "@/components/Button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="border border-line bg-surface p-8">
      <h1 className="font-display text-3xl font-black uppercase">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        We could not load this page. Your data has not been changed. Please try
        again.
      </p>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
