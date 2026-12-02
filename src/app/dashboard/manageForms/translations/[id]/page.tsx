import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import FormTranslationEditor from "@/components/translations/FormTranslationEditor";
import { getLanguagesForAdmin, getSingleForm } from "@/utils/actions";
import { buildDraft } from "@/utils/formTranslation";

const FormTranslationsPage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) => {
  const { id } = await params;
  const { lang } = await searchParams;
  const [form, languages] = await Promise.all([
    getSingleForm(id),
    getLanguagesForAdmin(),
  ]);

  const saved = new Map((form.translations ?? []).map((t) => [t.language, t]));
  const drafts = Object.fromEntries(
    languages.map((l) => [l.code, buildDraft(form, saved.get(l.code))])
  );

  return (
    <div className="max-w-4xl">
      <Button variant="ghost" size="sm" className="-ml-2 mb-4" asChild>
        <Link href="/dashboard/manageForms">
          <ChevronLeft /> Forms
        </Link>
      </Button>
      <h2 className="text-3xl font-medium tracking-wider">Translate form</h2>
      <p className="mt-1 mb-6 text-muted-foreground">
        {form.title} ({form.type}-survey)
      </p>

      {languages.length === 0 ? (
        <p className="text-sm">
          No student languages are set up yet.{" "}
          <Link href="/dashboard/manageForms/languages" className="underline">
            Add a language
          </Link>{" "}
          first.
        </p>
      ) : (
        <FormTranslationEditor
          formId={form.id}
          form={{ title: form.title, questions: form.questions }}
          languages={languages.map(({ code, name, nativeName }) => ({
            code,
            name,
            nativeName,
          }))}
          initialDrafts={drafts}
          savedLanguages={[...saved.keys()]}
          initialLanguage={
            languages.find((l) => l.code === lang)?.code ?? languages[0].code
          }
        />
      )}
    </div>
  );
};

export default FormTranslationsPage;
