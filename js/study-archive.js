document.addEventListener("DOMContentLoaded", async () => {
  const list = document.getElementById("archive-entries");
  const searchInput = document.getElementById("archive-search");
  const count = document.getElementById("archive-count");
  const status = document.getElementById("archive-status");
  const empty = document.getElementById("archive-empty");
  const noResults = document.getElementById("archive-no-results");

  if (!list || !searchInput || !count || !status || !empty || !noResults) return;
  if (!window.RafiqDB?.getAllBooks || !window.RafiqStudyData?.getArchivedEntries
      || !window.RafiqStudyData?.archiveOrphanedEntries) {
    status.textContent = "تعذر تحميل قاعدة الكتب أو أرشيف دفتر التعلم.";
    return;
  }

  const entryTypeLabels = {
    note: "ملاحظة",
    question: "سؤال",
    idea: "فكرة",
    quote: "اقتباس",
    summary: "ملخص",
    bookmark: "علامة مرجعية"
  };
  let archivedEntries = [];

  function formatDate(value) {
    if (!value || Number.isNaN(Date.parse(value))) return "تاريخ غير متاح";
    return new Date(value).toLocaleDateString("ar", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function createEntryCard(entry) {
    const article = document.createElement("article");
    article.className = "notebook-entry-card archive-entry-card";

    const header = document.createElement("div");
    header.className = "notebook-entry-header";
    const type = document.createElement("span");
    type.className = "notebook-entry-type";
    type.textContent = entryTypeLabels[entry.type] || "إدخال";
    const date = document.createElement("span");
    date.className = "notebook-entry-date";
    date.textContent = `أُرشف في ${formatDate(entry.archivedAt)}`;
    header.append(type, date);
    article.append(header);

    const bookTitle = document.createElement("p");
    bookTitle.className = "archive-book-title";
    const archivedTitle = entry.archivedBookTitle === "كتاب محذوف سابقًا"
      ? `كتاب محذوف سابقًا (المعرّف ${entry.bookId})`
      : entry.archivedBookTitle || "كتاب محذوف";
    bookTitle.textContent = `الكتاب: ${archivedTitle}`;
    article.append(bookTitle);

    if (entry.title) {
      const title = document.createElement("h3");
      title.className = "notebook-entry-title";
      title.textContent = entry.title;
      article.append(title);
    }

    if (entry.pageNumber) {
      const page = document.createElement("p");
      page.className = "notebook-entry-page";
      page.textContent = `موضعها السابق: الصفحة ${entry.pageNumber} في الكتاب المؤرشف`;
      article.append(page);
    }

    const content = document.createElement("p");
    content.className = "notebook-entry-content";
    content.textContent = entry.content || "لا يوجد نص محفوظ لهذا الإدخال.";
    article.append(content);

    if (Array.isArray(entry.tags) && entry.tags.length) {
      const tags = document.createElement("div");
      tags.className = "notebook-entry-tags";
      for (const value of entry.tags) {
        const tag = document.createElement("span");
        tag.className = "notebook-tag";
        tag.textContent = value;
        tags.append(tag);
      }
      article.append(tags);
    }

    return article;
  }

  function renderEntries() {
    const query = searchInput.value.trim().toLocaleLowerCase("ar");
    const filtered = archivedEntries.filter(entry => {
      const searchable = [
        entry.archivedBookTitle || "",
        entry.title || "",
        entry.content || "",
        ...(Array.isArray(entry.tags) ? entry.tags : [])
      ].join(" ").toLocaleLowerCase("ar");
      return !query || searchable.includes(query);
    });

    count.textContent = String(archivedEntries.length);
    const fragment = document.createDocumentFragment();
    filtered.forEach(entry => fragment.append(createEntryCard(entry)));
    list.replaceChildren(fragment);
    empty.hidden = archivedEntries.length !== 0;
    noResults.hidden = archivedEntries.length === 0 || filtered.length !== 0;
  }

  searchInput.addEventListener("input", renderEntries);
  status.textContent = "جارٍ تحميل الأرشيف وفحص الملاحظات القديمة…";

  try {
    const books = await window.RafiqDB.getAllBooks();
    await window.RafiqStudyData.archiveOrphanedEntries(books.map(book => book.id));
    archivedEntries = await window.RafiqStudyData.getArchivedEntries();
    status.textContent = archivedEntries.length
      ? "هذه الملاحظات محفوظة محليًا في أرشيف مستقل عن مكتبتك الحالية."
      : "لا توجد ملاحظات مؤرشفة حتى الآن.";
    renderEntries();
  } catch (error) {
    console.error(error);
    status.textContent = "تعذر قراءة الأرشيف. لم تُحذف أي ملاحظة بسبب هذا الخطأ.";
  }
});
