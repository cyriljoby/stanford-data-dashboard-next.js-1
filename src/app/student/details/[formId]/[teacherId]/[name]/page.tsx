import StudentDetailsForm from "@/components/studentDetails/StudentDetailsForm";
import { Card, CardContent } from "@/components/ui/card";
import { getSingleActiveForm, getUserLocations, getAllForms } from "@/utils/actions";
import { UserLocation } from "@prisma/client";
import Logo from "@/components/global/Logo";
import { getStudentI18n, makeT } from "@/utils/i18n";
import { applyFormTranslation } from "@/utils/formTranslation";

const DetailsPage = async ({ params }: any) => {
  const routeParams = await params;
  const { formId, teacherId, name } = routeParams;

  const decodedName = decodeURIComponent(name);
  const joinedWithTeacherCode = teacherId !== "0" && name !== "notapplicable";
  const { language, strings } = await getStudentI18n();
  const t = makeT(strings);
  const title = joinedWithTeacherCode
    ? t("joinedClass", { name: decodedName })
    : t("enterGradeToContinue");

  const form = await getSingleActiveForm(formId);
  const translated = applyFormTranslation(form, language?.code ?? null);
  const allForms = await getAllForms();
  let teacherLocations: UserLocation[] = [];
  if (joinedWithTeacherCode) {
    teacherLocations = await getUserLocations(teacherId);
  }

  return (
    <div className="grid h-lvh place-items-center">
      <Card className="w-full max-w-lg">
        <Logo />
        <CardContent>
          <h3 className="font-semibold mb-6">{title}</h3>
          <StudentDetailsForm
            teacherLocations={teacherLocations}
            formTitle={form.title}
            translatedTitle={translated.translated ? translated.title : null}
            formType={form.type}
            routeParams={routeParams}
            allForms={allForms}
          />
        </CardContent>
      </Card>
    </div>
  );
};

export default DetailsPage;
