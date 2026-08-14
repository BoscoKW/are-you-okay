import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { translate, type StringKey } from "@/lib/i18n";
import type { Locale } from "@/types/database";

const STORAGE_KEY = "ayo_locale";
const DEFAULT_LOCALE: Locale = "en";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** True until the persisted preference (if any) has been read from storage. */
  isLoaded: boolean;
  t: (key: StringKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/**
 * Locale is stored per-device, not per-circle: the elder and the family
 * contact each run this app on their own phone, so each one picks their own
 * interface language independently. There is deliberately no shared
 * "circle language" concept.
 */
export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (cancelled) return;
        if (stored === "en" || stored === "yue") {
          setLocaleState(stored);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      // Non-fatal: worst case the preference doesn't survive a restart.
    });
  }, []);

  const t = useCallback(
    (key: StringKey, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, isLoaded, t }), [locale, setLocale, isLoaded, t]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within a LocaleProvider");
  return ctx;
}

/** Convenience hook for screens that only need the translate function. */
export function useTranslation() {
  const { t, locale } = useLocale();
  return { t, locale };
}
