import * as pdfjsLib from "../vendor/pdfjs/build/pdf.mjs";
import { initializeStudyAI } from "./study-ai.js?v=worker-token-limits-20261210";

const $ = (id) => document.getElementById(id);
const select = $("book");
const status = $("status");
const extractButton = $("extract");
const startField = $("start").closest(".field");
const endField = $("end").closest(".field");
const MAX_AI_EXCERPT_CHARS = 12_000;
const MAX_EPUB_ENTRIES = 5_000;
const MAX_EPUB_METADATA_BYTES = 2 * 1024 * 1024;
const MAX_EPUB_CHAPTER_BYTES = 6 * 1024 * 1024;
const MAX_EPUB_TEXT_BYTES = 24 * 1024 * 1024;
const MAX_EPUB_HEADINGS = 1_000;
const EPUB_CONTAINER_NS = "urn:oasis:names:tc:opendocument:xmlns:container";
const EPUB_PACKAGE_NS = "http://www.idpf.org/2007/opf";
const EPUB_DC_NS = "http://purl.org/dc/elements/1.1/";
const EPUB_ORIGIN = "https://epub.invalid";

let selectedBook = null;
let extractedText = "";
let extractedScopeLabel = "لم يُحدد";
let extractedPageNumber = null;
let pdfDocument = null;
let docxText = "";
let selectionVersion = 0;
let excerptBlocks = [];
let excerptSearchTimer = 0;
let activeSearchMatchIndex = -1;

pdfjsLib.GlobalWorkerOptions.workerSrc = "../vendor/pdfjs/build/pdf.worker.mjs";

function say(message) { status.textContent = message; }

function renderSearchableExcerpts() {
  const query = $("excerpt-search").value.trim();
  const normalizedQuery = query.toLocaleLowerCase("ar");
  const fragment = document.createDocumentFragment();
  activeSearchMatchIndex = -1;
  let resultCount = 0;
  let matchingBlockCount = 0;

  excerptBlocks.forEach((text, blockIndex) => {
    const block = document.createElement("div");
    block.className = "page-excerpt";
    block.dataset.excerptIndex = String(blockIndex);
    if (!normalizedQuery) {
      block.textContent = text;
      fragment.append(block);
      return;
    }

    const normalizedText = text.toLocaleLowerCase("ar");
    let cursor = 0;
    let matchIndex = normalizedText.indexOf(normalizedQuery, cursor);
    let blockMatches = 0;
    while (matchIndex !== -1) {
      block.append(document.createTextNode(text.slice(cursor, matchIndex)));
      const highlight = document.createElement("mark");
      highlight.textContent = text.slice(matchIndex, matchIndex + query.length);
      highlight.dataset.searchMatch = String(resultCount + blockMatches);
      block.append(highlight);
      cursor = matchIndex + query.length;
      blockMatches += 1;
      matchIndex = normalizedText.indexOf(normalizedQuery, cursor);
    }
    if (blockMatches) {
      block.append(document.createTextNode(text.slice(cursor)));
      resultCount += blockMatches;
      matchingBlockCount += 1;
      fragment.append(block);
    }
  });

  $("excerpts").replaceChildren(fragment);
  activeSearchMatchIndex = resultCount ? 0 : -1;
  updateSearchNavigation(false);
  if (!query) {
    $("excerpt-search-status").textContent = excerptBlocks.length
      ? "اكتب كلمة أو عبارة للبحث محليًا في النص المستخرج."
      : "";
  } else if (resultCount) {
    $("excerpt-search-status").textContent = `عُثر على ${resultCount} نتيجة في ${matchingBlockCount} مقطع. النتيجة الحالية 1 من ${resultCount}.`;
  } else {
    $("excerpt-search-status").textContent = "لا توجد نتائج مطابقة في النص المستخرج.";
  }
}

function updateSearchNavigation(announcePosition = true) {
  const matches = $("excerpts").querySelectorAll("mark[data-search-match]");
  const hasMatches = matches.length > 0;
  $("search-previous").disabled = !hasMatches;
  $("search-next").disabled = !hasMatches;
  $("copy-search-results").disabled = !hasMatches;
  matches.forEach((match, index) => {
    const isCurrent = index === activeSearchMatchIndex;
    match.classList.toggle("current-search-match", isCurrent);
    if (isCurrent) match.setAttribute("aria-current", "location");
    else match.removeAttribute("aria-current");
  });
  if (announcePosition && hasMatches) {
    $("excerpt-search-status").textContent = `النتيجة الحالية ${activeSearchMatchIndex + 1} من ${matches.length}.`;
  }
}

function moveSearchMatch(direction) {
  const matches = $("excerpts").querySelectorAll("mark[data-search-match]");
  if (!matches.length) return;
  activeSearchMatchIndex = (activeSearchMatchIndex + direction + matches.length) % matches.length;
  updateSearchNavigation();
  matches[activeSearchMatchIndex].scrollIntoView({ behavior: "smooth", block: "center" });
}

$("excerpt-search").addEventListener("input", () => {
  window.clearTimeout(excerptSearchTimer);
  excerptSearchTimer = window.setTimeout(renderSearchableExcerpts, 120);
});
$("search-previous").addEventListener("click", () => moveSearchMatch(-1));
$("search-next").addEventListener("click", () => moveSearchMatch(1));
$("copy-search-results").addEventListener("click", async () => {
  const query = $("excerpt-search").value.trim();
  const matchingBlocks = [...$("excerpts").querySelectorAll(".page-excerpt")]
    .map((block) => block.textContent.trim())
    .filter(Boolean);
  if (!query || !matchingBlocks.length) return;
  const copiedText = `${$("source").textContent}\n\nنتائج البحث عن: ${query}\n\n${matchingBlocks.join("\n\n")}`;
  try {
    await navigator.clipboard.writeText(copiedText);
    $("excerpt-search-status").textContent = `تم نسخ المقاطع المطابقة إلى الحافظة. عدد المقاطع: ${matchingBlocks.length}.`;
  } catch {
    $("excerpt-search-status").textContent = "تعذر النسخ التلقائي. انسخ المقاطع الظاهرة يدويًا.";
  }
});

$("book-outline-list").addEventListener("click", async (event) => {
  const copyButton = event.target.closest("[data-outline-copy]");
  if (copyButton && $("book-outline-list").contains(copyButton)) {
    const excerptIndex = Number(copyButton.dataset.outlineCopy);
    const chapterText = excerptBlocks[excerptIndex];
    if (!Number.isSafeInteger(excerptIndex) || excerptIndex < 0 || !chapterText) return;
    try {
      await navigator.clipboard.writeText(chapterText);
      $("book-outline-status").textContent = "تم نسخ نص الفصل إلى الحافظة.";
    } catch {
      $("book-outline-status").textContent = "تعذر النسخ التلقائي. حدّد نص الفصل وانسخه يدويًا.";
    }
    return;
  }

  const targetButton = event.target.closest("[data-outline-target]");
  if (!targetButton || !$("book-outline-list").contains(targetButton)) return;
  const excerptIndex = targetButton.dataset.outlineTarget;
  $("excerpt-search").value = "";
  window.clearTimeout(excerptSearchTimer);
  renderSearchableExcerpts();
  const targetExcerpt = [...$("excerpts").querySelectorAll(".page-excerpt")]
    .find((block) => block.dataset.excerptIndex === excerptIndex);
  targetExcerpt?.scrollIntoView({ behavior: "smooth", block: "start" });
});

function getFileType(book) {
  return String(book?.fileType || "").toLowerCase();
}

function resetExtractedContent() {
  extractedText = "";
  excerptBlocks = [];
  activeSearchMatchIndex = -1;
  window.clearTimeout(excerptSearchTimer);
  extractedScopeLabel = "لم يُحدد";
  extractedPageNumber = null;
  $("excerpt-search").value = "";
  $("excerpt-search-status").textContent = "";
  $("excerpts").replaceChildren();
  $("book-outline-list").replaceChildren();
  $("book-outline-status").textContent = "";
  $("book-outline").hidden = true;
  $("source").textContent = "";
  $("lesson").hidden = true;
}

function showLesson(sourceNote, blocks, completionMessage) {
  excerptBlocks = [...blocks];
  $("excerpt-search").value = "";
  renderSearchableExcerpts();
  $("source").textContent = sourceNote;
  $("notebook").href = `study-notebook.html?bookId=${encodeURIComponent(selectedBook.id)}`;
  document.querySelectorAll(".answer").forEach((field) => { field.value = ""; });
  $("lesson").hidden = false;
  say(completionMessage);
  $("lesson").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resolveEpubPath(reference, basePath = "") {
  if (typeof reference !== "string" || !reference.trim()) {
    throw new Error("مسار أحد ملفات EPUB مفقود.");
  }
  const baseURL = new URL(basePath, `${EPUB_ORIGIN}/`);
  const resolvedURL = new URL(reference, baseURL);
  if (resolvedURL.origin !== EPUB_ORIGIN) {
    throw new Error("يتضمن EPUB مسارًا خارجيًا غير صالح.");
  }
  let path;
  try {
    path = decodeURIComponent(resolvedURL.pathname).replace(/^\/+/, "");
  } catch {
    throw new Error("يتضمن EPUB مسارًا بترميز غير صالح.");
  }
  if (!path || path.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("يتضمن EPUB مسارًا غير آمن.");
  }
  return path;
}

function parseEpubXml(source, label) {
  if (/<!DOCTYPE/i.test(source)) {
    throw new Error(`ملف ${label} يستخدم DTD غير مدعوم لأسباب أمنية.`);
  }
  const documentNode = new DOMParser().parseFromString(source, "application/xml");
  if (documentNode.getElementsByTagName("parsererror").length) {
    throw new Error(`تعذر قراءة ملف ${label}؛ بنية XML غير صالحة.`);
  }
  return documentNode;
}

async function readEpubEntryText(entry, maxEntryBytes, budget) {
  if (!Number.isSafeInteger(entry.uncompressedSize) || entry.uncompressedSize < 0 || entry.uncompressedSize > maxEntryBytes) {
    throw new Error("أحد مقاطع EPUB يتجاوز حد الحجم المسموح.");
  }

  const decoder = new TextDecoder("utf-8");
  let text = "";
  let bytesRead = 0;
  const writable = new WritableStream({
    write(chunk) {
      if (!(chunk instanceof Uint8Array)) throw new Error("أعاد ملف ZIP بيانات غير متوقعة.");
      bytesRead += chunk.byteLength;
      budget.used += chunk.byteLength;
      if (bytesRead > maxEntryBytes || budget.used > MAX_EPUB_TEXT_BYTES) {
        throw new Error("تجاوز النص المفكوك من EPUB الحد الآمن للذاكرة.");
      }
      text += decoder.decode(chunk, { stream: true });
    },
    close() {
      text += decoder.decode();
    }
  });

  await entry.getData(writable, { checkCrc32: true });
  return text;
}

function extractReadableChapter(source, index, headingLimit) {
  const inertSource = source
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "")
    .replace(/<meta\b[^>]*>/gi, "")
    .replace(/\s(?:src|srcset|imagesrcset|srcdoc|href|xlink:href|data|poster|background|action|formaction|cite|style|manifest|profile|longdesc|usemap|ping|dynsrc|lowsrc|codebase|http-equiv|content)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const chapterDocument = new DOMParser().parseFromString(inertSource, "text/html");
  chapterDocument.querySelectorAll("script, style, noscript, template, svg, iframe, object, embed, form").forEach((node) => node.remove());
  const body = chapterDocument.body;
  if (!body) return null;

  const headingNodes = body.querySelectorAll("h1, h2, h3, h4, h5, h6");
  const primaryHeading = headingNodes[0]?.textContent?.trim();
  const headings = [];
  for (const node of headingNodes) {
    if (headings.length >= headingLimit) break;
    const title = node.textContent?.trim();
    if (title) headings.push({ level: Number(node.tagName.slice(1)), title });
  }
  const heading = primaryHeading
    || chapterDocument.title?.trim()
    || `مقطع ${index + 1}`;
  body.querySelectorAll("br").forEach((node) => node.replaceWith(chapterDocument.createTextNode("\n")));
  body.querySelectorAll("p, div, section, article, h1, h2, h3, h4, h5, h6, li, blockquote, pre, tr").forEach((node) => {
    node.prepend(chapterDocument.createTextNode("\n"));
    node.append(chapterDocument.createTextNode("\n"));
  });
  const text = body.textContent
    .replace(/\u00a0/g, " ")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text ? { title: heading, text, headings } : null;
}

function formatEpubChapter(chapter) {
  return chapter.text.startsWith(chapter.title)
    ? chapter.text
    : `${chapter.title}\n${chapter.text}`;
}

function renderEpubOutline(chapters) {
  const outline = $("book-outline");
  const list = $("book-outline-list");
  let headingCount = 0;
  list.replaceChildren();

  chapters.forEach((chapter, index) => {
    const chapterItem = document.createElement("li");
    const chapterTitle = document.createElement("button");
    chapterTitle.type = "button";
    chapterTitle.className = "epub-outline-jump";
    chapterTitle.dataset.outlineTarget = String(index);
    chapterTitle.textContent = `${index + 1}. ${chapter.title}`;
    chapterItem.append(chapterTitle);
    let wordCount = 0;
    for (const match of chapter.text.matchAll(/\S+/gu)) wordCount += 1;
    const countLabel = document.createElement("span");
    countLabel.className = "epub-outline-count";
    countLabel.textContent = ` — ${wordCount.toLocaleString("ar")} كلمة تقريبًا`;
    chapterItem.append(countLabel);
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "epub-outline-copy";
    copyButton.dataset.outlineCopy = String(index);
    copyButton.textContent = "نسخ نص الفصل";
    copyButton.setAttribute("aria-label", `نسخ نص الفصل: ${chapter.title}`);
    chapterItem.append(" ", copyButton);

    const subheadings = chapter.headings.filter((heading, headingIndex) =>
      !(headingIndex === 0 && heading.title === chapter.title)
    );
    headingCount += chapter.headings.length;
    if (subheadings.length) {
      const nestedList = document.createElement("ol");
      subheadings.forEach((heading) => {
        const headingItem = document.createElement("li");
        headingItem.className = "epub-outline-heading";
        headingItem.style.paddingInlineStart = `${Math.max(0, Math.min(5, heading.level - 1)) * 12}px`;
        headingItem.textContent = heading.title;
        nestedList.append(headingItem);
      });
      chapterItem.append(nestedList);
    }
    list.append(chapterItem);
  });

  $("book-outline-summary").textContent = `بنية الكتاب — المقاطع: ${chapters.length}؛ العناوين المستخرجة: ${headingCount}`;
  outline.hidden = chapters.length === 0;
}

async function extractEpub(file) {
  if (!window.zip?.ZipReader || !window.zip?.BlobReader) {
    throw new Error("تعذر تحميل مكتبة EPUB المحلية. أعد تحميل الصفحة وتحقق من ملفات الموقع.");
  }

  const reader = new window.zip.ZipReader(new window.zip.BlobReader(file), {
    strictness: "balanced",
    checkCrc32: true
  });
  try {
    const entries = new Map();
    let entryCount = 0;
    for await (const entry of reader.getEntriesGenerator()) {
      entryCount += 1;
      if (entryCount > MAX_EPUB_ENTRIES) throw new Error("يحتوي EPUB على عدد مفرط من الملفات.");
      if (entries.has(entry.filename)) throw new Error("يحتوي EPUB على أسماء ملفات مكررة.");
      entries.set(entry.filename, entry);
    }

    const budget = { used: 0 };
    const containerEntry = entries.get("META-INF/container.xml");
    if (!containerEntry) throw new Error("لا يحتوي الملف على META-INF/container.xml؛ قد لا يكون EPUB صالحًا.");
    const containerSource = await readEpubEntryText(containerEntry, MAX_EPUB_METADATA_BYTES, budget);
    const containerDocument = parseEpubXml(containerSource, "container.xml");
    const rootfile = containerDocument.getElementsByTagNameNS(EPUB_CONTAINER_NS, "rootfile")[0];
    if (!rootfile) throw new Error("لم يُعثر على ملف تعريف الكتاب داخل EPUB.");

    const packagePath = resolveEpubPath(rootfile.getAttribute("full-path"));
    const packageEntry = entries.get(packagePath);
    if (!packageEntry) throw new Error("ملف تعريف الكتاب المشار إليه غير موجود داخل EPUB.");
    const packageSource = await readEpubEntryText(packageEntry, MAX_EPUB_METADATA_BYTES, budget);
    const packageDocument = parseEpubXml(packageSource, "ملف تعريف الكتاب");

    const manifestById = new Map();
    for (const item of packageDocument.getElementsByTagNameNS(EPUB_PACKAGE_NS, "item")) {
      const id = item.getAttribute("id");
      if (!id || manifestById.has(id)) throw new Error("يحتوي EPUB على معرّفات موارد مكررة أو مفقودة.");
      const mediaType = (item.getAttribute("media-type") || "").toLowerCase();
      const properties = (item.getAttribute("properties") || "").split(/\s+/);
      manifestById.set(id, {
        mediaType,
        isNavigation: properties.includes("nav"),
        href: item.getAttribute("href")
      });
    }

    const spine = packageDocument.getElementsByTagNameNS(EPUB_PACKAGE_NS, "spine")[0];
    if (!spine) throw new Error("ملف تعريف EPUB لا يحتوي على ترتيب قراءة spine.");
    const contentEntries = [];
    for (const itemRef of spine.getElementsByTagNameNS(EPUB_PACKAGE_NS, "itemref")) {
      const item = manifestById.get(itemRef.getAttribute("idref"));
      if (!item) throw new Error("يشير ترتيب قراءة EPUB إلى مورد غير موجود في manifest.");
      if (item.isNavigation || !["application/xhtml+xml", "text/html"].includes(item.mediaType)) continue;
      const entry = entries.get(resolveEpubPath(item.href, packagePath));
      if (!entry) throw new Error("أحد مقاطع الكتاب المشار إليها غير موجود داخل EPUB.");
      contentEntries.push(entry);
      if (contentEntries.length > MAX_EPUB_ENTRIES) throw new Error("يحتوي EPUB على عدد مفرط من المقاطع.");
    }

    const chapters = [];
    let remainingHeadings = MAX_EPUB_HEADINGS;
    for (const entry of contentEntries) {
      const source = await readEpubEntryText(entry, MAX_EPUB_CHAPTER_BYTES, budget);
      const chapter = extractReadableChapter(source, chapters.length, remainingHeadings);
      if (chapter) {
        remainingHeadings -= chapter.headings.length;
        chapters.push(chapter);
      }
    }
    if (!chapters.length) throw new Error("لم يُعثر على نص HTML أو XHTML قابل للاستخراج في ترتيب قراءة EPUB.");

    const title = packageDocument.getElementsByTagNameNS(EPUB_DC_NS, "title")[0]?.textContent?.trim() || "";
    return { title, chapters };
  } finally {
    await reader.close();
  }
}

async function loadBooks() {
  try {
    const books = await window.RafiqDB.getAllBooks();
    select.replaceChildren();
    const supportedBooks = books.filter((book) =>
      ["pdf", "docx", "epub"].includes(getFileType(book)) && book.file
    );
    if (!supportedBooks.length) {
      select.add(new Option("لا توجد كتب PDF أو DOCX أو EPUB في مكتبتك", ""));
      say("أضف ملف PDF أو DOCX أو EPUB من استوديو شرح الكتب أولًا. تبقى الكتب محفوظة في هذا المتصفح.");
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
    if (!["pdf", "docx", "epub"].includes(fileType)) {
      throw new Error("مساحة الدراسة تدعم حاليًا ملفات PDF وDOCX وEPUB فقط.");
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

    if (fileType === "epub") {
      extractButton.textContent = "استخرج نص الكتاب";
      say("كتاب EPUB جاهز. عند الضغط على زر استخراج النص سيُعالج ترتيب فصوله داخل هذا المتصفح.");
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
    const fileType = selectedBook ? getFileType(selectedBook) : "pdf";
    const label = fileType === "docx" ? "مستند DOCX" : fileType === "epub" ? "كتاب EPUB" : "ملف PDF";
    say(`تعذر فتح ${label}: ${error.message || "خطأ غير معروف"}`);
  }
});

extractButton.addEventListener("click", async () => {
  if (!selectedBook) return say("اختر ملف PDF أو DOCX أو EPUB صالحًا أولًا.");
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

  if (getFileType(selectedBook) === "epub") {
    if (!window.zip?.ZipReader) return say("تعذر تحميل مكتبة استخراج EPUB المحلية. أعد تحميل الصفحة وتحقق من ملفات الموقع.");
    extractButton.disabled = true;
    say("جارٍ استخراج مقاطع EPUB بترتيب القراءة على جهازك…");
    try {
      const storedBook = await window.RafiqDB.getBook(selectedBook.id);
      if (!storedBook?.file) throw new Error("لم نعثر على ملف EPUB في التخزين المحلي.");
      const result = await extractEpub(storedBook.file);
      if (version !== selectionVersion) return;
      const bookTitle = result.title ? ` — ${result.title}` : "";
      extractedText = result.chapters.map(formatEpubChapter).join("\n\n");
      extractedScopeLabel = "الكتاب كاملًا";
      extractedPageNumber = null;
      showLesson(
        `المصدر: ${selectedBook.name}${bookTitle} — مقاطع النص مستخرجة بترتيب القراءة في EPUB.`,
        result.chapters.map(formatEpubChapter),
        `اكتمل استخراج ${result.chapters.length} مقطعًا نصيًا محليًا. لا تُستخرج الصور أو الوسائط أو الصفحات المشفرة.`
      );
      renderEpubOutline(result.chapters);
    } catch (error) {
      if (version === selectionVersion) say(`تعذر استخراج نص EPUB: ${error.message || "ملف غير صالح أو تالف."}`);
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
    const pagesWithoutText = fragments.filter((part) => !part.text).map((part) => part.pageNo);
    const noTextNotice = pagesWithoutText.length
      ? ` لم يظهر نص قابل للاستخراج في ${pagesWithoutText.length} صفحة (${pagesWithoutText.join("، ")})؛ قد تكون ممسوحة ضوئيًا أو فارغة. لا يتوفر OCR في هذه المرحلة.`
      : "";
    const pageText = (part) => `صفحة ${part.pageNo}\n${part.text || "لم يُستخرج نص من هذه الصفحة؛ قد تكون صورة ممسوحة أو صفحة فارغة."}`;
    extractedText = fragments.map(pageText).join("\n\n");
    extractedScopeLabel = `الصفحات ${from} إلى ${to}`;
    extractedPageNumber = from;
    showLesson(
      `المصدر: ${selectedBook.name} — الصفحات ${from} إلى ${to}. النص مستخرج من الملف المحلي.`,
      fragments.map(pageText),
      `اكتمل استخراج النص.${noTextNotice}`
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
