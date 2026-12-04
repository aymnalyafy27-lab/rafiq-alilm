import * as pdfjsLib from "../vendor/pdfjs/build/pdf.mjs";
import { initializeStudyAI } from "./study-ai.js";

const $ = (id) => document.getElementById(id);
const select = $("book");
const status = $("status");
const extractButton = $("extract");
let selectedBook = null;
let extractedText = "";
let extractedStart = 1;
let extractedEnd = 1;
let pdfDocument = null;

pdfjsLib.GlobalWorkerOptions.workerSrc = "../vendor/pdfjs/build/pdf.worker.mjs";

function say(message) { status.textContent = message; }

async function loadBooks() {
  try {
    const db = await window.RafiqDB.open();
    const books = await new Promise((resolve, reject) => {
      const request = db.transaction("books", "readonly").objectStore("books").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    select.replaceChildren();
    const pdfs = books.filter((book) => book.fileType === "pdf" && book.file);
    if (!pdfs.length) {
      select.add(new Option("لا توجد كتب PDF في مكتبتك", ""));
      say("أضف ملف PDF من استوديو شرح الكتب أولًا. تبقى الكتب محفوظة في هذا المتصفح.");
      return;
    }
    select.add(new Option("اختر كتابًا…", ""));
    pdfs.forEach((book) => select.add(new Option(book.name || "كتاب بلا اسم", String(book.id))));
    const requestedBook = new URLSearchParams(location.search).get("bookId");
    if (requestedBook && pdfs.some((book) => String(book.id) === requestedBook)) {
      select.value = requestedBook;
      select.dispatchEvent(new Event("change"));
    }
  } catch (error) {
    select.replaceChildren(new Option("تعذر تحميل المكتبة", ""));
    say(error.message || "تعذر الوصول إلى الكتب المحلية.");
  }
}

select.addEventListener("change", async () => {
  selectedBook = null;
  pdfDocument = null;
  $("lesson").hidden = true;
  if (!select.value) return;
  say("جارٍ فتح الملف محليًا…");
  try {
    const db = await window.RafiqDB.open();
    selectedBook = await new Promise((resolve, reject) => {
      const request = db.transaction("books", "readonly").objectStore("books").get(Number(select.value));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (!selectedBook || !selectedBook.file) throw new Error("لم نعثر على الملف في التخزين المحلي.");
    pdfDocument = await pdfjsLib.getDocument({ data: await selectedBook.file.arrayBuffer() }).promise;
    $("start").max = String(pdfDocument.numPages);
    $("end").max = String(pdfDocument.numPages);
    $("end").value = String(Math.min(3, pdfDocument.numPages));
    say(`تم فتح الكتاب محليًا. عدد صفحاته ${pdfDocument.numPages}.`);
  } catch (error) {
    pdfDocument = null;
    say(`تعذر قراءة هذا الملف كـ PDF نصي: ${error.message || "خطأ غير معروف"}`);
  }
});

extractButton.addEventListener("click", async () => {
  if (!pdfDocument || !selectedBook) return say("اختر ملف PDF صالحًا أولًا.");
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
    extractedText = fragments.map((part) => `صفحة ${part.pageNo}\n${part.text || "لم يُستخرج نص من هذه الصفحة؛ قد تكون الصفحة صورة ممسوحة."}`).join("\n\n");
    extractedStart = from;
    extractedEnd = to;
    $("excerpts").replaceChildren(...fragments.map((part) => {
      const block = document.createElement("div");
      block.className = "page-excerpt";
      block.textContent = `صفحة ${part.pageNo}\n${part.text || "لم يُستخرج نص من هذه الصفحة؛ قد تكون الصفحة صورة ممسوحة."}`;
      return block;
    }));
    $("source").textContent = `المصدر: ${selectedBook.name} — الصفحات ${from} إلى ${to}. النص مستخرج من الملف المحلي.`;
    $("notebook").href = `study-notebook.html?bookId=${encodeURIComponent(selectedBook.id)}`;
    document.querySelectorAll(".answer").forEach((field) => { field.value = ""; });
    $("lesson").hidden = false;
    say("اكتمل استخراج النص. إذا كانت صفحات الكتاب صورًا، قد لا يظهر نص.");
    $("lesson").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    say(`تعذر استخراج النص: ${error.message || "خطأ غير معروف"}`);
  } finally {
    extractButton.disabled = false;
  }
});

$("save").addEventListener("click", async () => {
  if (!selectedBook || !extractedText) return say("استخرج صفحات الكتاب أولًا.");
  try {
    const answers = [...document.querySelectorAll(".answer")].map((field) => `${field.dataset.prompt}:\n${field.value.trim() || "(لم تتم الإجابة بعد)"}`).join("\n\n");
    await window.RafiqStudyData.saveEntry({
      bookId: selectedBook.id,
      type: "summary",
      title: `درس ذاتي — الصفحات ${extractedStart} إلى ${extractedEnd}`,
      content: `${$("source").textContent}\n\nالنص المستخرج:\n${extractedText}\n\nإجاباتي وأسئلتي:\n${answers}`,
      pageNumber: extractedStart,
      tags: ["درس ذاتي", "مساحة الدراسة"]
    });
    say("حُفظ الدرس في دفتر هذا الكتاب على جهازك.");
  } catch (error) {
    say(error.message || "تعذر حفظ الدرس في دفتر التعلم.");
  }
});

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(extractedText);
    say("نُسخ النص المستخرج إلى الحافظة.");
  } catch {
    say("لم يسمح المتصفح بالنسخ التلقائي. حدّد النص وانسخه يدويًا.");
  }
});

initializeStudyAI(() => ({
  bookName: selectedBook?.name || "كتاب",
  pages: `${extractedStart} إلى ${extractedEnd}`,
  excerpt: extractedText
}));

loadBooks();
