const byId = (id) => document.getElementById(id);

function addResultCard(container, title, content) {
  const card = document.createElement("article");
  card.className = "ai-result-card";
  const heading = document.createElement("h4");
  heading.textContent = title;
  const body = document.createElement("p");
  body.textContent = content || "لم يرسل المزود إجابة نصية.";
  card.append(heading, body);
  container.append(card);
}

function addProviderDetails(container, responses) {
  for (const item of responses || []) {
    const details = document.createElement("details");
    details.className = "ai-provider-result";
    const summary = document.createElement("summary");
    summary.textContent = item.label || item.provider || "مزود الذكاء";
    const body = document.createElement("p");
    body.textContent = item.ok ? (item.answer || "لم يصل نص إجابة.") : (item.error || "تعذر الحصول على إجابة.");
    details.append(summary, body);
    container.append(details);
  }
}

export function initializeStudyAI(getStudyContext) {
  const endpointInput = window.RAFIQ_AI_CONFIG?.apiBaseUrl?.trim() || "";
  const providerSelect = byId("ai-provider");
  const questionInput = byId("ai-question");
  const consentInput = byId("ai-consent");
  const askButton = byId("ai-ask");
  const status = byId("ai-status");
  const results = byId("ai-results");

  if (!providerSelect || !questionInput || !consentInput || !askButton || !status || !results) return;

  let connected = false;
  const setButtonState = () => {
    askButton.disabled = !connected || !consentInput.checked || !questionInput.value.trim();
  };

  if (!endpointInput) {
    status.textContent = "لم يُربط Worker بعد. بعد نشره، أضف رابطه في js/ai-config.js. لا تُرسل أي بيانات حاليًا.";
    setButtonState();
    return;
  }

  let baseUrl;
  try {
    baseUrl = new URL(endpointInput);
    const localHttp = baseUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(baseUrl.hostname);
    if (baseUrl.protocol !== "https:" && !localHttp) throw new Error("استخدم رابط HTTPS لخدمة الذكاء.");
    baseUrl = baseUrl.toString().replace(/\/+$/, "");
  } catch (error) {
    status.textContent = error.message || "رابط خدمة الذكاء غير صحيح.";
    setButtonState();
    return;
  }

  async function loadProviders() {
    status.textContent = "جارٍ التحقق من مزودي الذكاء المفعّلين…";
    try {
      const response = await fetch(`${baseUrl}/api/models`, { method: "GET", credentials: "omit" });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.providers)) throw new Error(data.error || "تعذر تحميل قائمة المزودين.");

      providerSelect.replaceChildren();
      for (const provider of data.providers.filter((item) => item.available)) {
        providerSelect.add(new Option(`${provider.label} — ${provider.model}`, provider.id));
      }
      if (data.defaultProvider && [...providerSelect.options].some((option) => option.value === data.defaultProvider)) {
        providerSelect.value = data.defaultProvider;
      }
      if (data.compareAvailable) {
        providerSelect.add(new Option("قارن جميع المزودين المتاحين واجمع الردود (يستهلك حصة كل مزود)", "all"));
      }
      connected = providerSelect.options.length > 0;
      providerSelect.disabled = !connected;
      status.textContent = connected
        ? "اختر مزودًا واحدًا، أو المقارنة الاختيارية. لا ترسل شيئًا قبل الموافقة أدناه."
        : "لم تُفعّل أي مزود في Worker بعد. أضف إعدادات المزود ثم أعد تحميل الصفحة.";
    } catch (error) {
      connected = false;
      providerSelect.disabled = true;
      status.textContent = `تعذر الاتصال بخدمة الذكاء: ${error.message || "تحقق من إعداد Worker والرابط."}`;
    }
    setButtonState();
  }

  consentInput.addEventListener("change", setButtonState);
  questionInput.addEventListener("input", setButtonState);
  providerSelect.addEventListener("change", () => {
    if (providerSelect.value === "all") {
      status.textContent = "سيُرسل المقتطف والسؤال لكل المزودين المفعّلين، ثم تُرسل الردود إلى مزود واحد لمحاولة تجميعها. سيُستهلك جزء من حصة كل مزود.";
    }
  });

  askButton.addEventListener("click", async () => {
    const context = getStudyContext();
    if (!context?.excerpt) {
      status.textContent = "استخرج محتوى الكتاب أولًا.";
      return;
    }
    if (!consentInput.checked) {
      status.textContent = "وافق على مشاركة المقتطف والسؤال قبل الإرسال.";
      return;
    }

    askButton.disabled = true;
    providerSelect.disabled = true;
    questionInput.disabled = true;
    consentInput.disabled = true;
    results.replaceChildren();
    status.textContent = "جارٍ إرسال الطلب إلى المزود المحدد…";

    try {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: providerSelect.value,
          question: questionInput.value.trim(),
          bookName: context.bookName,
          pages: context.pages,
          excerpt: context.excerpt
        })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "تعذر الحصول على إجابة.");

      if (data.synthesis) addResultCard(results, "الصياغة المجمّعة", data.synthesis);
      else if (data.answer) addResultCard(results, data.label || "إجابة المدرس الذكي", data.answer);
      addProviderDetails(results, data.responses);
      if (!results.childElementCount) addResultCard(results, "نتيجة الطلب", "لم تصل إجابة نصية.");
      status.textContent = data.synthesis
        ? `اكتملت المقارنة ومحاولة الجمع بواسطة ${data.synthesisProvider || "المزود المتاح"}. راجع الردود الأصلية أدناه.`
        : "اكتمل الرد. تحقّق من الشرح بالرجوع إلى نص الكتاب.";
    } catch (error) {
      status.textContent = error.message || "حدث خطأ أثناء طلب الشرح.";
    } finally {
      providerSelect.disabled = false;
      questionInput.disabled = false;
      consentInput.disabled = false;
      setButtonState();
    }
  });

  loadProviders();
  setButtonState();
}
