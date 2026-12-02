"use client";

import Cookies from "js-cookie";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LANG_COOKIE } from "@/config/studentStrings";
import { useI18n } from "./I18nProvider";

const ENGLISH = "en";

const LanguageSwitcher = () => {
  const { language, languages, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (languages.length === 0) return null;

  const onChange = (code: string) => {
    if (code === ENGLISH) {
      Cookies.remove(LANG_COOKIE, { path: "/" });
    } else {
      Cookies.set(LANG_COOKIE, code, {
        path: "/",
        expires: 365,
        sameSite: "lax",
      });
    }
    // Re-render server components in the new language. Client state, such as
    // answers already chosen on the form, is kept.
    startTransition(() => router.refresh());
  };

  return (
    <Select value={language?.code ?? ENGLISH} onValueChange={onChange}>
      <SelectTrigger
        aria-label={t("language")}
        className="w-auto gap-2 bg-background"
        disabled={pending}
      >
        <Languages className="h-4 w-4" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={ENGLISH}>English</SelectItem>
        {languages.map((l) => (
          <SelectItem key={l.code} value={l.code} lang={l.code}>
            {l.nativeName}
            {l.nativeName !== l.name && (
              <span className="text-muted-foreground"> · {l.name}</span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default LanguageSwitcher;
