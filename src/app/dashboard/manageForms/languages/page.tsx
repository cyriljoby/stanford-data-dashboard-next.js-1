import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import LanguagesManager from "@/components/translations/LanguagesManager";
import { getLanguagesForAdmin } from "@/utils/actions";

const LanguagesPage = async () => {
  const languages = await getLanguagesForAdmin();

  return (
    <div className="max-w-4xl">
      <Button variant="ghost" size="sm" className="-ml-2 mb-4" asChild>
        <Link href="/dashboard/manageForms">
          <ChevronLeft /> Forms
        </Link>
      </Button>
      <h2 className="text-3xl font-medium tracking-wider">Student languages</h2>
      <p className="mt-2 mb-8 text-muted-foreground">
        Students can switch to any language listed here. Adding a language
        auto-translates the buttons and labels students see. Translate each
        form from its row menu on the Forms page.
      </p>
      <Separator />
      <LanguagesManager languages={languages} />
    </div>
  );
};

export default LanguagesPage;
