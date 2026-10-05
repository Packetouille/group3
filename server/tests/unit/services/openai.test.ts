import { z } from "zod";
import { createOpenAI, strictJsonSchema } from "../../../src/services/ai/openai";

const schema = z.strictObject({
  greeting: z.string(),
  details: z.strictObject({ mood: z.enum(["happy", "calm"]), note: z.string().nullable() }),
});

describe("strictJsonSchema", () => {
  it("returns OpenAI's strict JSON schema, with nullable fields still required", () => {
    const json = strictJsonSchema(schema);
    expect(json).not.toHaveProperty("$schema");
    expect(json).toMatchObject({ type: "object", required: ["greeting", "details"], additionalProperties: false });
    expect((json.properties as Record<string, unknown>).details).toMatchObject({
      required: ["mood", "note"],
      additionalProperties: false,
    });
  });

  it("rejects optional fields and objects that allow extra fields, at any depth", () => {
    expect(() => strictJsonSchema(z.strictObject({ a: z.string().optional() }))).toThrow(/every field required/);
    expect(() => strictJsonSchema(z.looseObject({ a: z.string() }))).toThrow(/strict objects/);
    const nested = z.strictObject({ items: z.array(z.strictObject({ b: z.number().optional() })) });
    expect(() => strictJsonSchema(nested)).toThrow(/strict objects/);
  });
});

describe("askOpenAI", () => {
  const ask = createOpenAI({ apiKey: "sk-test", model: "gpt-test" });
  const call = () =>
    ask({ name: "greeting", instructions: "Greet the user.", input: "Hi", schema, maxOutputTokens: 100 });
  const answer = { greeting: "Hello", details: { mood: "calm", note: null } };

  const completed = (text: string) => ({
    model: "gpt-test-2026",
    status: "completed",
    output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text }] }],
    usage: { input_tokens: 12, output_tokens: 8 },
  });
  const reply = (body: unknown, status = 200) =>
    jest.spyOn(global, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));
  const failure = () =>
    call().then(
      () => ({ statusCode: 200, cause: undefined }),
      (error: { statusCode: number; cause?: unknown }) => ({ statusCode: error.statusCode, cause: error.cause })
    );

  afterEach(() => jest.restoreAllMocks());

  it("sends the strict settings and returns the checked answer", async () => {
    const fetchMock = reply(completed(JSON.stringify(answer)));
    await expect(call()).resolves.toEqual({ answer, model: "gpt-test-2026" });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer sk-test");
    expect(init!.signal).toBeInstanceOf(AbortSignal);
    const sent = JSON.parse(init!.body as string);
    expect(sent).toMatchObject({
      model: "gpt-test",
      instructions: "Greet the user.",
      input: "Hi",
      reasoning: { effort: "low" },
      store: false,
      max_output_tokens: 100,
      text: { format: { type: "json_schema", name: "greeting", strict: true } },
    });
    expect(sent.text.format.schema).toEqual(strictJsonSchema(schema));
  });

  it("returns 502 with the cause for an OpenAI error, refusal, incomplete answer, or malformed answer", async () => {
    const replies = [
      () => reply({ error: { message: "Incorrect API key provided" } }, 401),
      () => {
        const refusal = { type: "refusal", refusal: "I can't help with that." };
        return reply({ ...completed(""), output: [{ type: "message", content: [refusal] }] });
      },
      () => {
        const incomplete = { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } };
        return reply({ ...completed('{"greeting":'), ...incomplete });
      },
      () => reply(completed("not json")),
      () => reply(completed(JSON.stringify({ greeting: "Hello" }))),
    ];
    for (const send of replies) {
      send();
      const { statusCode, cause } = await failure();
      expect(statusCode).toBe(502);
      expect(cause).toBeDefined();
    }
  });

  it("returns 502 when OpenAI doesn't answer in time", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
    expect(await failure()).toMatchObject({
      statusCode: 502,
      cause: expect.objectContaining({ name: "TimeoutError" }),
    });
  });

  it("returns 503 without a key, and never calls OpenAI", async () => {
    const fetchMock = jest.spyOn(global, "fetch");
    const noKey = createOpenAI({ apiKey: "", model: "gpt-test" });
    const call = noKey({ name: "greeting", instructions: "", input: "", schema, maxOutputTokens: 10 });
    await expect(call).rejects.toMatchObject({ statusCode: 503, message: "AI is not configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
