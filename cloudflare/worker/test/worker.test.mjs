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
  const { env, calls } = makeEnv();
  const response = await worker.fetch(makeRequest("/api/chat", { method: "POST", body: validPayload }), env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.answer, "شرح تجريبي من المحاكاة.");
  const aiCall = calls.find((call) => call.model);
  assert.equal(aiCall.model, "@cf/meta/llama-3.2-3b-instruct");
  assert.match(aiCall.input.messages[0].content, /مدرس عربي/);
  assert.match(aiCall.input.messages[0].content, /لا تخمّن/);
  assert.match(aiCall.input.messages[1].content, /<study_excerpt>/);
  assert.deepEqual(calls.find((call) => call.rateLimit).rateLimit, { key: "unknown", delta: 1 });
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
