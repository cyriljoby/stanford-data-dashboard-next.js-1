// Every piece of fixed interface text a student sees, in English. Translated
// copies live on the Language model under the same keys. Adding a key here is
// safe: languages without it fall back to English until an admin runs
// "Translate missing" on the languages page.
export const EN_STUDENT_STRINGS = {
  language: "Language",
  next: "Next",
  submit: "Submit",
  pleaseWait: "Please wait...",

  enterCodeTitle: "Enter Code",
  teacherCode: "Teacher code",
  noTeacherCode: "Don't have a teacher code?",
  clickHere: "Click here",
  invalidTeacherCode: "Invalid teacher code",

  selectLocationTitle: "Select a Location",
  selectLocationDescription: "Please select your school location.",
  country: "Country",
  state: "State",
  city: "City",
  school: "School",
  selectCountry: "Select a country",
  selectState: "Select a state",
  selectCity: "Select a city",
  selectSchool: "Select a school",
  noResults: "No results found.",
  fillLocationFields: "Please fill out all required location fields",

  joinedClass: "You have joined {name}'s class",
  enterGradeToContinue: "Please enter your grade to continue",
  selectYourSchool: "Select your school",
  period: "Period",
  selectYourPeriod: "Select your period",
  grade: "Grade",
  selectYourGrade: "Select your grade",
  kindergarten: "K",
  collegeOrAbove: "College or above",
  form: "Form",
  selectYourForm: "Select your form",
  when: "When",
  selectWhen: "Select when you are taking this form",
  beforeLesson: "Before lesson",
  afterLesson: "After lesson",

  formNotTranslated:
    "This form isn't available in {language} yet, so it is shown in English.",

  responseRecorded: "Your response has been recorded.",
  yourCertificate: "Your Certificate",
  certificateEmailed:
    "Your certificate has been emailed. You can also view it below.",
  certificateTitle: "Certificate of Completion",
  certificateDescription:
    "Enter your name and any emails other than your teacher that you want to receive your certificate. Neither will be stored or linked to your form response.",
  name: "Name",
  email: "Email",
  emailCertificate: "Email certificate",
} as const;

export type StudentStringKey = keyof typeof EN_STUDENT_STRINGS;
export type StudentStrings = Record<StudentStringKey, string>;

export const STUDENT_STRING_KEYS = Object.keys(
  EN_STUDENT_STRINGS
) as StudentStringKey[];

// Name of the cookie holding the student's chosen language code. A cookie
// rather than localStorage so server components can render in that language.
export const LANG_COOKIE = "studentLang";

export const formatString = (
  template: string,
  vars?: Record<string, string>
) =>
  vars
    ? template.replace(/\{(\w+)\}/g, (match, key) => vars[key] ?? match)
    : template;

// Merge a stored translation over English, ignoring blank or non-string
// values so a half-finished translation never shows an empty label.
export const mergeStudentStrings = (stored: unknown): StudentStrings => {
  const merged: StudentStrings = { ...EN_STUDENT_STRINGS };
  if (stored && typeof stored === "object") {
    for (const key of STUDENT_STRING_KEYS) {
      const value = (stored as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) merged[key] = value;
    }
  }
  return merged;
};
