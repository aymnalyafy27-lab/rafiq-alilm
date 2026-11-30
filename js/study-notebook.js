/* ==========================================
   RAFIQ AL-ILM
   Study Notebook
   ========================================== */

document.addEventListener("DOMContentLoaded", async function () {

    // ========================================
    // 1. ELEMENTS
    // ========================================

    const notebookBookTitle =
        document.getElementById("notebook-book-title");
   
    const notebookOpenBookButton =
    document.getElementById("notebook-open-book-button");
   
    const notebookBookMeta =
        document.getElementById("notebook-book-meta");

    const notebookError =
        document.getElementById("notebook-error");

    const entryForm =
        document.getElementById("entry-form");

    const entryType =
        document.getElementById("entry-type");

    const entryTitle =
        document.getElementById("entry-title");

    const entryPage =
        document.getElementById("entry-page");

    const entryContent =
        document.getElementById("entry-content");

    const entryTags =
        document.getElementById("entry-tags");

    const contentCounter =
        document.getElementById("content-counter");

    const entrySubmit =
        document.getElementById("entry-submit");

    const entryCancel =
        document.getElementById("entry-cancel");

    const entryCount =
        document.getElementById("entry-count");

    const noteCount =
        document.getElementById("note-count");

    const questionCount =
        document.getElementById("question-count");

    const notebookSearch =
        document.getElementById("notebook-search");

    const entryTypeFilter =
        document.getElementById("entry-type-filter");

    const notebookEntriesList =
        document.getElementById("notebook-entries-list");

    const notebookEmpty =
        document.getElementById("notebook-empty");

    const notebookNoResults =
        document.getElementById("notebook-no-results");


    // ========================================
    // 2. BASIC VALIDATION
    // ========================================

    if (!window.RafiqStudyData) {

        showError("تعذر تحميل نظام بيانات دفتر التعلم.");

        return;
    }

    if (!entryForm || !notebookEntriesList) {

        console.error(
            "Study Notebook: Required elements are missing."
        );

        return;
    }


    // ========================================
    // 3. STATE
    // ========================================

    let currentBookId = null;

    let currentBook = null;

    let allEntries = [];

    let editingEntryId = null;


    // ========================================
    // 4. ENTRY TYPES
    // ========================================

    const entryTypes = {

        note: {
            label: "ملاحظة",
            icon: "📝"
        },

        question: {
            label: "سؤال",
            icon: "❓"
        },

        idea: {
            label: "فكرة",
            icon: "💡"
        },

        quote: {
            label: "اقتباس",
            icon: "📖"
        },

        summary: {
            label: "ملخص",
            icon: "📚"
        },

        bookmark: {
            label: "علامة صفحة",
            icon: "🔖"
        }

    };


    // ========================================
    // 5. UTILITIES
    // ========================================

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    function formatDate(timestamp) {

        if (!timestamp) {
            return "غير معروف";
        }

        return new Date(timestamp).toLocaleDateString(
            "ar",
            {
                year: "numeric",
                month: "long",
                day: "numeric"
            }
        );
    }


    function showError(message) {

        if (!notebookError) return;

        notebookError.textContent = message;

        notebookError.hidden = false;
    }


    function hideError() {

        if (!notebookError) return;

        notebookError.hidden = true;

        notebookError.textContent = "";
    }


    function getEntryTypeInfo(type) {

        return entryTypes[type] || {
            label: "إدخال",
            icon: "📄"
        };
    }


    // ========================================
    // 6. OPEN EXISTING BOOK DATABASE
    // ========================================

    function openBooksDatabase() {

        return new Promise(function (resolve, reject) {

            const request = indexedDB.open(
                "RafiqAlIlmDatabase",
                1
            );

            request.onsuccess = function () {

                resolve(request.result);

            };

            request.onerror = function () {

                reject(
                    request.error ||
                    new Error("تعذر فتح قاعدة بيانات الكتب.")
                );

            };

            request.onupgradeneeded = function () {

                reject(
                    new Error(
                        "قاعدة بيانات الكتب غير جاهزة."
                    )
                );

            };

        });

    }


    // ========================================
    // 7. GET BOOK INFORMATION
    // ========================================

    async function getBookById(bookId) {

        const database = await openBooksDatabase();

        return new Promise(function (resolve, reject) {

            const transaction = database.transaction(
                "books",
                "readonly"
            );

            const store = transaction.objectStore("books");

            const request = store.get(bookId);

            request.onsuccess = function () {

                resolve(request.result || null);

            };

            request.onerror = function () {

                reject(request.error);

            };

            transaction.oncomplete = function () {

                database.close();

            };

            transaction.onerror = function () {

                database.close();

                reject(transaction.error);

            };

        });

    }


    // ========================================
    // 8. LOAD BOOK
    // ========================================

    async function loadBook() {

        const urlParams = new URLSearchParams(
            window.location.search
        );

        const rawBookId = urlParams.get("bookId");

        if (!rawBookId) {

            showError(
                "لم يتم تحديد كتاب. افتح دفتر التعلم من صفحة المكتبة."
            );

            return false;

        }

        currentBookId = Number(rawBookId);

        if (
            !Number.isInteger(currentBookId) ||
            currentBookId <= 0
        ) {

            showError(
                "رقم الكتاب غير صالح."
            );

            return false;

        }

        try {

            currentBook = await getBookById(currentBookId);

        } catch (error) {

            console.error(error);

            showError(
                "حدث خطأ أثناء تحميل معلومات الكتاب."
            );

            return false;

        }

        if (!currentBook) {

            showError(
                "لم يتم العثور على الكتاب. ربما تم حذفه من المكتبة."
            );

            return false;

        }

        notebookBookTitle.textContent =
            currentBook.name || "كتاب بدون اسم";

        notebookBookMeta.textContent =
            "دفتر التعلم الخاص بهذا الكتاب · " +
            formatDate(currentBook.addedAt);
// ========================================
// إعداد زر العودة إلى الكتاب
// ========================================

if (notebookOpenBookButton) {

    const requestedPage = Number(
        urlParams.get("page")
    );

    const pageNumber =
        Number.isInteger(requestedPage) &&
        requestedPage > 0
            ? requestedPage
            : 1;

    const readerURL = new URL(
        "pdf-reader.html",
        window.location.href
    );

    readerURL.searchParams.set(
        "bookId",
        String(currentBookId)
    );

    readerURL.searchParams.set(
        "page",
        String(pageNumber)
    );

    notebookOpenBookButton.href =
        readerURL.href;

    notebookOpenBookButton.hidden = false;

}
        document.title =
            "دفتر تعلم: " +
            (currentBook.name || "كتاب") +
            " | رفيق العلم";

        return true;

    }


    // ========================================
    // 9. LOAD ENTRIES
    // ========================================

    async function loadEntries() {

        try {

            allEntries =
                await window.RafiqStudyData.getEntriesByBook(
                    currentBookId
                );

            renderEntries();

            updateStatistics();

        } catch (error) {

            console.error(error);

            showError(
                "تعذر تحميل إدخالات دفتر التعلم."
            );

        }

    }


    // ========================================
    // 10. UPDATE STATISTICS
    // ========================================

    function updateStatistics() {

        const total = allEntries.length;

        const notes = allEntries.filter(function (entry) {

            return entry.type === "note";

        }).length;

        const questions = allEntries.filter(function (entry) {

            return entry.type === "question";

        }).length;

        if (entryCount) {
            entryCount.textContent = total;
        }

        if (noteCount) {
            noteCount.textContent = notes;
        }

        if (questionCount) {
            questionCount.textContent = questions;
        }

    }


    // ========================================
    // 11. CREATE ENTRY CARD
    // ========================================

function createEntryCard(entry) {

    const typeInfo =
        getEntryTypeInfo(entry.type);

    const pageLabel =
        entry.pageNumber
            ? "الصفحة " + entry.pageNumber
            : "";

    // تجهيز رابط العودة إلى موضع الملاحظة في الكتاب
    const pageLink = entry.pageNumber
        ? `
            <a
                class="notebook-open-page-button"
                href="pdf-reader.html?bookId=${encodeURIComponent(currentBookId)}&page=${encodeURIComponent(entry.pageNumber)}"
            >
                فتح الصفحة في الكتاب
            </a>
        `
        : "";

    const tagsHTML =
        Array.isArray(entry.tags) &&
        entry.tags.length > 0

            ? `
                <div class="notebook-entry-tags">

                    ${entry.tags.map(function (tag) {

                        return `
                            <span class="notebook-tag">
                                ${escapeHTML(tag)}
                            </span>
                        `;

                    }).join("")}

                </div>
            `

            : "";

    return `

        <article
            class="notebook-entry-card"
            data-entry-id="${entry.id}"
        >

            <div class="notebook-entry-header">

                <span class="notebook-entry-type">
                    ${typeInfo.icon}
                    ${escapeHTML(typeInfo.label)}
                </span>

                <span class="notebook-entry-date">
                    ${formatDate(entry.updatedAt)}
                </span>

            </div>

            ${
                entry.title
                    ? `
                        <h3 class="notebook-entry-title">
                            ${escapeHTML(entry.title)}
                        </h3>
                    `
                    : ""
            }

            ${
                pageLabel
                    ? `
                        <span class="notebook-entry-page">
                            📄 ${escapeHTML(pageLabel)}
                        </span>
                    `
                    : ""
            }

            <div class="notebook-entry-content">
                ${escapeHTML(entry.content)
                    .replace(/\n/g, "<br>")}
            </div>

            ${tagsHTML}

            <div class="notebook-entry-actions">

                ${pageLink}

                <button
                    type="button"
                    class="notebook-edit-button"
                    data-action="edit"
                    data-id="${entry.id}"
                >
                    تعديل
                </button>

                <button
                    type="button"
                    class="notebook-delete-button"
                    data-action="delete"
                    data-id="${entry.id}"
                >
                    حذف
                </button>

            </div>

        </article>

    `;

}


    // ========================================
    // 12. FILTER ENTRIES
    // ========================================

    function getFilteredEntries() {

        const searchText =
            (notebookSearch?.value || "")
                .trim()
                .toLowerCase();

        const selectedType =
            entryTypeFilter?.value || "all";

        return allEntries.filter(function (entry) {

            const matchesType =
                selectedType === "all" ||
                entry.type === selectedType;

            const searchableText = [

                entry.title || "",

                entry.content || "",

                ...(entry.tags || [])

            ].join(" ").toLowerCase();

            const matchesSearch =
                !searchText ||
                searchableText.includes(searchText);

            return matchesType && matchesSearch;

        });

    }


    // ========================================
    // 13. RENDER ENTRIES
    // ========================================

    function renderEntries() {

        const filteredEntries =
            getFilteredEntries();

        notebookEntriesList.innerHTML = "";

        if (notebookEmpty) {

            notebookEmpty.hidden =
                allEntries.length !== 0;

        }

        if (notebookNoResults) {

            notebookNoResults.hidden =
                !(
                    allEntries.length > 0 &&
                    filteredEntries.length === 0
                );

        }

        if (filteredEntries.length === 0) {

            return;

        }

        notebookEntriesList.innerHTML =
            filteredEntries.map(createEntryCard).join("");

    }


    // ========================================
    // 14. RESET FORM
    // ========================================

    function resetForm() {

        entryForm.reset();

        editingEntryId = null;

        if (entrySubmit) {

            entrySubmit.textContent =
                "حفظ الإدخال";

        }

        if (entryCancel) {

            entryCancel.hidden = true;

        }

        updateContentCounter();

    }


    // ========================================
    // 15. CONTENT COUNTER
    // ========================================

    function updateContentCounter() {

        if (!contentCounter || !entryContent) {
            return;
        }

        contentCounter.textContent =
            entryContent.value.length;

    }


    // ========================================
    // 16. EDIT ENTRY
    // ========================================

    async function editEntry(entryId) {

        const entry =
            allEntries.find(function (item) {

                return Number(item.id) === Number(entryId);

            });

        if (!entry) {

            showError(
                "لم يتم العثور على الإدخال."
            );

            return;

        }

        editingEntryId = entry.id;

        entryType.value = entry.type;

        entryTitle.value = entry.title || "";

        entryPage.value =
            entry.pageNumber || "";

        entryContent.value =
            entry.content || "";

        entryTags.value =
            (entry.tags || []).join(", ");

        if (entrySubmit) {

            entrySubmit.textContent =
                "حفظ التعديلات";

        }

        if (entryCancel) {

            entryCancel.hidden = false;

        }

        updateContentCounter();

        entryForm.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    }


    // ========================================
    // 17. DELETE ENTRY
    // ========================================

    async function deleteEntry(entryId) {

        const confirmed = window.confirm(
            "هل أنت متأكد من حذف هذا الإدخال؟"
        );

        if (!confirmed) {
            return;
        }

        try {

            await window.RafiqStudyData.deleteEntry(
                Number(entryId)
            );

            await loadEntries();

            hideError();

        } catch (error) {

            console.error(error);

            showError(
                "تعذر حذف الإدخال."
            );

        }

    }


    // ========================================
    // 18. FORM SUBMISSION
    // ========================================

    entryForm.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();

            hideError();

            const type =
                entryType.value;

            const title =
                entryTitle.value.trim();

            const content =
                entryContent.value.trim();

            const rawPage =
                entryPage.value.trim();

            const pageNumber =
                rawPage
                    ? Number(rawPage)
                    : null;

            const tags =
                entryTags.value
                    .split(",")
                    .map(function (tag) {

                        return tag.trim();

                    })
                    .filter(Boolean);


            // Validate content

            if (!content) {

                showError(
                    "اكتب محتوى الإدخال أولًا."
                );

                entryContent.focus();

                return;

            }


            // Validate page

            if (
                rawPage &&
                (
                    !Number.isInteger(pageNumber) ||
                    pageNumber <= 0
                )
            ) {

                showError(
                    "رقم الصفحة يجب أن يكون عددًا صحيحًا موجبًا."
                );

                entryPage.focus();

                return;

            }


            // Bookmark requires page

            if (
                type === "bookmark" &&
                !pageNumber
            ) {

                showError(
                    "علامة الصفحة تحتاج إلى تحديد رقم الصفحة."
                );

                entryPage.focus();

                return;

            }


            // Prepare data

            const entryData = {

                bookId: currentBookId,

                type: type,

                title: title,

                content: content,

                pageNumber: pageNumber,

                tags: tags

            };


            try {

                if (editingEntryId !== null) {

                    const oldEntry =
                        allEntries.find(function (entry) {

                            return Number(entry.id) ===
                                Number(editingEntryId);

                        });

                    entryData.id =
                        editingEntryId;

                    entryData.createdAt =
                        oldEntry?.createdAt;

                }

                await window.RafiqStudyData.saveEntry(
                    entryData
                );

                resetForm();

                await loadEntries();

                hideError();

            } catch (error) {

                console.error(error);

                showError(
                    "تعذر حفظ الإدخال. حاول مرة أخرى."
                );

            }

        }
    );


    // ========================================
    // 19. CANCEL EDIT
    // ========================================

    if (entryCancel) {

        entryCancel.addEventListener(
            "click",
            function () {

                resetForm();

                hideError();

            }
        );

    }


    // ========================================
    // 20. SEARCH
    // ========================================

    if (notebookSearch) {

        notebookSearch.addEventListener(
            "input",
            renderEntries
        );

    }


    // ========================================
    // 21. FILTER
    // ========================================

    if (entryTypeFilter) {

        entryTypeFilter.addEventListener(
            "change",
            renderEntries
        );

    }


    // ========================================
    // 22. CONTENT COUNTER
    // ========================================

    if (entryContent) {

        entryContent.addEventListener(
            "input",
            updateContentCounter
        );

    }


    // ========================================
    // 23. ENTRY ACTIONS
    // ========================================

    notebookEntriesList.addEventListener(
        "click",
        async function (event) {

            const button =
                event.target.closest("[data-action]");

            if (!button) {
                return;
            }

            const action =
                button.dataset.action;

            const entryId =
                Number(button.dataset.id);

            if (!entryId) {
                return;
            }

            if (action === "edit") {

                await editEntry(entryId);

            }

            if (action === "delete") {

                await deleteEntry(entryId);

            }

        }
    );


    // ========================================
    // 24. INITIALIZE
    // ========================================

    const bookLoaded =
    await loadBook();

if (!bookLoaded) {
    return;
}


// ========================================
// استقبال رقم الصفحة من قارئ PDF
// ========================================

const notebookParameters = new URLSearchParams(
    window.location.search
);

const requestedPage = Number(
    notebookParameters.get("page")
);

if (
    entryPage &&
    Number.isInteger(requestedPage) &&
    requestedPage > 0
) {

    entryPage.value = requestedPage;

}


await loadEntries();

updateContentCounter();
});
