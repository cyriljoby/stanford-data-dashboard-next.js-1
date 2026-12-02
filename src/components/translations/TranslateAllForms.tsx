"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleAlert, CircleCheck, Languages, Loader2, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { autoTranslateAndSaveForm, getFormsToTranslate } from "@/utils/actions";

// Forms translated at the same time. Each form already sends its chunks in
// parallel, so a small number keeps us clear of rate limits.
const CONCURRENCY = 2;

type FormRef = { id: string; title: string; type: string; outstanding: number };

type State =
  | { stage: "idle" }
  | { stage: "checking" }
  | { stage: "confirm"; forms: FormRef[]; activeCount: number }
  | {
      stage: "running" | "done";
      total: number;
      done: number;
      translated: number;
      current: FormRef[];
      failed: (FormRef & { message: string })[];
      stopping: boolean;
    };

const formLabel = (f: { title: string; type: string }) => `${f.title} (${f.type})`;

// "Translate all forms" for one language: a button for the card header and a
// banner for the card body that walks through confirm → progress → summary.
export const useTranslateAllForms = ({ code, name }: { code: string; name: string }) => {
  const router = useRouter();
  const [state, setState] = useState<State>({ stage: "idle" });
  const stopRef = useRef(false);

  const check = async () => {
    setState({ stage: "checking" });
    const result = await getFormsToTranslate(code);
    if (!("forms" in result)) {
      setState({ stage: "idle" });
      toast.error(result.message);
      return;
    }
    if (result.forms.length === 0) {
      setState({ stage: "idle" });
      toast.success(`All ${result.activeCount} active forms are already translated into ${name}.`);
      return;
    }
    setState({ stage: "confirm", forms: result.forms, activeCount: result.activeCount });
  };

  const run = async (forms: FormRef[]) => {
    stopRef.current = false;
    setState({
      stage: "running",
      total: forms.length,
      done: 0,
      translated: 0,
      current: [],
      failed: [],
      stopping: false,
    });

    const update = (fn: (s: Extract<State, { stage: "running" | "done" }>) => State) =>
      setState((prev) => (prev.stage === "running" || prev.stage === "done" ? fn(prev) : prev));

    // Pre-surveys go first and finish before the rest start, so a post-survey
    // reuses its pre-survey's saved wording instead of being translated at the
    // same moment and coming out worded differently.
    const phases = [forms.filter((f) => f.type === "pre"), forms.filter((f) => f.type !== "pre")];
    let queue: FormRef[] = [];
    const worker = async () => {
      while (queue.length > 0 && !stopRef.current) {
        const form = queue.shift()!;
        update((s) => ({ ...s, current: [...s.current, form] }));
        let res;
        try {
          res = await autoTranslateAndSaveForm({ formId: form.id, languageCode: code });
        } catch {
          res = { message: "Request failed", errorMessage: true as const };
        }
        const failed = "errorMessage" in res && !!res.errorMessage;
        update((s) => ({
          ...s,
          done: s.done + 1,
          current: s.current.filter((f) => f.id !== form.id),
          translated: s.translated + ("count" in res && res.count > 0 ? 1 : 0),
          failed: failed ? [...s.failed, { ...form, message: res.message }] : s.failed,
        }));
      }
    };
    for (const phase of phases) {
      if (stopRef.current) break;
      queue = [...phase];
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    }

    update((s) => ({ ...s, stage: "done", current: [] }));
    router.refresh();
  };

  const busy = state.stage !== "idle" && state.stage !== "done";

  const trigger = (
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={check}>
      {state.stage === "checking" ? <Loader2 className="animate-spin" /> : <Languages />}
      {state.stage === "checking" ? "Checking..." : "Translate all forms"}
    </Button>
  );

  let banner: React.ReactNode = null;

  if (state.stage === "confirm") {
    const items = state.forms.reduce((sum, f) => sum + f.outstanding, 0);
    banner = (
      <Alert className="mt-4 border-primary/40 bg-primary/5">
        <Languages />
        <AlertTitle>
          Translate {state.forms.length} of {state.activeCount} active forms into {name}?
        </AlertTitle>
        <AlertDescription>
          <p>
            {items.toLocaleString()} item(s) are untranslated or their English changed.
            Existing translations, including hand edits, are kept. Each form is saved as
            soon as it&apos;s done, and students will see it right away.
          </p>
          <div className="mt-2 flex gap-2">
            <Button type="button" size="sm" onClick={() => run(state.forms)}>
              Translate {state.forms.length} forms
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setState({ stage: "idle" })}
            >
              Cancel
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  if (state.stage === "running") {
    const pct = Math.round((state.done / state.total) * 100);
    banner = (
      <Alert className="mt-4 border-primary/40 bg-primary/5" role="status">
        <Loader2 className="animate-spin" />
        <AlertTitle>
          {state.stopping ? "Stopping after the current forms..." : `Translating into ${name}...`}
        </AlertTitle>
        <AlertDescription className="w-full min-w-0">
          <div className="flex w-full items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={state.total}
              aria-valuenow={state.done}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="tabular-nums text-foreground">
              {state.done} / {state.total}
            </span>
          </div>
          {state.current.length > 0 && (
            <ul className="w-full min-w-0">
              {state.current.map((f) => (
                <li key={f.id} className="truncate" title={formLabel(f)}>
                  Now: {formLabel(f)}
                </li>
              ))}
            </ul>
          )}
          {state.failed.length > 0 && (
            <p className="text-destructive">{state.failed.length} failed so far</p>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-1"
            disabled={state.stopping}
            onClick={() => {
              stopRef.current = true;
              setState((prev) => (prev.stage === "running" ? { ...prev, stopping: true } : prev));
            }}
          >
            Stop
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (state.stage === "done") {
    const upToDate = state.done - state.translated - state.failed.length;
    const notStarted = state.total - state.done;
    const ok = state.failed.length === 0 && notStarted === 0;
    banner = (
      <Alert
        className={`mt-4 pr-10 ${ok ? "border-green-600/40 bg-green-600/5" : "border-amber-500/50 bg-amber-500/5"}`}
        role="status"
      >
        {ok ? <CircleCheck className="!text-green-600" /> : <CircleAlert className="!text-amber-600" />}
        <AlertTitle>
          {state.stopping ? "Stopped" : ok ? `Done translating into ${name}` : "Finished with problems"}
        </AlertTitle>
        <AlertDescription>
          <p>
            {state.translated} form(s) translated
            {upToDate > 0 && `, ${upToDate} already up to date`}
            {state.failed.length > 0 && `, ${state.failed.length} failed`}
            {notStarted > 0 && `, ${notStarted} not started`}.
            {(state.failed.length > 0 || notStarted > 0) &&
              " Run it again to pick up the rest."}
          </p>
          {state.failed.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {state.failed.map((f) => (
                <li key={f.id}>
                  <Link
                    href={`/dashboard/manageForms/translations/${f.id}?lang=${code}`}
                    className="text-foreground underline"
                  >
                    {formLabel(f)}
                  </Link>
                  <span className="text-destructive">: {f.message}</span>
                </li>
              ))}
            </ul>
          )}
        </AlertDescription>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Dismiss"
          className="absolute top-2 right-2 size-7"
          onClick={() => setState({ stage: "idle" })}
        >
          <X />
        </Button>
      </Alert>
    );
  }

  return { trigger, banner, busy };
};
