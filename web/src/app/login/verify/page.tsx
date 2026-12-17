import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/Loading";
import { VerifyScreen } from "./VerifyScreen";

export const metadata: Metadata = {
  title: "Enter verification code — KHELAYON",
};

// Separate verification screen. The code is checked by Supabase Auth
// (verifyOtp) and the server-verified session is stored in auth cookies —
// application code never sees or trusts the code itself.
export default function VerifyPage() {
  return (
    <Suspense fallback={<Loading />}>
      <VerifyScreen />
    </Suspense>
  );
}
