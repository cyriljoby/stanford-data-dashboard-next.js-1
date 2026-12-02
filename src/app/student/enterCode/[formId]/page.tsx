import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import FormInput from "@/components/form/FormInput";
import React from "react";
import { SubmitButton } from "@/components/form/Buttons";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import FormContainer from "@/components/form/FormContainer";
import { findUserByCode, getSingleActiveForm } from "@/utils/actions";
import { Input } from "@/components/ui/input";
import Logo from "@/components/global/Logo";
import { getStudentI18n, makeT } from "@/utils/i18n";

const EnterCodePage = async ({ params }: any) => {
  const { formId } = await params;
  const { provideCertificate } = await getSingleActiveForm(formId);
  const t = makeT((await getStudentI18n()).strings);

  return (
    <div className="grid h-lvh place-items-center">
      <Card className="w-full max-w-lg">
        <Logo />
        <CardHeader>
          <CardTitle>{t("enterCodeTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <FormContainer action={findUserByCode}>
            <Input name="formId" type="hidden" value={formId} />
            <FormInput name="code" type="text" label={t("teacherCode")} />
            <SubmitButton
              text={t("next")}
              pendingText={t("pleaseWait")}
              className="w-full"
            />
          </FormContainer>
        </CardContent>
        {!provideCertificate && (
          <CardFooter>
            {t("noTeacherCode")}
            <Button variant="link" className="pl-1" asChild>
              <Link href={`/student/selectStudentLocation/${formId}`}>
                {t("clickHere")}
              </Link>
            </Button>
          </CardFooter>
        )}
      </Card>
    </div>
  );
};

export default EnterCodePage;
