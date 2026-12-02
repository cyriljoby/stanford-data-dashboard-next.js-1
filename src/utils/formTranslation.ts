import type { Form, FormTranslation, Question } from "@prisma/client";

// Matrix questions are stored as "<stem>... <row label>"; MatrixQuestion splits
// on this to render the shared stem once. Translations keep the separator so
// translated matrices still group.
export const MATRIX_SEPARATOR = "... ";

// The form as a student in `language` should see it. Anything without a
// translation (a question added after translating, a blank field) falls back
// to English item by item, so a partial translation never hides a question.
export const applyFormTranslation = (
  form: Pick<Form, "title" | "questions" | "translations">,
  language: string | null
): { title: string; questions: Question[]; translated: boolean } => {
  const translation = language
    ? (form.translations ?? []).find((t) => t.language === language)
    : undefined;

  if (!translation) {
    return { title: form.title, questions: form.questions, translated: false };
  }

  const byId = new Map(translation.questions.map((q) => [q.questionId, q]));

  return {
    title: translation.title.trim() || form.title,
    translated: true,
    questions: form.questions.map((q) => {
      const tq = byId.get(q.id);
      if (!tq) return q;
      const translatedOptions = optionsByKey(tq.options);
      const keys = optionKeys(q.options);
      return {
        ...q,
        question: tq.text.trim() || q.question,
        options: q.options.map((o, i) => ({
          ...o,
          text: translatedOptions.get(keys[i])?.text.trim() || o.text,
        })),
      };
    }),
  };
};

// Option translations are matched by code, but some forms reuse a code on
// purpose (e.g. scoring 1 = correct, 0 = wrong). Key each option by its code
// plus how many earlier options in the question share that code.
const optionKeys = (options: { code: number }[]) => {
  const seen = new Map<number, number>();
  return options.map((o) => {
    const n = seen.get(o.code) ?? 0;
    seen.set(o.code, n + 1);
    return `${o.code}#${n}`;
  });
};

const optionsByKey = <T extends { code: number }>(options: T[]) => {
  const keys = optionKeys(options);
  return new Map(options.map((o, i) => [keys[i], o]));
};

// Copy translations onto a duplicated form whose questions got new ids.
export const remapTranslations = (
  translations: FormTranslation[],
  idMap: Map<string, string>
): FormTranslation[] =>
  translations.map((t) => ({
    ...t,
    questions: t.questions
      .filter((q) => idMap.has(q.questionId))
      .map((q) => ({ ...q, questionId: idMap.get(q.questionId)! })),
  }));

export type TranslationDraft = Omit<FormTranslation, "updatedAt" | "language">;

// One entry per current question and option, in form order, carrying over any
// saved text. Saved entries keep their old `source`, which is how the editor
// spots translations whose English has changed since.
export const buildDraft = (
  form: Pick<Form, "title" | "questions">,
  saved?: Pick<FormTranslation, "title" | "titleSource" | "questions"> | null
): TranslationDraft => {
  const savedById = new Map(
    (saved?.questions ?? []).map((q) => [q.questionId, q])
  );

  return {
    titleSource: saved ? saved.titleSource : form.title,
    title: saved?.title ?? "",
    questions: form.questions.map((q) => {
      const sq = savedById.get(q.id);
      const savedOptions = optionsByKey(sq?.options ?? []);
      const keys = optionKeys(q.options);
      return {
        questionId: q.id,
        source: sq ? sq.source : q.question,
        text: sq?.text ?? "",
        options: q.options.map((o, i) => {
          const so = savedOptions.get(keys[i]);
          return {
            code: o.code,
            source: so ? so.source : o.text,
            text: so?.text ?? "",
          };
        }),
      };
    }),
  };
};

// True when an entry has no text yet or its English changed after translating.
export const needsTranslation = (entry: { source: string; text: string }, english: string) =>
  !entry.text.trim() || entry.source !== english;
