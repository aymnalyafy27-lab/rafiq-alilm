import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.mjs";

const allowedOrigin = "https://aymnalyafy27-lab.github.io";

function makeRequest(path, { method = "GET", origin = allowedOrigin, body, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (origin) requestHeaders.set("Origin", origin);
  if (body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }
  return new Request(`https://worker.example${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
}

function makeEnv(overrides = {}) {
  const calls = [];
  const env = {
    AI: {
      async run(model, input) {
        calls.push({ model, input });
        return { response: "شرح تجريبي من المحاكاة." };
      }
    },
    AI_RATE_LIMITER: {
      async limit(parameters) {
        calls.push({ rateLimit: parameters });
        return { success: true };
      }
    },
    PAID_AI_RATE_LIMITER: {
      async limit(parameters) {
        calls.push({ paidRateLimit: parameters });
        return { success: true };
      }
    },
    ...overrides
  };
  return { env, calls };
}

const validPayload = {
  provider: "cloudflare",
  question: "اشرح الفكرة",
  bookName: "كتاب تجريبي",
  pages: "الكتاب كاملًا",
  excerpt: "نص تعليمي تجريبي للاختبار."
};

test("رفض مصدر غير مسموح قبل كشف قائمة المزودين", async () => {
  const { env } = makeEnv();
  const response = await worker.fetch(makeRequest("/api/models", { origin: "https://untrusted.example" }), env);
  assert.equal(response.status, 403);
});

test("يعيد قائمة المزودين ويختار الافتراضي المفعّل فقط", async () => {
  const { env } = makeEnv({
    DEFAULT_AI_PROVIDER: "groq",
    GROQ_API_KEY: "test-only-not-a-real-key"
  });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.defaultProvider, "groq");
  assert.equal(data.compareAvailable, true);
  assert.ok(data.providers.every((provider) => !Object.hasOwn(provider, "apiKey")));
});

test("يرفض قيمة افتراضية غير متاحة ويختار أول مزود متاح", async () => {
  const { env } = makeEnv({ DEFAULT_AI_PROVIDER: "not-configured" });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const data = await response.json();
  assert.equal(data.defaultProvider, "cloudflare");
});

test("يجيب من Workers AI عبر الحصة المحددة ويحافظ على التعليمات العربية", async () => {
  const { env, calls } = makeEnv({ AI_MAX_OUTPUT_TOKENS: "1100" });
  const response = await worker.fetch(makeRequest("/api/chat", { method: "POST", body: validPayload }), env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.answer, "شرح تجريبي من المحاكاة.");
  const aiCall = calls.find((call) => call.model);
  assert.equal(aiCall.model, "@cf/meta/llama-3.2-3b-instruct");
  assert.equal(aiCall.input.max_tokens, 1100);
  assert.match(aiCall.input.messages[0].content, /مدرس عربي/);
  assert.match(aiCall.input.messages[0].content, /لا تخمّن/);
  assert.match(aiCall.input.messages[1].content, /<study_excerpt>/);
  assert.deepEqual(calls.find((call) => call.rateLimit).rateLimit, { key: "unknown", delta: 1 });
});

test("يضبط Worker حدود أطوال الإجابات مع سقف وبدائل آمنة للإعداد غير الصالح", async () => {
  const { env } = makeEnv({
    AI_MAX_OUTPUT_TOKENS: "99999",
    AI_MAX_SYNTHESIS_TOKENS: "0"
  });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const data = await response.json();
  assert.deepEqual(data.limits, { answerTokens: 1200, synthesisTokens: 1800 });
});

test("يعيد حدود الرموز الصالحة المهيأة في Worker", async () => {
  const { env } = makeEnv({
    AI_MAX_OUTPUT_TOKENS: "1000",
    AI_MAX_SYNTHESIS_TOKENS: "2200"
  });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const data = await response.json();
  assert.deepEqual(data.limits, { answerTokens: 1000, synthesisTokens: 2200 });
});

test("يرفض طلبًا غير صالح قبل استهلاك الحصة أو استدعاء النموذج", async () => {
  const { env, calls } = makeEnv();
  const response = await worker.fetch(makeRequest("/api/chat", {
    method: "POST",
    body: { ...validPayload, provider: "unknown" }
  }), env);
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

test("يوقف الطلب إذا لم يكن محدد المعدل مهيأً", async () => {
  const { env, calls } = makeEnv({ AI_RATE_LIMITER: undefined });
  const response = await worker.fetch(makeRequest("/api/chat", { method: "POST", body: validPayload }), env);
  assert.equal(response.status, 429);
  assert.equal(calls.some((call) => call.model), false);
});

test("يعيد 413 للطلب الذي يتجاوز الحد الأقصى قبل تشغيل النموذج", async () => {
  const { env, calls } = makeEnv();
  const oversizedPayload = { ...validPayload, excerpt: "نص ".repeat(8_000) };
  const response = await worker.fetch(makeRequest("/api/chat", { method: "POST", body: oversizedPayload }), env);
  assert.equal(response.status, 413);
  assert.equal(calls.length, 0);
});

test("يرد على فحص CORS المسبق للمصدر المسموح", async () => {
  const { env } = makeEnv();
  const response = await worker.fetch(makeRequest("/api/chat", { method: "OPTIONS" }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
});


test("يعرض Gemini وClaude عند وجود الأسرار من دون كشف قيمها", async () => {
  const { env } = makeEnv({
    DEFAULT_AI_PROVIDER: "anthropic",
    ENABLE_PAID_AI_PROVIDERS: "true",
    ENABLE_GEMINI: "true",
    ENABLE_ANTHROPIC: "true",
    ENABLE_OPENAI: "true",
    ENABLE_DEEPSEEK: "true",
    GEMINI_API_KEY: "gemini-test-secret",
    ANTHROPIC_API_KEY: "anthropic-test-secret",
    OPENAI_API_KEY: "openai-test-secret",
    DEEPSEEK_API_KEY: "deepseek-test-secret"
  });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const data = await response.json();
  assert.equal(data.defaultProvider, "anthropic");
  assert.equal(data.providers.find((provider) => provider.id === "gemini").available, true);
  assert.equal(data.providers.find((provider) => provider.id === "gemini").billing, "conditional");
  assert.equal(data.providers.find((provider) => provider.id === "anthropic").available, true);
  assert.equal(data.providers.find((provider) => provider.id === "anthropic").billing, "usage");
  assert.equal(data.providers.find((provider) => provider.id === "openai").available, true);
  assert.equal(data.providers.find((provider) => provider.id === "openai").model, "gpt-6.1-terra");
  assert.equal(data.providers.find((provider) => provider.id === "openai").billing, "usage");
  assert.equal(data.providers.find((provider) => provider.id === "deepseek").available, true);
  assert.equal(data.providers.find((provider) => provider.id === "deepseek").model, "deepseek-flash");
  assert.equal(data.providers.find((provider) => provider.id === "deepseek").billing, "usage");
  assert.equal(data.paidProvidersEnabled, true);
  assert.ok(data.providers.every((provider) => !JSON.stringify(provider).includes("test-secret")));
});

test("يحترم مفاتيح تشغيل المزودين المستقلة في Worker", async () => {
  const { env } = makeEnv({
    ENABLE_CLOUDFLARE_AI: "false",
    ENABLE_GROQ: "false",
    ENABLE_PAID_AI_PROVIDERS: "true",
    ENABLE_OPENAI: "true",
    OPENAI_API_KEY: "openai-test-secret",
    DEEPSEEK_API_KEY: "deepseek-test-secret",
    OPENROUTER_API_KEY: "openrouter-test-secret"
  });
  const response = await worker.fetch(makeRequest("/api/models"), env);
  const { providers } = await response.json();
  assert.equal(providers.find((provider) => provider.id === "cloudflare").available, false);
  assert.equal(providers.find((provider) => provider.id === "groq").available, false);
  assert.equal(providers.find((provider) => provider.id === "openrouter").available, true);
  assert.equal(providers.find((provider) => provider.id === "openai").available, true);
  assert.equal(providers.find((provider) => provider.id === "deepseek").available, false);
});

test("يرفض Worker طلب Gemini إذا غابت موافقة التكلفة قبل استهلاك الحصة", async () => {
  const { env, calls } = makeEnv({ ENABLE_PAID_AI_PROVIDERS: "true", ENABLE_GEMINI: "true", GEMINI_API_KEY: "gemini-test-secret" });
  const response = await worker.fetch(makeRequest("/api/chat", {
    method: "POST",
    body: { ...validPayload, provider: "gemini" }
  }), env);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /موافقة صريحة على احتمال رسوم/);
  assert.equal(calls.some((call) => call.rateLimit || call.model), false);
});

test("يرسل Gemini عقد generateContent ومفتاحه في الترويسة فقط", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return Response.json({ candidates: [{ content: { parts: [{ text: "إجابة Gemini تجريبية." }] } }] });
  };
  try {
    const { env, calls } = makeEnv({ ENABLE_PAID_AI_PROVIDERS: "true", ENABLE_GEMINI: "true", GEMINI_API_KEY: "gemini-test-secret" });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "gemini", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.answer, "إجابة Gemini تجريبية.");
    assert.match(captured.url, /models\/gemini-3\.8-flash:generateContent$/);
    assert.equal(captured.options.headers["x-goog-api-key"], "gemini-test-secret");
    assert.equal(captured.url.includes("test-secret"), false);
    const body = JSON.parse(captured.options.body);
    assert.equal(body.generationConfig.maxOutputTokens, 900);
    assert.equal(body.contents[0].role, "user");
    assert.ok(calls.find((call) => call.rateLimit));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يرسل Anthropic Messages مع الترويسات وmax_tokens المطلوب", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return Response.json({ content: [{ type: "text", text: "إجابة Claude تجريبية." }] });
  };
  try {
    const { env } = makeEnv({ ENABLE_PAID_AI_PROVIDERS: "true", ENABLE_ANTHROPIC: "true", ANTHROPIC_API_KEY: "anthropic-test-secret" });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "anthropic", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.answer, "إجابة Claude تجريبية.");
    assert.equal(captured.url, "https://api.anthropic.com/v1/messages");
    assert.equal(captured.options.headers["x-api-key"], "anthropic-test-secret");
    assert.equal(captured.options.headers["anthropic-version"], "2023-06-01");
    const body = JSON.parse(captured.options.body);
    assert.equal(body.model, "claude-sonnet-5-5");
    assert.equal(body.max_tokens, 900);
    assert.equal(body.messages[0].role, "user");
    assert.match(body.system, /مدرس عربي/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يجمع ردود مزودين ويحسب الوزن على جميع المزودين مع طلب التجميع", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    candidates: [{ content: { parts: [{ text: "شرح Gemini يتضمن مثالًا." }] } }]
  });
  try {
    const { env, calls } = makeEnv({
      ENABLE_PAID_AI_PROVIDERS: "true",
      ENABLE_GEMINI: "true",
      GEMINI_API_KEY: "gemini-test-secret",
      AI_MAX_SYNTHESIS_TOKENS: "2200"
    });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "all", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.success, true);
    assert.ok(data.synthesis);
    assert.equal(data.responses.length, 2);
    assert.ok(data.responses.every((item) => item.ok));
    assert.deepEqual(calls.find((call) => call.rateLimit).rateLimit, { key: "unknown", delta: 3 });
    const synthesisCall = calls.filter((call) => call.model).at(-1);
    assert.equal(synthesisCall.input.max_tokens, 2200);
    assert.match(synthesisCall.input.messages[1].content, /نص الكتاب/);
    assert.match(synthesisCall.input.messages[1].content, /Gemini/);
    assert.match(synthesisCall.input.messages[1].content, /فوائدها وحدودها/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يحتفظ برد المزود الناجح ويجمعه عند فشل مزود آخر", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("provider unavailable", { status: 503 });
  try {
    const { env, calls } = makeEnv({ ENABLE_PAID_AI_PROVIDERS: "true", ENABLE_GEMINI: "true", GEMINI_API_KEY: "gemini-test-secret" });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "all", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.responses.find((item) => item.provider === "gemini").ok, false);
    assert.equal(data.responses.find((item) => item.provider === "cloudflare").ok, true);
    assert.ok(data.synthesis);
    assert.deepEqual(calls.find((call) => call.rateLimit).rateLimit, { key: "unknown", delta: 3 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يبقي المزودات المدفوعة معطلة افتراضيًا حتى لو أضيفت مفاتيحها", async () => {
  const { env, calls } = makeEnv({ OPENAI_API_KEY: "openai-test-secret" });
  const modelsResponse = await worker.fetch(makeRequest("/api/models"), env);
  const models = await modelsResponse.json();
  assert.equal(models.paidProvidersEnabled, false);
  assert.equal(models.providers.find((provider) => provider.id === "openai").available, false);
  const response = await worker.fetch(makeRequest("/api/chat", {
    method: "POST",
    body: { ...validPayload, provider: "openai", costConsent: true }
  }), env);
  assert.equal(response.status, 503);
  assert.equal(calls.length, 0);
});

test("يرفض OpenAI وDeepSeek بلا موافقة تكلفة قبل استهلاك محدد المعدل", async () => {
  for (const [provider, keyName] of [["openai", "OPENAI_API_KEY"], ["deepseek", "DEEPSEEK_API_KEY"]]) {
    const { env, calls } = makeEnv({
      ENABLE_PAID_AI_PROVIDERS: "true",
      [provider === "openai" ? "ENABLE_OPENAI" : "ENABLE_DEEPSEEK"]: "true",
      [keyName]: `${provider}-test-secret`
    });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider }
    }), env);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /موافقة صريحة على احتمال رسوم/);
    assert.equal(calls.length, 0);
  }
});

test("يوقف المزود المدفوع إذا كان محدد الاستخدام المخصص غير مهيأ", async () => {
  const { env, calls } = makeEnv({
    ENABLE_PAID_AI_PROVIDERS: "true",
    ENABLE_OPENAI: "true",
    OPENAI_API_KEY: "openai-test-secret",
    PAID_AI_RATE_LIMITER: undefined
  });
  const response = await worker.fetch(makeRequest("/api/chat", {
    method: "POST",
    body: { ...validPayload, provider: "openai", costConsent: true }
  }), env);
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /محدد معدل المزودات/);
  assert.equal(calls.some((call) => call.model), false);
  assert.equal(calls.some((call) => call.paidRateLimit), false);
});

test("يرسل OpenAI Responses API مع سقف الإخراج ومن دون تخزين الاستجابة", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return Response.json({
      output: [{ type: "message", content: [{ type: "output_text", text: "شرح OpenAI تجريبي." }] }]
    });
  };
  try {
    const { env, calls } = makeEnv({
      ENABLE_PAID_AI_PROVIDERS: "true",
      ENABLE_OPENAI: "true",
      OPENAI_MODEL: "gpt-6-luna",
      OPENAI_API_KEY: "openai-test-secret"
    });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "openai", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.answer, "شرح OpenAI تجريبي.");
    assert.equal(captured.url, "https://api.openai.com/v1/responses");
    assert.equal(captured.options.headers.Authorization, "Bearer openai-test-secret");
    const body = JSON.parse(captured.options.body);
    assert.equal(body.model, "gpt-6-luna");
    assert.equal(body.max_output_tokens, 900);
    assert.equal(body.store, false);
    assert.equal(body.reasoning.effort, "low");
    assert.match(body.input, /<study_excerpt>/);
    assert.equal(captured.options.body.includes("test-secret"), false);
    assert.deepEqual(calls.find((call) => call.paidRateLimit).paidRateLimit, { key: "unknown", delta: 1 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يرسل DeepSeek إلى واجهة متوافقة ويعطل التفكير غير المرئي لضبط التكلفة", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return Response.json({ choices: [{ message: { content: "شرح DeepSeek تجريبي." } }] });
  };
  try {
    const { env, calls } = makeEnv({
      ENABLE_PAID_AI_PROVIDERS: "true",
      ENABLE_DEEPSEEK: "true",
      DEEPSEEK_MODEL: "deepseek-v4-pro",
      DEEPSEEK_API_KEY: "deepseek-test-secret"
    });
    const response = await worker.fetch(makeRequest("/api/chat", {
      method: "POST",
      body: { ...validPayload, provider: "deepseek", costConsent: true }
    }), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.answer, "شرح DeepSeek تجريبي.");
    assert.equal(captured.url, "https://api.deepseek.com/chat/completions");
    assert.equal(captured.options.headers.Authorization, "Bearer deepseek-test-secret");
    const body = JSON.parse(captured.options.body);
    assert.equal(body.model, "deepseek-v4-pro");
    assert.equal(body.max_tokens, 900);
    assert.deepEqual(body.thinking, { type: "disabled" });
    assert.equal(body.stream, false);
    assert.deepEqual(calls.find((call) => call.paidRateLimit).paidRateLimit, { key: "unknown", delta: 1 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("يرفض الطلب المدفوع عند بلوغ محدد الاستخدام قبل استدعاء المزود", async () => {
  const { env, calls } = makeEnv({
    ENABLE_PAID_AI_PROVIDERS: "true",
    ENABLE_DEEPSEEK: "true",
    DEEPSEEK_API_KEY: "deepseek-test-secret",
    PAID_AI_RATE_LIMITER: {
      async limit(parameters) {
        calls.push({ paidRateLimit: parameters });
        return { success: false };
      }
    }
  });
  const response = await worker.fetch(makeRequest("/api/chat", {
    method: "POST",
    body: { ...validPayload, provider: "deepseek", costConsent: true }
  }), env);
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /حد الاستخدام المؤقت/);
  assert.ok(calls.some((call) => call.rateLimit));
  assert.ok(calls.some((call) => call.paidRateLimit));
  assert.equal(calls.some((call) => call.model), false);
});
