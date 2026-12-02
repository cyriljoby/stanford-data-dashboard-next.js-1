"use client";

import { createContext, useContext, useMemo } from "react";
import {
  EN_STUDENT_STRINGS,
  formatString,
  type StudentStringKey,
  type StudentStrings,
} from "@/config/studentStrings";
import type { LanguageOption } from "@/utils/i18n";

type I18nValue = {
  language: LanguageOption | null;
  languages: LanguageOption[];
  t: (key: StudentStringKey, vars?: Record<string, string>) => string;
};

const englishT = (key: StudentStringKey, vars?: Record<string, string>) =>
  formatString(EN_STUDENT_STRINGS[key], vars);

// Outside a provider (e.g. the admin preview of a question) text stays English.
const I18nContext = createContext<I18nValue>({
  language: null,
  languages: [],
  t: englishT,
});

export const I18nProvider = ({
  language,
  languages,
  strings,
  children,
}: {
  language: LanguageOption | null;
  languages: LanguageOption[];
  strings: StudentStrings;
  children: React.ReactNode;
}) => {
  const value = useMemo<I18nValue>(
    () => ({
      language,
      languages,
      t: (key, vars) => formatString(strings[key], vars),
    }),
    [language, languages, strings]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);
