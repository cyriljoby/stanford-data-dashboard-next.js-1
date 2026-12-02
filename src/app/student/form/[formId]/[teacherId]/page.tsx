import TitleInput from "@/components/addForm/TitleInput";
import StudentForm from "@/components/studentForm/StudentForm";
import { getSingleActiveForm } from "@/utils/actions";
import { applyFormTranslation } from "@/utils/formTranslation";
import { getStudentI18n, makeT } from "@/utils/i18n";
import React from "react";

const FormPage = async ({ params }: any) => {
  const { formId, teacherId } = await params;
  const form = await getSingleActiveForm(formId);
  const { language, strings } = await getStudentI18n();
  const t = makeT(strings);

  // Only the displayed text changes; question ids and option codes, which are
  // what responses store, are the same in every language.
  const { title, questions, translated } = applyFormTranslation(
    form,
    language?.code ?? null
  );

  return (
    <div className="w-full mx-auto p-8 pt-16 max-w-3xl">
      {/* Keyed so the title updates when the student switches language. */}
      <TitleInput key={title} defaultValue={title} disabled={true} />
      {language && !translated && (
        <p className="mt-4 rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          {t("formNotTranslated", { language: language.nativeName })}
        </p>
      )}
      <StudentForm
        questions={questions}
        formId={formId}
        teacherId={teacherId}
      />
    </div>
  );
};

export default FormPage;
