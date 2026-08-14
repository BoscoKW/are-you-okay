import React, { createContext, useContext, useMemo, useState } from "react";

function defaultWindowStart(): Date {
  const d = new Date();
  d.setHours(8, 0, 0, 0);
  return d;
}

function defaultWindowDeadline(): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

export interface SetupState {
  /** The family contact's own display name — how the elder will see them referred to ("Priya wants to check in on you"). */
  contactName: string;
  elderName: string;
  elderPhone: string;
  windowStart: Date;
  windowDeadline: Date;
}

interface SetupContextValue {
  state: SetupState;
  setContactName: (name: string) => void;
  setElderInfo: (name: string, phone: string) => void;
  setWindowStart: (date: Date) => void;
  setWindowDeadline: (date: Date) => void;
  reset: () => void;
}

const initialState: SetupState = {
  contactName: "",
  elderName: "",
  elderPhone: "",
  windowStart: defaultWindowStart(),
  windowDeadline: defaultWindowDeadline(),
};

const SetupContext = createContext<SetupContextValue | null>(null);

/**
 * Holds in-progress state for the family "propose a circle" wizard
 * (account -> elder-info -> window -> review) across separate Expo Router
 * screens. Nothing here is written to Supabase until the final "Send
 * invite" step — this is a local draft only, matching the product
 * requirement that nothing is live until the elder consents.
 */
export function SetupProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SetupState>(initialState);

  const value = useMemo<SetupContextValue>(
    () => ({
      state,
      setContactName: (contactName) => setState((prev) => ({ ...prev, contactName })),
      setElderInfo: (elderName, elderPhone) =>
        setState((prev) => ({ ...prev, elderName, elderPhone })),
      setWindowStart: (windowStart) => setState((prev) => ({ ...prev, windowStart })),
      setWindowDeadline: (windowDeadline) => setState((prev) => ({ ...prev, windowDeadline })),
      reset: () => setState(initialState),
    }),
    [state]
  );

  return <SetupContext.Provider value={value}>{children}</SetupContext.Provider>;
}

export function useSetup(): SetupContextValue {
  const ctx = useContext(SetupContext);
  if (!ctx) throw new Error("useSetup must be used within a SetupProvider");
  return ctx;
}
