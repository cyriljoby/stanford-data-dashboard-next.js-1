import { I18nProvider } from "@/components/i18n/I18nProvider";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import { getStudentI18n } from "@/utils/i18n";

const StudentLayout = async ({ children }: { children: React.ReactNode }) => {
  const { language, languages, strings } = await getStudentI18n();

  return (
    <I18nProvider language={language} languages={languages} strings={strings}>
      <div lang={language?.code ?? "en"} className="relative">
        <div className="absolute right-4 top-4 z-10">
          <LanguageSwitcher />
        </div>
        {children}
      </div>
    </I18nProvider>
  );
};

export default StudentLayout;
