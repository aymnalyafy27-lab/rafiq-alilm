document.addEventListener("DOMContentLoaded", async () => {
  const list = document.getElementById("archive-entries");
  const searchInput = document.getElementById("archive-search");
  const count = document.getElementById("archive-count");
  const status = document.getElementById("archive-status");
  const empty = document.getElementById("archive-empty");
  const noResults = document.getElementById("archive-no-results");
  const exportButton = document.getElementById("archive-export");
  const importButton = document.getElementById("archive-import-button");
  const importFile = document.getElementById("archive-import-file");

  if (!list || !searchInput || !count || !status || !empty || !noResults
      || !exportButton || !importButton || !importFile) return;
  if (!window.RafiqDB?.getAllBooks || !window.RafiqStudyData?.getArchivedEntries
      || !window.RafiqStudyData?.archiveOrphanedEntries
      || !window.RafiqStudyData?.createArchiveBackup
      || !window.RafiqStudyData?.importArchiveBackup) {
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

  async function loadArchive() {
    status.textContent = "جارٍ تحميل الأرشيف وفحص الملاحظات القديمة…";
    try {
      const books = await window.RafiqDB.getAllBooks();
      await window.RafiqStudyData.archiveOrphanedEntries(books.map(book => book.id));
      archivedEntries = await window.RafiqStudyData.getArchivedEntries();
      status.textContent = archivedEntries.length
        ? "هذه الملاحظات محفوظة محليًا في أرشيف مستقل عن مكتبتك الحالية."
        : "لا توجد ملاحظات مؤرشفة حتى الآن.";
      renderEntries();
      return true;
    } catch (error) {
      console.error(error);
      status.textContent = "تعذر قراءة الأرشيف. لم تُحذف أي ملاحظة بسبب هذا الخطأ.";
      return false;
    }
  }

  searchInput.addEventListener("input", renderEntries);
  exportButton.addEventListener("click", async () => {
    try {
      const backup = await window.RafiqStudyData.createArchiveBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json;charset=utf-8"
      });
      const objectUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = objectUrl;
      downloadLink.download = `rafiq-alilm-archive-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      status.textContent = `تم تنزيل نسخة الأرشيف. عدد العناصر: ${backup.entries.length}.`;
    } catch (error) {
      console.error(error);
      status.textContent = "تعذر إنشاء نسخة الأرشيف.";
    }
  });

  importButton.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files && importFile.files[0];
    if (!file) return;

    try {
      const backup = JSON.parse(await file.text());
      if (!window.confirm("ستُضاف ملاحظات النسخة إلى الأرشيف الحالي. لن تُحذف العناصر الموجودة، ويُتخطى تكرار استيراد الملف نفسه. هل تريد المتابعة؟")) {
        return;
      }

      const result = await window.RafiqStudyData.importArchiveBackup(backup);
      const loaded = await loadArchive();
      if (loaded) {
        status.textContent = `تم الاستيراد. العناصر المضافة: ${result.imported}. العناصر الموجودة التي تم تجاوزها: ${result.skipped}.`;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError) && error.name !== "ArchiveBackupError") {
        console.error(error);
      }
      status.textContent = error instanceof SyntaxError
        ? "تعذر قراءة الملف. اختر نسخة JSON صادرة من أرشيف رفيق العلم."
        : error.message || "تعذر استيراد النسخة.";
    } finally {
      importFile.value = "";
    }
  });

  await loadArchive();
});
