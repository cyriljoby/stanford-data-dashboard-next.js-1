import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";

// Server-only. Created on first use so a missing ANTHROPIC_API_KEY only
// affects auto-translate, not every page that imports the server actions.
let anthropic: Anthropic | null = null;
const getClient = () => (anthropic ??= new Anthropic());

const MODEL = "claude-opus-5-5";
// Items per request. Keeps each response well under max_tokens and lets a
// long form translate in parallel instead of one slow call.
const CHUNK_SIZE = 60;

const SYSTEM_PROMPT = `You translate the text of research surveys that K-12 students fill out in class, along with the buttons and labels around them.

Translate every item from English into the requested language.

- Keep the meaning exact. These are research survey items: don't soften, intensify, or reinterpret a statement, and keep answer options in the same order and degree, so an agreement or frequency scale stays a clearly ordered scale.
- Use plain, natural wording a student would understand, in the register a teacher would use with students.
- Keep placeholders in curly braces, such as {name}, exactly as written.
- Keep numbers. Keep proper nouns and acronyms unless the language has a standard form for them.
- An item that is only a code, number, or symbol stays as it is.
- Return exactly one translation for every id you are given.`;

const TranslationsSchema = z.object({
  translations: z.array(z.object({ id: z.string(), text: z.string() })),
});

const LanguageInfoSchema = z.object({
  code: z.string(),
  englishName: z.string(),
  nativeName: z.string(),
});

export class TranslationError extends Error {}

const describeApiError = (error: unknown): never => {
  if (error instanceof Anthropic.AnthropicError && !(error instanceof Anthropic.APIError)) {
    // Thrown by the client itself, most often when no API key is configured.
    throw new TranslationError(
      `Auto-translate couldn't run (${error.message}). Check that ANTHROPIC_API_KEY is set on the server.`
    );
  }
  if (error instanceof Anthropic.AuthenticationError) {
    throw new TranslationError(
      "Auto-translate isn't set up: add ANTHROPIC_API_KEY to the server environment."
    );
  }
  if (error instanceof Anthropic.RateLimitError) {
    throw new TranslationError(
      "The translation service is busy. Try again in a minute."
    );
  }
  if (error instanceof Anthropic.APIConnectionError) {
    throw new TranslationError("Couldn't reach the translation service.");
  }
  if (error instanceof Anthropic.APIError) {
    throw new TranslationError(
      `The translation service returned an error (${error.status}).`
    );
  }
  throw error;
};

const translateChunk = async (
  items: { id: string; text: string }[],
  languageName: string
): Promise<Map<string, string>> => {
  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(TranslationsSchema),
      },
      // If a safety classifier declines, retry on a fallback model chosen by
      // the API instead of failing the whole translation.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Target language: ${languageName}\n\nItems (JSON):\n${JSON.stringify(items)}`,
        },
      ],
    });
  } catch (error) {
    describeApiError(error);
  }

  if (response!.stop_reason === "refusal") {
    throw new TranslationError(
      "The translation service declined this text. Try again, or enter the translation by hand."
    );
  }
  if (response!.stop_reason === "max_tokens" || !response!.parsed_output) {
    throw new TranslationError("The translation came back incomplete. Try again.");
  }

  const result = new Map(
    response!.parsed_output.translations.map((t) => [t.id, t.text])
  );
  const missing = items.filter((item) => !result.get(item.id)?.trim());
  if (missing.length > 0) {
    throw new TranslationError(
      `The translation skipped ${missing.length} item(s). Try again.`
    );
  }
  return result;
};

// Translate a set of English strings, identified by caller-chosen ids.
export const translateItems = async (
  items: { id: string; text: string }[],
  languageName: string
): Promise<Map<string, string>> => {
  const chunks: { id: string; text: string }[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    chunks.push(items.slice(i, i + CHUNK_SIZE));
  }

  const results = await Promise.all(
    chunks.map((chunk) => translateChunk(chunk, languageName))
  );
  return new Map(results.flatMap((m) => [...m]));
};

// Translate distinct strings: repeated text (shared answer scales, matrix
// stems) is sent once.
export const translateTexts = async (
  texts: string[],
  languageName: string
): Promise<Map<string, string>> => {
  const unique = [...new Set(texts.filter((t) => t.trim()))];
  const byId = await translateItems(
    unique.map((text, i) => ({ id: String(i), text })),
    languageName
  );
  return new Map(unique.map((text, i) => [text, byId.get(String(i))!]));
};

// Normalize what an admin typed ("spanish", "Español", "zh-TW") into a
// language code and display names.
export const identifyLanguage = async (input: string) => {
  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(LanguageInfoSchema),
      },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system:
        "Identify the human language the user names. Return its BCP 47 language tag (e.g. es, zh-Hans, pt-BR; include a script or region only when the user's wording implies one), its name in English, and its name written in that language itself. If the text does not name a real language, return an empty code.",
      messages: [{ role: "user", content: input }],
    });
  } catch (error) {
    describeApiError(error);
  }

  const info = response!.parsed_output;
  if (response!.stop_reason !== "end_turn" || !info || !info.code.trim()) {
    throw new TranslationError(`"${input}" wasn't recognized as a language.`);
  }
  return {
    code: info.code.trim(),
    name: info.englishName.trim(),
    nativeName: info.nativeName.trim(),
  };
};
