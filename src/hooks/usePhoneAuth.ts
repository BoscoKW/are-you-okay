import { useCallback, useState } from "react";

import { supabase } from "@/lib/supabase";

type Step = "phone" | "code";

interface UsePhoneAuthResult {
  step: Step;
  phone: string;
  code: string;
  busy: boolean;
  error: string | null;
  setPhone: (phone: string) => void;
  setCode: (code: string) => void;
  /** Sends the OTP. `displayName`, if given, is stamped onto the new auth user's metadata for handle_new_auth_user() to copy into public.users.display_name. */
  sendCode: (displayName?: string) => Promise<boolean>;
  verifyCode: () => Promise<boolean>;
  reset: () => void;
}

/**
 * Phone-OTP sign-in, shared by the family setup flow (app/family/setup/account.tsx)
 * and the elder consent flow (app/elder/consent/[token].tsx) — both are "no
 * password" per the product spec, and both ultimately need a real
 * auth.uid() session for Supabase RLS, not just a token in a URL.
 */
export function usePhoneAuth(initialPhone = ""): UsePhoneAuthResult {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = useCallback(
    async (displayName?: string) => {
      setBusy(true);
      setError(null);
      try {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          phone: phone.trim(),
          options: displayName ? { data: { display_name: displayName } } : undefined,
        });
        if (otpError) throw otpError;
        setStep("code");
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not send the code.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [phone]
  );

  const verifyCode = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone: phone.trim(),
        token: code.trim(),
        type: "sms",
      });
      if (verifyError) throw verifyError;
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code didn't work.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [phone, code]);

  const reset = useCallback(() => {
    setStep("phone");
    setCode("");
    setError(null);
  }, []);

  return { step, phone, code, busy, error, setPhone, setCode, sendCode, verifyCode, reset };
}
