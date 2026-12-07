import * as pdfjsLib from "../vendor/pdfjs/build/pdf.mjs";
import { initializeStudyAI } from "./study-ai.js";

const $ = (id) => document.getElementById(id);
const select = $("book");
const status = $("status");
const extractButton = $("extract");
const startField = $("start").closest(".field");
const endField = $("end").closest(".field");
const MAX_AI_EXCERPT_CHARS = 12_000;

let selectedBook = null;
let extractedText = "";
let extractedScopeLabel = "لم يُحدد";
let extractedPageNumber = null;
let pdfDocument = null;
let docxText = "";
let selectionVersion = 0;

pdfjsLib.GlobalWorkerOptions.workerSrc = "../vendor/pdfjs/build/pdf.worker.mjs";

function say(message) { status.textContent = message; }

function getFileType(book) {
  return String(book?.fileType || "").toLowerCase();
}

function resetExtractedContent() {
  extractedText = "";
  extractedScopeLabel = "لم يُحدد";
  extractedPageNumber = null;
  $("excerpts").replaceChildren();
  $("source").textContent = "";
  $("lesson").hidden = true;
}

function showLesson(sourceNote, blocks, completionMessage) {
  $("excerpts").replaceChildren(...blocks.map((text) => {
    const block = document.createElement("div");
    block.className = "page-excerpt";
    block.textContent = text;
    return block;
  }));
  $("source").textContent = sourceNote;
  $("notebook").href = `study-notebook.html?bookId=${encodeURIComponent(selectedBook.id)}`;
  document.querySelectorAll(".answer").forEach((field) => { field.value = ""; });
  $("lesson").hidden = false;
  say(completionMessage);
  $("lesson").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function loadBooks() {
  try {
    const books = await window.RafiqDB.getAllBooks();
    select.replaceChildren();
    const supportedBooks = books.filter((book) =>
      ["pdf", "docx"].includes(getFileType(book)) && book.file
    );
    if (!supportedBooks.length) {
      select.add(new Option("لا توجد كتب PDF أو DOCX في مكتبتك", ""));
      say("أضف ملف PDF أو DOCX من استوديو شرح الكتب أولًا. تبقى الكتب محفوظة في هذا المتصفح.");
      return;
    }
    select.add(new Option("اختر كتابًا…", ""));
    supportedBooks.forEach((book) => select.add(new Option(book.name || "كتاب بلا اسم", String(book.id))));
    const requestedBook = new URLSearchParams(location.search).get("bookId");
    if (requestedBook && supportedBooks.some((book) => String(book.id) === requestedBook)) {
      select.value = requestedBook;
      select.dispatchEvent(new Event("change"));
    }
  } catch (error) {
    select.replaceChildren(new Option("تعذر تحميل المكتبة", ""));
    say(error.message || "تعذر الوصول إلى الكتب المحلية.");
  }
}

select.addEventListener("change", async () => {
  const version = ++selectionVersion;
  selectedBook = null;
  pdfDocument = null;
  docxText = "";
  resetExtractedContent();
  extractButton.disabled = false;
  startField.hidden = true;
  endField.hidden = true;
  extractButton.textContent = "استخرج المحتوى";
  if (!select.value) return;

  say("جارٍ فتح الملف محليًا…");
  try {
    const book = await window.RafiqDB.getBook(Number(select.value));
    if (version !== selectionVersion) return;
    if (!book || !book.file) throw new Error("لم نعثر على الملف في التخزين المحلي.");

    const fileType = getFileType(book);
    if (!["pdf", "docx"].includes(fileType)) {
      throw new Error("مساحة الدراسة تدعم حاليًا ملفات PDF وDOCX فقط.");
    }
    selectedBook = book;
    if (!["active", "completed"].includes(book.status)) {
      const previousStatus = book.status;
      book.status = "active";
      try {
        await window.RafiqDB.updateBook(book);
      } catch (statusError) {
        book.status = previousStatus;
        console.warn("تعذر تحديث حالة الكتاب عند بدء الدراسة:", statusError);
      }
      if (version !== selectionVersion) return;
    }

    if (fileType === "docx") {
      extractButton.textContent = "استخرج نص المستند";
      say("مستند Word جاهز. عند الضغط على زر استخراج النص سيُعالج المستند داخل هذا المتصفح.");
      return;
    }

    startField.hidden = false;
    endField.hidden = false;
    extractButton.textContent = "استخرج الصفحات";
    const storedBook = await window.RafiqDB.getBook(book.id);
    if (version !== selectionVersion) return;
    if (!storedBook?.file) throw new Error("لم نعثر على ملف PDF في التخزين المحلي.");
    pdfDocument = await pdfjsLib.getDocument({ data: await storedBook.file.arrayBuffer() }).promise;
    if (version !== selectionVersion) return;
    $("start").max = String(pdfDocument.numPages);
    $("end").max = String(pdfDocument.numPages);
    $("start").value = "1";
    $("end").value = String(Math.min(3, pdfDocument.numPages));
    say(`تم فتح الكتاب محليًا. عدد صفحاته ${pdfDocument.numPages}.`);
  } catch (error) {
    if (version !== selectionVersion) return;
    pdfDocument = null;
    docxText = "";
    const label = selectedBook && getFileType(selectedBook) === "docx" ? "مستند DOCX" : "ملف PDF";
    say(`تعذر فتح ${label}: ${error.message || "خطأ غير معروف"}`);
  }
});

extractButton.addEventListener("click", async () => {
  if (!selectedBook) return say("اختر ملف PDF أو DOCX صالحًا أولًا.");
  const version = selectionVersion;

  if (getFileType(selectedBook) === "docx") {
    if (!window.mammoth || typeof window.mammoth.extractRawText !== "function") {
      return say("تعذر تحميل مكتبة استخراج DOCX المحلية. أعد تحميل الصفحة وتحقق من ملفات الموقع.");
    }
    extractButton.disabled = true;
    say("جارٍ استخراج النص الخام من مستند Word على جهازك…");
    try {
      if (!docxText) {
        const storedBook = await window.RafiqDB.getBook(selectedBook.id);
        if (!storedBook?.file) throw new Error("لم نعثر على ملف DOCX في التخزين المحلي.");
        const result = await window.mammoth.extractRawText({ arrayBuffer: await storedBook.file.arrayBuffer() });
        if (version !== selectionVersion) return;
        docxText = typeof result?.value === "string" ? result.value.trim() : "";
      }
      if (!docxText) throw new Error("لم يُعثر على نص قابل للاستخراج في هذا المستند.");
      extractedText = docxText;
      extractedScopeLabel = "المستند كاملًا";
      extractedPageNumber = null;
      showLesson(
        `المصدر: ${selectedBook.name} — المستند كاملًا. استُخرج النص محليًا دون تنسيق الصفحات.`,
        [docxText],
        "اكتمل استخراج نص المستند. التنسيق والصور المضمنة لا تُستخرج في هذه المرحلة."
      );
    } catch (error) {
      if (version === selectionVersion) say(`تعذر استخراج نص DOCX: ${error.message || "ملف غير صالح أو تالف."}`);
    } finally {
      extractButton.disabled = false;
    }
    return;
  }

  if (!pdfDocument) return say("اختر ملف PDF صالحًا أولًا.");
  const from = Number($("start").value);
  const to = Number($("end").value);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > pdfDocument.numPages) return say("تحقق من أرقام الصفحات؛ يجب أن تكون ضمن صفحات الكتاب.");
  if (to - from + 1 > 8) return say("اختر ٨ صفحات أو أقل في كل مرة لتناسب أداء الهاتف.");

  extractButton.disabled = true;
  say("جارٍ استخراج النص داخل جهازك…");
  try {
    const fragments = [];
    for (let pageNo = from; pageNo <= to; pageNo++) {
      const page = await pdfDocument.getPage(pageNo);
      const content = await page.getTextContent();
      const text = content.items.map((item) => item.str || "").join(" ").replace(/[ \t]+/g, " ").trim();
      fragments.push({ pageNo, text });
    }
    if (version !== selectionVersion) return;
    extractedText = fragments.map((part) => `صفحة ${part.pageNo}\n${part.text || "لم يُستخرج نص من هذه الصفحة؛ قد تكون الصفحة صورة ممسوحة."}`).join("\n\n");
    extractedScopeLabel = `الصفحات ${from} إلى ${to}`;
    extractedPageNumber = from;
    showLesson(
      `المصدر: ${selectedBook.name} — الصفحات ${from} إلى ${to}. النص مستخرج من الملف المحلي.`,
      fragments.map((part) => `صفحة ${part.pageNo}\n${part.text || "لم يُستخرج نص من هذه الصفحة؛ قد تكون الصفحة صورة ممسوحة."}`),
      "اكتمل استخراج النص. إذا كانت صفحات الكتاب صورًا، قد لا يظهر نص."
    );
  } catch (error) {
    if (version === selectionVersion) say(`تعذر استخراج النص: ${error.message || "خطأ غير معروف"}`);
  } finally {
    extractButton.disabled = false;
  }
});

$("save").addEventListener("click", async () => {
  if (!selectedBook || !extractedText) return say("استخرج محتوى الكتاب أولًا.");
  try {
    const answers = [...document.querySelectorAll(".answer")].map((field) => `${field.dataset.prompt}:\n${field.value.trim() || "(لم تتم الإجابة بعد)"}`).join("\n\n");
    await window.RafiqStudyData.saveEntry({
      bookId: selectedBook.id,
      type: "summary",
      title: `درس ذاتي — ${extractedScopeLabel}`,
      content: `${$("source").textContent}\n\nالنص المستخرج:\n${extractedText}\n\nإجاباتي وأسئلتي:\n${answers}`,
      pageNumber: extractedPageNumber,
      tags: ["درس ذاتي", "مساحة الدراسة"]
    });
    say("حُفظ الدرس في دفتر هذا الكتاب على جهازك.");
  } catch (error) {
    say(error.message || "تعذر حفظ الدرس في دفتر التعلم.");
  }
});

$("copy").addEventListener("click", async () => {
  if (!extractedText) return say("استخرج محتوى الكتاب أولًا.");
  try {
    await navigator.clipboard.writeText(extractedText);
    say("نُسخ النص المستخرج إلى الحافظة.");
  } catch {
    say("لم يسمح المتصفح بالنسخ التلقائي. حدّد النص وانسخه يدويًا.");
  }
});

initializeStudyAI(() => ({
  bookName: selectedBook?.name || "كتاب",
  pages: extractedScopeLabel,
  excerpt: extractedText.slice(0, MAX_AI_EXCERPT_CHARS)
}));

loadBooks();
