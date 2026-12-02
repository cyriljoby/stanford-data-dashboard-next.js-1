"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "../db";
import { renderError } from "../helpers";
import { ensureStanfordUser } from "./userActions";
import {
  EN_STUDENT_STRINGS,
  STUDENT_STRING_KEYS,
  type StudentStringKey,
} from "@/config/studentStrings";
import {
  buildDraft,
  MATRIX_SEPARATOR,
  needsTranslation,
  type TranslationDraft,
} from "../formTranslation";
import {
  identifyLanguage,
  translateItems,
  translateTexts,
} from "../translate/claude";

const LANGUAGES_PATH = "/dashboard/manageForms/languages";

// ── Languages ──────────────────────────────────────────────────────────────

export const getLanguagesForAdmin = async () => {
  await ensureStanfordUser();
  const [languages, forms] = await Promise.all([
    prisma.language.findMany({ orderBy: { name: "asc" } }),
    prisma.form.findMany({ select: { translations: true } }),
  ]);

  return languages.map((language) => ({
    code: language.code,
    name: language.name,
    nativeName: language.nativeName,
    strings: (language.strings ?? {}) as Record<string, string>,
    formCount: forms.filter((f) =>
      (f.translations ?? []).some((t) => t.language === language.code)
    ).length,
  }));
};

const translateInterfaceStrings = async (
  keys: StudentStringKey[],
  languageName: string
) => {
  const translated = await translateItems(
    keys.map((key) => ({ id: key, text: EN_STUDENT_STRINGS[key] })),
    languageName
  );
  return Object.fromEntries(keys.map((key) => [key, translated.get(key)!]));
};

export const addLanguage = async (prevState: any, formData: FormData) => {
  try {
    await ensureStanfordUser();

    const input = String(formData.get("language") ?? "").trim();
    if (!input) throw Error("Enter a language name");

    const info = await identifyLanguage(input);
    const existing = await prisma.language.findMany({
      select: { code: true, name: true },
    });
    const duplicate = existing.find(
      (l) => l.code.toLowerCase() === info.code.toLowerCase()
    );
    if (duplicate) throw Error(`${duplicate.name} has already been added.`);
    if (/^en(-|$)/i.test(info.code)) {
      throw Error("English is always available.");
    }

    const strings = await translateInterfaceStrings(
      STUDENT_STRING_KEYS,
      info.name
    );

    await prisma.language.create({ data: { ...info, strings } });

    revalidatePath(LANGUAGES_PATH);
    return {
      message: `Added ${info.name}. Review the translated interface text below.`,
    };
  } catch (error) {
    return renderError(error);
  }
};

const stringsSchema = z.record(z.string(), z.string());

export const saveLanguageStrings = async (code: string, strings: unknown) => {
  try {
    await ensureStanfordUser();
    const parsed = stringsSchema.parse(strings);
    // Only known keys are stored, so a stale editor can't write junk keys.
    const clean = Object.fromEntries(
      STUDENT_STRING_KEYS.filter((key) => parsed[key]?.trim()).map((key) => [
        key,
        parsed[key].trim(),
      ])
    );

    await prisma.language.update({ where: { code }, data: { strings: clean } });
    revalidatePath(LANGUAGES_PATH);
    return { message: "Saved interface text" };
  } catch (error) {
    return renderError(error);
  }
};

// Fills in interface strings that are blank, e.g. keys added to the app after
// the language was set up. Returns them for the editor; nothing is saved.
export const translateMissingLanguageStrings = async (
  code: string,
  current: Record<string, string>
) => {
  try {
    await ensureStanfordUser();
    const language = await prisma.language.findUnique({ where: { code } });
    if (!language) throw Error("Language not found");

    const missing = STUDENT_STRING_KEYS.filter((key) => !current[key]?.trim());
    if (missing.length === 0) {
      return { message: "Nothing is missing", strings: current };
    }

    const translated = await translateInterfaceStrings(missing, language.name);
    return {
      message: `Translated ${missing.length} item(s). Review them, then save.`,
      strings: { ...current, ...translated },
    };
  } catch (error) {
    return renderError(error);
  }
};

export const deleteLanguage = async (
  prevState: { code: string },
  formData: FormData
) => {
  void formData;
  try {
    await ensureStanfordUser();
    const { code } = prevState;

    // Drop the language's form translations too, so re-adding it later starts
    // clean instead of reviving old text.
    const forms = await prisma.form.findMany({
      select: { id: true, translations: true },
    });
    for (const form of forms) {
      const kept = (form.translations ?? []).filter((t) => t.language !== code);
      if (kept.length !== (form.translations ?? []).length) {
        await prisma.form.update({
          where: { id: form.id },
          data: { translations: { set: kept } },
        });
      }
    }

    await prisma.language.delete({ where: { code } });
    revalidatePath(LANGUAGES_PATH);
    return { message: "Deleted language" };
  } catch (error) {
    return renderError(error);
  }
};

// ── Form translations ──────────────────────────────────────────────────────

const optionDraftSchema = z.object({
  code: z.number().int(),
  source: z.string(),
  text: z.string(),
});

const draftSchema = z.object({
  titleSource: z.string(),
  title: z.string(),
  questions: z.array(
    z.object({
      questionId: z.string(),
      source: z.string(),
      text: z.string(),
      options: z.array(optionDraftSchema),
    })
  ),
});

const loadFormAndLanguage = async (formId: string, languageCode: string) => {
  const [form, language] = await Promise.all([
    prisma.form.findUnique({ where: { id: formId } }),
    prisma.language.findUnique({ where: { code: languageCode } }),
  ]);
  if (!form) throw Error("Form not found");
  if (!language) throw Error("Language not found");
  return { form, language };
};

type FormWithTranslations = NonNullable<
  Awaited<ReturnType<typeof prisma.form.findUnique>>
>;

// English → saved translation, from every form's saved translations in the
// language. Lets a form reuse wording already used on another form (e.g. the
// pre- and post-survey of the same program) instead of asking Claude again,
// so identical English always gets identical wording. Newest save wins.
const buildTranslationMemory = async (languageCode: string) => {
  const forms = await prisma.form.findMany({ select: { translations: true } });
  const saved = forms
    .flatMap((f) => f.translations ?? [])
    .filter((t) => t.language === languageCode)
    .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());

  const memory = new Map<string, string>();
  const add = (source: string, text: string) => {
    // Matrix questions are stored joined; remember the stem and row separately.
    const sourceParts = source.split(MATRIX_SEPARATOR);
    const textParts = text.split(MATRIX_SEPARATOR);
    if (sourceParts.length !== textParts.length) return;
    sourceParts.forEach((part, i) => {
      if (part.trim() && textParts[i].trim()) memory.set(part, textParts[i]);
    });
  };
  for (const t of saved) {
    add(t.titleSource, t.title);
    for (const q of t.questions) {
      add(q.source, q.text);
      for (const o of q.options) add(o.source, o.text);
    }
  }
  return memory;
};

// Machine-translates the parts of `base` that need it (everything, unless
// onlyMissing). Entries whose text already matches the current English are
// left alone, so hand edits survive. Text already translated on another form
// is reused rather than re-translated (except when re-translating everything).
// Returns the new draft, how many distinct strings were filled in, and how
// many of those came from existing translations.
const translateDraft = async (
  form: FormWithTranslations,
  language: { code: string; name: string },
  base: TranslationDraft,
  onlyMissing: boolean
): Promise<{ draft: TranslationDraft; count: number; reused: number }> => {
  const englishById = new Map(form.questions.map((q) => [q.id, q]));
  const shouldTranslate = (entry: { source: string; text: string }, english: string) =>
    !onlyMissing || needsTranslation(entry, english);

  const texts: string[] = [];
  const translateTitle = shouldTranslate(
    { source: base.titleSource, text: base.title },
    form.title
  );
  if (translateTitle) texts.push(form.title);

  for (const q of base.questions) {
    const english = englishById.get(q.questionId)!;
    if (shouldTranslate(q, english.question)) {
      // Matrix stem and row label are translated separately so the
      // separator survives and every row shares one translated stem.
      texts.push(...english.question.split(MATRIX_SEPARATOR));
    }
    english.options.forEach((o, i) => {
      if (shouldTranslate(q.options[i], o.text)) texts.push(o.text);
    });
  }

  if (texts.length === 0) return { draft: base, count: 0, reused: 0 };

  const memory = onlyMissing
    ? await buildTranslationMemory(language.code)
    : new Map<string, string>();
  const unique = [...new Set(texts)];
  const toTranslate = unique.filter((text) => !memory.has(text));
  const translated =
    toTranslate.length > 0
      ? await translateTexts(toTranslate, language.name)
      : new Map<string, string>();
  const tr = (text: string) => memory.get(text) ?? translated.get(text) ?? text;

  const draft: TranslationDraft = {
    titleSource: translateTitle ? form.title : base.titleSource,
    title: translateTitle ? tr(form.title) : base.title,
    questions: base.questions.map((q) => {
      const english = englishById.get(q.questionId)!;
      const redoQuestion = shouldTranslate(q, english.question);
      return {
        questionId: q.questionId,
        source: redoQuestion ? english.question : q.source,
        text: redoQuestion
          ? english.question.split(MATRIX_SEPARATOR).map(tr).join(MATRIX_SEPARATOR)
          : q.text,
        options: q.options.map((o, i) => {
          const englishOption = english.options[i].text;
          return shouldTranslate(o, englishOption)
            ? { code: o.code, source: englishOption, text: tr(englishOption) }
            : o;
        }),
      };
    }),
  };
  return {
    draft,
    count: unique.length,
    reused: unique.length - toTranslate.length,
  };
};

// Replaces one language's translation on a form, keeping the others.
const writeFormTranslation = async (
  form: FormWithTranslations,
  languageCode: string,
  draft: TranslationDraft
) => {
  const validIds = new Set(form.questions.map((q) => q.id));
  const translation = {
    language: languageCode,
    titleSource: draft.titleSource,
    title: draft.title.trim(),
    questions: draft.questions
      .filter((q) => validIds.has(q.questionId))
      .map((q) => ({
        ...q,
        text: q.text.trim(),
        options: q.options.map((o) => ({ ...o, text: o.text.trim() })),
      })),
    updatedAt: new Date(),
  };

  const others = (form.translations ?? []).filter(
    (t) => t.language !== languageCode
  );
  await prisma.form.update({
    where: { id: form.id },
    data: { translations: { set: [...others, translation] } },
  });
  revalidatePath(`/dashboard/manageForms/translations/${form.id}`);
};

// Machine-translates the form into a draft for the admin to review; nothing
// is saved.
export const autoTranslateForm = async ({
  formId,
  languageCode,
  draft,
  onlyMissing,
}: {
  formId: string;
  languageCode: string;
  draft: TranslationDraft;
  onlyMissing: boolean;
}): Promise<
  | { message: string; draft: TranslationDraft; errorMessage?: false }
  | { message: string; errorMessage: boolean }
> => {
  try {
    await ensureStanfordUser();
    const { form, language } = await loadFormAndLanguage(formId, languageCode);

    // Rebuild against the form as saved, so questions added since the editor
    // loaded are included and deleted ones dropped.
    const base = buildDraft(form, draftSchema.parse(draft));
    const result = await translateDraft(form, language, base, onlyMissing);

    return {
      message:
        result.count === 0
          ? "Everything is already translated"
          : `Translated ${result.count} item(s) into ${language.name}` +
            (result.reused > 0 ? ` (${result.reused} reused from other forms)` : "") +
            ". Review, then save.",
      draft: result.draft,
    };
  } catch (error) {
    return renderError(error);
  }
};

// ── Translate all forms ────────────────────────────────────────────────────

// Counts the entries on a form that are blank or whose English has changed.
const countOutstanding = (form: FormWithTranslations, languageCode: string) => {
  const saved = (form.translations ?? []).find((t) => t.language === languageCode);
  const draft = buildDraft(form, saved);
  let count = needsTranslation(
    { source: draft.titleSource, text: draft.title },
    form.title
  )
    ? 1
    : 0;
  draft.questions.forEach((q, qi) => {
    const english = form.questions[qi];
    if (needsTranslation(q, english.question)) count++;
    q.options.forEach((o, oi) => {
      if (needsTranslation(o, english.options[oi].text)) count++;
    });
  });
  return count;
};

// The active forms that still have something to translate into the language.
// Inactive forms are skipped: students can't open them.
export const getFormsToTranslate = async (languageCode: string) => {
  try {
    await ensureStanfordUser();
    const forms = await prisma.form.findMany({
      where: { active: true },
      orderBy: { title: "asc" },
    });
    const pending = forms
      .map((form) => ({
        id: form.id,
        title: form.title,
        type: form.type,
        outstanding: countOutstanding(form, languageCode),
      }))
      .filter((f) => f.outstanding > 0);
    return { forms: pending, activeCount: forms.length };
  } catch (error) {
    return renderError(error);
  }
};

// Translates whatever is missing or out of date on one form and saves it.
// Called once per form by "Translate all forms",
// so each request stays short and one failure doesn't lose the rest.
export const autoTranslateAndSaveForm = async ({
  formId,
  languageCode,
}: {
  formId: string;
  languageCode: string;
}): Promise<
  | { message: string; count: number; errorMessage?: false }
  | { message: string; errorMessage: boolean }
> => {
  try {
    await ensureStanfordUser();
    const { form, language } = await loadFormAndLanguage(formId, languageCode);
    const saved = (form.translations ?? []).find((t) => t.language === languageCode);
    const result = await translateDraft(
      form,
      language,
      buildDraft(form, saved),
      true
    );
    if (result.count === 0) return { message: "Already translated", count: 0 };

    await writeFormTranslation(form, languageCode, result.draft);
    return { message: `Translated ${result.count} item(s)`, count: result.count };
  } catch (error) {
    return renderError(error);
  }
};

export const saveFormTranslation = async ({
  formId,
  languageCode,
  draft,
}: {
  formId: string;
  languageCode: string;
  draft: TranslationDraft;
}) => {
  try {
    await ensureStanfordUser();
    const { form } = await loadFormAndLanguage(formId, languageCode);
    await writeFormTranslation(form, languageCode, draftSchema.parse(draft));
    return { message: "Saved translation" };
  } catch (error) {
    return renderError(error);
  }
};

export const deleteFormTranslation = async ({
  formId,
  languageCode,
}: {
  formId: string;
  languageCode: string;
}) => {
  try {
    await ensureStanfordUser();
    const form = await prisma.form.findUnique({ where: { id: formId } });
    if (!form) throw Error("Form not found");

    await prisma.form.update({
      where: { id: formId },
      data: {
        translations: {
          set: (form.translations ?? []).filter(
            (t) => t.language !== languageCode
          ),
        },
      },
    });

    revalidatePath(`/dashboard/manageForms/translations/${formId}`);
    return { message: "Removed translation" };
  } catch (error) {
    return renderError(error);
  }
};
