"use client";

import TitleInput from "@/components/addForm/TitleInput";
import { SubmitButton } from "@/components/form/Buttons";
import FormInput from "@/components/form/FormInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { emailCertificate } from "@/utils/actions";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { useI18n } from "@/components/i18n/I18nProvider";

const SubmissionSuccessContent = () => {
  const { t } = useI18n();
  const [certificateUrl, setCertificateUrl] = useState<string | null>(null);

  useEffect(() => {
    localStorage.removeItem("studentLocation");
    localStorage.removeItem("studentDetails");
  }, []);

  const searchParams = useSearchParams();
  const title = searchParams.get("title") || "";
  const displayTitle = searchParams.get("displayTitle") || title;
  const showCertificate = searchParams.get("certificate") === "true";
  const teacherEmail = searchParams.get("teacherEmail") || "";
  const teacherName = searchParams.get("teacherName") || "";

  const [state, formAction] = useFormState(emailCertificate, {
    message: "",
    certificateUrl: "",
  });

  // Update certificate URL when form is submitted successfully
  useEffect(() => {
    if (state && "certificateUrl" in state && state.certificateUrl) {
      setCertificateUrl(state.certificateUrl);
    }
  }, [state]);

  return (
    <div className="w-full mx-auto p-8 pt-16 max-w-3xl">
      <TitleInput
        defaultValue={displayTitle}
        description={t("responseRecorded")}
        disabled={true}
      />

      {certificateUrl && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>{t("yourCertificate")}</CardTitle>
            <CardDescription>{t("certificateEmailed")}</CardDescription>
          </CardHeader>
          <CardContent>
            <iframe
              src={certificateUrl}
              className="w-full h-[600px] border rounded"
              title="Certificate of Completion"
            />
          </CardContent>
        </Card>
      )}

      {showCertificate && !certificateUrl && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>{t("certificateTitle")}</CardTitle>
            <CardDescription>{t("certificateDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction}>
              <input type="hidden" name="formTitle" value={title} />
              <input type="hidden" name="teacherEmail" value={teacherEmail} />
              <input type="hidden" name="teacherName" value={teacherName} />
              <FormInput name="name" type="text" label={t("name")} />
              <FormInput
                name="email"
                type="email"
                label={t("email")}
                required={false}
              />
              <SubmitButton
                text={t("emailCertificate")}
                pendingText={t("pleaseWait")}
                className="w-full"
              />
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

const SubmissionSuccessPage = () => {
  return (
    <Suspense fallback={<div className="w-full mx-auto p-8 max-w-3xl">Loading...</div>}>
      <SubmissionSuccessContent />
    </Suspense>
  );
};

export default SubmissionSuccessPage;
