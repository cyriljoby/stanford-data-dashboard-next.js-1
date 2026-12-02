"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CgTrash } from "react-icons/cg";
import { ChevronDown, ChevronRight, Sparkles } from "lucide-react";
import { useTranslateAllForms } from "./TranslateAllForms";
import FormContainer from "@/components/form/FormContainer";
import { ConfirmBeforeProceedingBtn, SubmitButton } from "@/components/form/Buttons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addLanguage,
  deleteLanguage,
  saveLanguageStrings,
  translateMissingLanguageStrings,
} from "@/utils/actions";
import { EN_STUDENT_STRINGS, STUDENT_STRING_KEYS } from "@/config/studentStrings";

type AdminLanguage = {
  code: string;
  name: string;
  nativeName: string;
  strings: Record<string, string>;
  formCount: number;
};

const InterfaceTextEditor = ({ language }: { language: AdminLanguage }) => {
  const [strings, setStrings] = useState(language.strings);
  const [pending, startTransition] = useTransition();
  const missing = STUDENT_STRING_KEYS.filter((key) => !strings[key]?.trim()).length;

  const run = (fn: () => Promise<{ message: string; errorMessage?: boolean; strings?: Record<string, string> }>) =>
    startTransition(async () => {
      const result = await fn();
      if (result.errorMessage) {
        toast.error(result.message);
        return;
      }
      if (result.strings) setStrings(result.strings);
      toast.success(result.message);
    });

  return (
    <div className="mt-4 border-t pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {missing > 0
            ? `${missing} item(s) have no translation and show in English.`
            : "Every item is translated."}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending || missing === 0}
            onClick={() =>
              run(() => translateMissingLanguageStrings(language.code, strings))
            }
          >
            <Sparkles /> Translate missing
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => run(() => saveLanguageStrings(language.code, strings))}
          >
            {pending ? "Working..." : "Save"}
          </Button>
        </div>
      </div>
      <div className="space-y-2">
        {STUDENT_STRING_KEYS.map((key) => (
          <div key={key} className="grid gap-2 md:grid-cols-2 md:items-center">
            <Label htmlFor={`${language.code}-${key}`} className="text-sm font-normal text-muted-foreground">
              {EN_STUDENT_STRINGS[key]}
            </Label>
            <Input
              id={`${language.code}-${key}`}
              lang={language.code}
              value={strings[key] ?? ""}
              placeholder="Not translated, shows in English"
              onChange={(e) =>
                setStrings((prev) => ({ ...prev, [key]: e.target.value }))
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
};

const LanguageCard = ({
  language,
  isOpen,
  onToggle,
}: {
  language: AdminLanguage;
  isOpen: boolean;
  onToggle: () => void;
}) => {
  const translateAll = useTranslateAllForms({ code: language.code, name: language.name });

  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-medium">
              <span lang={language.code}>{language.nativeName}</span>
              {language.nativeName !== language.name && (
                <span className="text-muted-foreground"> · {language.name}</span>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {language.code} · translated on {language.formCount} form
              {language.formCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {translateAll.trigger}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={isOpen}
              onClick={onToggle}
            >
              {isOpen ? <ChevronDown /> : <ChevronRight />}
              Interface text
            </Button>
            {!translateAll.busy && (
              <ConfirmBeforeProceedingBtn
                text="delete language"
                action={deleteLanguage.bind(null, { code: language.code })}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${language.name}`}
                  className="text-destructive"
                >
                  <CgTrash />
                </Button>
              </ConfirmBeforeProceedingBtn>
            )}
          </div>
        </div>
        {translateAll.banner}
        {isOpen && <InterfaceTextEditor language={language} />}
      </CardContent>
    </Card>
  );
};

const LanguagesManager = ({ languages }: { languages: AdminLanguage[] }) => {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="mt-6 space-y-4">
      <Card>
        <CardContent>
          <FormContainer action={addLanguage}>
            <Label htmlFor="language">Add a language</Label>
            <div className="mt-2 flex gap-2">
              <Input
                id="language"
                name="language"
                placeholder="e.g. Spanish, Vietnamese, Chinese (Simplified)"
                required
              />
              <SubmitButton
                text="Add"
                size="default"
                pendingText="Translating..."
              />
            </div>
          </FormContainer>
        </CardContent>
      </Card>

      {languages.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No languages yet. Students only see English, and the language menu is
          hidden.
        </p>
      )}

      {languages.map((language) => (
        <LanguageCard
          key={language.code}
          language={language}
          isOpen={open === language.code}
          onToggle={() => setOpen(open === language.code ? null : language.code)}
        />
      ))}
    </div>
  );
};

export default LanguagesManager;
