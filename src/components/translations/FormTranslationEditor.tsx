"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import type { Question } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  autoTranslateForm,
  deleteFormTranslation,
  saveFormTranslation,
} from "@/utils/actions";
import {
  MATRIX_SEPARATOR,
  needsTranslation,
  type TranslationDraft,
} from "@/utils/formTranslation";
import type { LanguageOption } from "@/utils/i18n";

type Draft = TranslationDraft;

const StatusBadge = ({ entry, english }: { entry: { source: string; text: string }; english: string }) => {
  if (!entry.text.trim()) return <Badge variant="outline">Not translated</Badge>;
  if (entry.source !== english)
    return (
      <Badge variant="destructive" title={`Translated from: "${entry.source}"`}>
        English changed
      </Badge>
    );
  return null;
};

const FormTranslationEditor = ({
  formId,
  form,
  languages,
  initialDrafts,
  savedLanguages,
  initialLanguage,
}: {
  formId: string;
  form: { title: string; questions: Question[] };
  languages: LanguageOption[];
  initialDrafts: Record<string, Draft>;
  savedLanguages: string[];
  initialLanguage: string;
}) => {
  const [code, setCode] = useState(initialLanguage);
  const [drafts, setDrafts] = useState(initialDrafts);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(new Set(savedLanguages));
  const [pending, startTransition] = useTransition();

  const language = languages.find((l) => l.code === code)!;
  const draft = drafts[code];

  // Translations live only in this page until saved; warn before leaving.
  useEffect(() => {
    if (dirty.size === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const updateDraft = (fn: (d: Draft) => Draft) => {
    setDrafts((prev) => ({ ...prev, [code]: fn(prev[code]) }));
    setDirty((prev) => new Set(prev).add(code));
  };

  const setTitle = (text: string) =>
    updateDraft((d) => ({ ...d, title: text, titleSource: form.title }));

  // Editing an entry marks it as a translation of the current English.
  const setQuestion = (qi: number, text: string) =>
    updateDraft((d) => ({
      ...d,
      questions: d.questions.map((q, i) =>
        i === qi ? { ...q, text, source: form.questions[qi].question } : q
      ),
    }));

  const setOption = (qi: number, oi: number, text: string) =>
    updateDraft((d) => ({
      ...d,
      questions: d.questions.map((q, i) =>
        i === qi
          ? {
              ...q,
              options: q.options.map((o, j) =>
                j === oi
                  ? { ...o, text, source: form.questions[qi].options[oi].text }
                  : o
              ),
            }
          : q
      ),
    }));

  const outstanding =
    (needsTranslation({ source: draft.titleSource, text: draft.title }, form.title) ? 1 : 0) +
    draft.questions.reduce(
      (sum, q, qi) =>
        sum +
        (needsTranslation(q, form.questions[qi].question) ? 1 : 0) +
        q.options.filter((o, oi) =>
          needsTranslation(o, form.questions[qi].options[oi].text)
        ).length,
      0
    );
  const hasAnyText =
    !!draft.title.trim() ||
    draft.questions.some((q) => q.text.trim() || q.options.some((o) => o.text.trim()));

  const autoTranslate = (onlyMissing: boolean) => {
    if (
      !onlyMissing &&
      hasAnyText &&
      !window.confirm(
        `Replace every ${language.name} translation on this form, including hand edits?`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await autoTranslateForm({
        formId,
        languageCode: code,
        draft,
        onlyMissing,
      });
      if (result.errorMessage || !("draft" in result)) {
        toast.error(result.message);
        return;
      }
      // The action works from the saved form; if questions were added or
      // removed since this page loaded, the rows here no longer line up.
      const sameShape =
        result.draft.questions.length === form.questions.length &&
        result.draft.questions.every(
          (q, i) =>
            q.questionId === form.questions[i].id &&
            q.options.length === form.questions[i].options.length
        );
      if (!sameShape) {
        toast.error("This form was edited since you opened it. Reload the page and try again.");
        return;
      }
      setDrafts((prev) => ({ ...prev, [code]: result.draft }));
      setDirty((prev) => new Set(prev).add(code));
      toast.success(result.message);
    });
  };

  const save = () =>
    startTransition(async () => {
      const result = await saveFormTranslation({ formId, languageCode: code, draft });
      if ("errorMessage" in result && result.errorMessage) {
        toast.error(result.message);
        return;
      }
      setDirty((prev) => {
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
      setSaved((prev) => new Set(prev).add(code));
      toast.success(`${result.message} (${language.name})`);
    });

  const remove = () => {
    if (!window.confirm(`Remove the ${language.name} translation of this form? Students will see it in English.`)) {
      return;
    }
    startTransition(async () => {
      const result = await deleteFormTranslation({ formId, languageCode: code });
      if ("errorMessage" in result && result.errorMessage) {
        toast.error(result.message);
        return;
      }
      setDrafts((prev) => ({
        ...prev,
        [code]: {
          titleSource: form.title,
          title: "",
          questions: prev[code].questions.map((q, qi) => ({
            ...q,
            source: form.questions[qi].question,
            text: "",
            options: q.options.map((o, oi) => ({
              ...o,
              source: form.questions[qi].options[oi].text,
              text: "",
            })),
          })),
        },
      }));
      setSaved((prev) => {
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
      setDirty((prev) => {
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
      toast.success(result.message);
    });
  };

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-2 mb-4 flex flex-wrap items-center gap-2 border-b bg-background px-2 py-3">
        <Select value={code} onValueChange={setCode} disabled={pending}>
          <SelectTrigger className="w-56" aria-label="Language">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {languages.map((l) => (
              <SelectItem key={l.code} value={l.code}>
                {l.name}
                {dirty.has(l.code) ? " •" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          disabled={pending || outstanding === 0}
          onClick={() => autoTranslate(true)}
        >
          <Sparkles /> {pending ? "Working..." : `Auto-translate ${outstanding} item(s)`}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={() => autoTranslate(false)}
        >
          Re-translate all
        </Button>
        <div className="ml-auto flex gap-2">
          {saved.has(code) && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={remove}
            >
              Remove
            </Button>
          )}
          <Button type="button" disabled={pending || !dirty.has(code)} onClick={save}>
            Save {language.name}
          </Button>
        </div>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        {outstanding === 0
          ? "Everything on this form is translated."
          : `${outstanding} item(s) are untranslated or their English has changed. Students see English for anything left blank.`}{" "}
        Auto-translate fills in a draft to review; nothing reaches students until you save.
      </p>

      <Card className="mb-4">
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs text-muted-foreground">Title</Label>
            <StatusBadge
              entry={{ source: draft.titleSource, text: draft.title }}
              english={form.title}
            />
          </div>
          <p className="text-sm">{form.title}</p>
          <Input lang={code} value={draft.title} onChange={(e) => setTitle(e.target.value)} />
        </CardContent>
      </Card>

      {form.questions.map((question, qi) => {
        const entry = draft.questions[qi];
        const isMatrix = question.question.includes(MATRIX_SEPARATOR);
        return (
          <Card key={question.id} className="mb-4">
            <CardContent className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm">
                  <span className="text-muted-foreground">{qi + 1}. </span>
                  {question.question}
                </p>
                <StatusBadge entry={entry} english={question.question} />
              </div>
              <Textarea
                lang={code}
                rows={2}
                aria-label={`Question ${qi + 1} in ${language.name}`}
                value={entry.text}
                onChange={(e) => setQuestion(qi, e.target.value)}
              />
              {isMatrix && (
                <p className="text-xs text-muted-foreground">
                  Keep &ldquo;{MATRIX_SEPARATOR.trim()}&rdquo; between the shared
                  question and the row label so the grid still groups.
                </p>
              )}
              <div className="space-y-1.5 border-t pt-3">
                <Label className="text-xs text-muted-foreground">Options</Label>
                {question.options.map((option, oi) => (
                  <div
                    key={`${option.code}-${oi}`}
                    className={`grid grid-cols-[1fr_1fr_auto] items-center gap-2 ${option.hidden ? "opacity-50" : ""}`}
                  >
                    <span className="text-sm">
                      {option.text}
                      {option.hidden && " (hidden)"}
                    </span>
                    <Input
                      lang={code}
                      aria-label={`Option "${option.text}" in ${language.name}`}
                      value={entry.options[oi].text}
                      onChange={(e) => setOption(qi, oi, e.target.value)}
                    />
                    <div className="w-28 text-right">
                      <StatusBadge entry={entry.options[oi]} english={option.text} />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

export default FormTranslationEditor;
