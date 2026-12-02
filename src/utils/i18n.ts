import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "./db";
import {
  formatString,
  LANG_COOKIE,
  mergeStudentStrings,
  type StudentStringKey,
  type StudentStrings,
} from "@/config/studentStrings";

export type LanguageOption = { code: string; name: string; nativeName: string };

export type StudentI18n = {
  // null means English.
  language: LanguageOption | null;
  languages: LanguageOption[];
  strings: StudentStrings;
};

// The student's chosen language and its interface text, read from the
// language cookie. Cached per request so the layout and page share one query.
export const getStudentI18n = cache(async (): Promise<StudentI18n> => {
  const code = (await cookies()).get(LANG_COOKIE)?.value;
  const rows = await prisma.language.findMany({ orderBy: { name: "asc" } });
  const current = rows.find((row) => row.code === code) ?? null;

  return {
    language: current
      ? { code: current.code, name: current.name, nativeName: current.nativeName }
      : null,
    languages: rows.map(({ code, name, nativeName }) => ({ code, name, nativeName })),
    strings: mergeStudentStrings(current?.strings),
  };
});

export const makeT =
  (strings: StudentStrings) =>
  (key: StudentStringKey, vars?: Record<string, string>) =>
    formatString(strings[key], vars);
