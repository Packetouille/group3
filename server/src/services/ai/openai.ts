import { z } from "zod";
import { env } from "../../config/env";
import { HttpException } from "../../utils/httpExceptions";
import { logger } from "../../utils/logger";

type JsonSchema = Record<string, unknown>;

/**
 * Turns a flat Zod answer schema into the JSON schema OpenAI's strict mode accepts, and throws for anything strict
 * mode rejects: a top level that isn't an object, objects that allow extra fields or have optional fields (use
 * .nullable() instead), and oneOf/allOf/not (z.discriminatedUnion emits oneOf; z.union emits anyOf, which is fine).
 */
export function strictJsonSchema(schema: z.ZodType): JsonSchema {
  const { $schema: _, ...json } = z.toJSONSchema(schema) as JsonSchema;
  if (json.type !== "object") throw new Error("OpenAI answer schemas need an object at the top level");
  const check = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(check);
    if (!node || typeof node !== "object") return;
    const object = node as JsonSchema;
    if (["oneOf", "allOf", "not"].some((keyword) => keyword in object)) {
      throw new Error("OpenAI answer schemas can't use oneOf, allOf, or not; use z.union");
    }
    if (object.type === "object") {
      const required = (object.required as string[] | undefined) ?? [];
      const fields = Object.keys((object.properties as JsonSchema | undefined) ?? {});
      if (object.additionalProperties !== false) {
        throw new Error(`OpenAI answer schemas need strict objects: ${fields.join(", ")}`);
      }
      const optional = fields.filter((field) => !required.includes(field));
      if (optional.length) throw new Error(`OpenAI answer fields can't be optional: ${optional.join(", ")}`);
    }
    // "properties" and "$defs" map names to schemas, so only their values are schemas to check.
    for (const [key, value] of Object.entries(object)) {
      if (key === "properties" || key === "$defs") Object.values(value as JsonSchema).forEach(check);
      else check(value);
    }
  };
  check(json);
  return json;
}

export interface AskOptions<T extends z.ZodType> {
  /** Names the answer format and the log line, e.g. "suggestions": letters, digits, _ or -, up to 64. */
  name: string;
  instructions: string;
  input: string;
  schema: T;
  /** Includes the model's reasoning tokens, so leave room above the answer's own size. */
  maxOutputTokens: number;
}

interface OpenAIResponse {
  model: string;
  status: string;
  incomplete_details?: { reason?: string } | null;
  error?: { message?: string } | null;
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number; output_tokens_details?: { reasoning_tokens?: number } };
}

// The cause (timeout, OpenAI's error, a refusal, a malformed answer) is logged with the 502 by the error handler.
const unavailable = (cause: unknown) =>
  Object.assign(new HttpException(502, "The AI couldn't answer right now. Please try again."), { cause });

/** Calls OpenAI's Responses API once and returns the answer, checked against `schema`. */
export function createOpenAI({ apiKey, model }: { apiKey?: string; model: string }) {
  return async function askOpenAI<T extends z.ZodType>(
    options: AskOptions<T>
  ): Promise<{ answer: z.output<T>; model: string }> {
    if (!apiKey) throw new HttpException(503, "AI is not configured");
    const schema = strictJsonSchema(options.schema);
    const started = Date.now();
    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          instructions: options.instructions,
          input: options.input,
          reasoning: { effort: "low" },
          // OpenAI doesn't store the response for later retrieval.
          store: false,
          max_output_tokens: options.maxOutputTokens,
          text: {
            format: { type: "json_schema", name: options.name, schema, strict: true },
          },
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw unavailable(error);
    }

    const body = (await response.json().catch(() => null)) as OpenAIResponse | null;
    logger.info(
      {
        purpose: options.name,
        model: body?.model ?? model,
        httpStatus: response.status,
        inputTokens: body?.usage?.input_tokens,
        outputTokens: body?.usage?.output_tokens,
        reasoningTokens: body?.usage?.output_tokens_details?.reasoning_tokens,
        durationMs: Date.now() - started,
      },
      "OpenAI call"
    );
    if (!response.ok || !body) {
      throw unavailable(new Error(`OpenAI returned ${response.status}: ${body?.error?.message ?? "no details"}`));
    }
    if (body.status !== "completed") {
      const reason = body.incomplete_details?.reason ?? body.error?.message ?? "no reason";
      throw unavailable(new Error(`OpenAI answer was ${body.status} (${reason})`));
    }

    const content = body.output?.find((item) => item.type === "message")?.content ?? [];
    const refusal = content.find((part) => part.type === "refusal");
    if (refusal) throw unavailable(new Error(`OpenAI refused: ${refusal.refusal}`));
    let parsed: unknown;
    try {
      parsed = JSON.parse(content.find((part) => part.type === "output_text")?.text ?? "");
    } catch (error) {
      throw unavailable(error);
    }
    const result = options.schema.safeParse(parsed);
    if (!result.success) throw unavailable(result.error);
    return { answer: result.data, model: body.model };
  };
}

export const askOpenAI = createOpenAI({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL });
