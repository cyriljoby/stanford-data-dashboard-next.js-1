"use server";
import { prisma } from "../db";
import { renderError } from "../helpers";
import {
  createResponseWithTeacherSchema,
  validateWithZodSchema,
} from "../schemas";
import { getUser } from "./userActions";
import { getStudentI18n } from "../i18n";
import { applyFormTranslation } from "../formTranslation";

export const createResponseWithTeacher = async (
  prevState: any,
  formData: FormData
) => {
  try {
    const rawData = Object.fromEntries(formData);
    rawData.details = rawData.details
      ? JSON.parse(rawData.details as string)
      : null;

    const answers = Object.entries(rawData)
      .filter(
        ([key]) => !["formId", "teacherId", "location", "details"].includes(key)
      )
      .map(([key, value]) => ({ questionId: key, optionCode: Number(value) }));

    const validatedData = validateWithZodSchema(
      createResponseWithTeacherSchema,
      { ...rawData, answers }
    );

    const response = {
      formId: validatedData.formId,
      teacherId: validatedData.teacherId,
      teacherLocationId: validatedData.details.locationId,
      grade: validatedData.details.grade,
      period: validatedData.details.period ?? null,
      answers: validatedData.answers,
    };

    const form = await prisma.form.findUnique({
      where: {
        id: response.formId,
      },
    });

    if (!form) {
      throw Error("Invalid form id");
    }

    const validQuestionIds = new Set(
      form.questions.map((question: { id: string }) => question.id)
    );
    response.answers = response.answers.filter((answer) =>
      validQuestionIds.has(answer.questionId)
    );

    const teacher = await prisma.user.findUnique({
      where: {
        id: response.teacherId,
      },
    });

    if (!teacher) {
      throw Error("Invalid teacher id");
    }

    const teacherLocation = await prisma.userLocation.findUnique({
      where: {
        id: response.teacherLocationId,
      },
    });

    if (!teacherLocation) {
      throw Error("Invalid location id");
    }

    if (teacherLocation.userId !== response.teacherId) {
      throw Error("Invalid location id for the specified teacher");
    }

    if (teacherLocation.multiplePeriods && response.period === null) {
      throw Error("Period is a required field");
    }

    await prisma.responseWithTeacher.create({
      data: {
        ...response,
      },
    });

    // Build query params including title (avoids path encoding issues with slashes)
    // `title` stays English for the certificate; `displayTitle` is what the
    // student sees on the success page.
    const { language } = await getStudentI18n();
    const queryParams = new URLSearchParams({
      title: form.title,
      displayTitle: applyFormTranslation(form, language?.code ?? null).title,
    });

    if (form.provideCertificate) {
      queryParams.set("certificate", "true");
      queryParams.set("teacherId", teacher.id);
      queryParams.set("teacherEmail", teacher.email);
      queryParams.set("teacherName", teacher.name);
    }

    return {
      message: "Successfully submitted form",
      redirect: `/student/submissionSuccess?${queryParams.toString()}`,
    };
  } catch (error) {
    return renderError(error);
  }
};

export const getResponsesWithTeacherCount = async () => {
  const { userId } = await getUser();

  const responsesWithTeacher = await prisma.responseWithTeacher.findMany({
    where: {
      teacherId: userId as string,
    },
    include: {
      form: true,
    },
  });

  let numPreResponses = 0;
  let numPostResponses = 0;

  for (let i = 0; i < responsesWithTeacher.length; i++) {
    if (responsesWithTeacher[i].form.type === "pre") {
      numPreResponses += 1;
    } else {
      numPostResponses += 1;
    }
  }

  return { numPreResponses, numPostResponses };
};
