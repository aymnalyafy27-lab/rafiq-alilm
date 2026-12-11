/* ==========================================
   RAFIQ AL-ILM
   Main JavaScript
   ========================================== */

document.addEventListener("DOMContentLoaded", function () {

    const BOOK_STATUS_LABELS = Object.freeze({
        new: "جديد",
        active: "قيد الدراسة",
        paused: "متوقف مؤقتًا",
        completed: "مكتمل"
    });

    function getBookStatus(book) {
        const status = book && book.status;
        return Object.prototype.hasOwnProperty.call(BOOK_STATUS_LABELS, status)
            ? status
            : "new";
    }

    // ========================================
    // 1. واجهة قاعدة الكتب المشتركة
    // تبقى قاعدة RafiqAlIlmDatabase ومخزن books كما هما؛ db.js يملك عمليات التخزين.
    function saveBook(book) {
        return window.RafiqDB.addBook(book);
    }

    function getAllBooks() {
        return window.RafiqDB.getAllBooks();
    }

    function deleteBook(bookId) {
        return window.RafiqDB.deleteBook(bookId);
    }

    function updateBook(book) {
        return window.RafiqDB.updateBook(book);
    }


    // 6. أدوات مساعدة
    // ========================================

    function formatFileSize(bytes) {

        if (bytes < 1024) {
            return bytes + " بايت";
        }

        if (bytes < 1024 * 1024) {

            return (
                (bytes / 1024).toFixed(1) +
                " كيلوبايت"
            );

        }

        return (
            (bytes / (1024 * 1024)).toFixed(2) +
            " ميجابايت"
        );

    }


    function formatDate(dateString) {

        const date = new Date(dateString);

        return date.toLocaleDateString("ar", {
            year: "numeric",
            month: "long",
            day: "numeric"
        });

    }


    function escapeHTML(text) {

        const div = document.createElement("div");

        div.textContent = text;

        return div.innerHTML;

    }


    function validateBookFile(file) {

        if (!file) {
            return "لم يتم اختيار ملف.";
        }

        const allowedExtensions = [
            ".pdf",
            ".docx",
            ".epub"
        ];

        const fileName = file.name.toLowerCase();

        const isAllowed = allowedExtensions.some(
            function (extension) {

                return fileName.endsWith(extension);

            }
        );

        if (!isAllowed) {

            return "نوع الملف غير مدعوم. اختر PDF أو DOCX أو EPUB.";

        }

        const maximumSize = 20 * 1024 * 1024;

        if (file.size > maximumSize) {

            return "حجم الكتاب أكبر من 20 ميجابايت.";

        }

        return null;

    }


    // ========================================
    // 7. صفحة إنشاء جلسة تعلم
    // ========================================

    const studioFileInput = document.getElementById(
        "studio-book-file"
    );

    const studioFileInformation = document.getElementById(
        "studio-file-information"
    );

    const startLearningButton = document.getElementById(
        "start-learning"
    );


    if (studioFileInput) {

        studioFileInput.addEventListener(
            "change",
            function () {

                const file = this.files[0];

                if (!file) {
                    return;
                }

                const error = validateBookFile(file);

                if (error) {

                    alert(error);

                    this.value = "";

                    if (studioFileInformation) {
                        studioFileInformation.textContent = "";
                    }

                    return;

                }

                if (studioFileInformation) {

                    studioFileInformation.textContent =
                        "اسم الملف: " +
                        file.name +
                        " | الحجم: " +
                        formatFileSize(file.size);

                }

            }
        );

    }


    if (startLearningButton) {

        startLearningButton.addEventListener(
            "click",
            async function () {

                const file = studioFileInput
                    ? studioFileInput.files[0]
                    : null;

                const error = validateBookFile(file);

                if (error) {

                    alert(error);

                    return;

                }

                const originalText =
                    startLearningButton.textContent;

                startLearningButton.disabled = true;

                startLearningButton.textContent =
                    "جارٍ حفظ الكتاب...";

                try {

                    const levelInput = document.getElementById(
                        "student-level"
                    );

                    const purposeInput = document.getElementById(
                        "learning-purpose"
                    );

                    const instructionsInput = document.getElementById(
                        "learning-instructions"
                    );

                    const depthInput = document.querySelector(
                        'input[name="studio-depth"]:checked'
                    );

                    const methodsInputs = document.querySelectorAll(
                        'input[name="learning-method"]:checked'
                    );

                    const selectedMethods = [];

                    methodsInputs.forEach(function (input) {

                        selectedMethods.push(input.value);

                    });

                    const book = {

                        name: file.name,

                        fileName: file.name,

                        fileType: file.name
                            .split(".")
                            .pop()
                            .toLowerCase(),

                        fileSize: file.size,

                        file: file,

                        addedAt: new Date().toISOString(),

                        status: "new",

                        progress: 0,

                        studentLevel: levelInput
                            ? levelInput.value
                            : "",

                        learningPurpose: purposeInput
                            ? purposeInput.value
                            : "",

                        explanationDepth: depthInput
                            ? depthInput.value
                            : "deep",

                        learningMethods: selectedMethods,

                        instructions: instructionsInput
                            ? instructionsInput.value.trim()
                            : ""

                    };

                    await saveBook(book);

                    alert(
                        "تم حفظ الكتاب بنجاح في مكتبتك."
                    );

                    window.location.href = "library.html";

                } catch (error) {

                    console.error(error);

                    alert(
                        "حدث خطأ أثناء حفظ الكتاب. " +
                        "قد تكون مساحة التخزين غير كافية."
                    );

                } finally {

                    startLearningButton.disabled = false;

                    startLearningButton.textContent =
                        originalText;

                }

            }
        );

    }


    // ========================================
    // 8. صفحة المكتبة
    // ========================================

    const libraryGrid = document.getElementById(
        "library-grid"
    );

    const libraryEmpty = document.getElementById(
        "library-empty"
    );

    const libraryNoResults = document.getElementById(
        "library-no-results"
    );

    const librarySearch = document.getElementById(
        "library-search"
    );

    const libraryFilter = document.getElementById(
        "library-filter"
    );

    const librarySort = document.getElementById(
        "library-sort"
    );


    // إحصائيات المكتبة

    const totalBooksElement = document.getElementById(
        "total-books"
    );

    const activeBooksElement = document.getElementById(
        "active-books"
    );

    const newBooksElement = document.getElementById(
        "new-books"
    );

    const pausedBooksElement = document.getElementById(
        "paused-books"
    );

    const completedBooksElement = document.getElementById(
        "completed-books"
    );

    const lastBookElement = document.getElementById(
        "last-book"
    );


    function updateStatistics(books) {

        const statusCounts = {
            new: 0,
            active: 0,
            paused: 0,
            completed: 0
        };

        books.forEach(function (book) {
            statusCounts[getBookStatus(book)] += 1;
        });

        if (totalBooksElement) {

            totalBooksElement.textContent =
                books.length;

        }

        if (newBooksElement) {
            newBooksElement.textContent = statusCounts.new;
        }

        if (activeBooksElement) {
            activeBooksElement.textContent = statusCounts.active;
        }

        if (pausedBooksElement) {
            pausedBooksElement.textContent = statusCounts.paused;
        }

        if (completedBooksElement) {
            completedBooksElement.textContent = statusCounts.completed;
        }

        if (lastBookElement) {

            if (books.length === 0) {

                lastBookElement.textContent = "لا يوجد";

            } else {

                const sortedBooks = [...books].sort(
                    function (a, b) {

                        return new Date(b.addedAt) -
                               new Date(a.addedAt);

                    }
                );

                lastBookElement.textContent =
                    sortedBooks[0].name;

            }

        }

    }


    // ========================================
    // 9. إنشاء بطاقة الكتاب
    // ========================================

    // ========================================
// فتح الكتاب في قارئ PDF.js
// ========================================
// ========================================
// 9. إنشاء بطاقة الكتاب
// ========================================

function createBookCard(book, latestStudyEntry) {

    const card = document.createElement("article");

    card.className = "library-book-card";

    const bookStatus = getBookStatus(book);
    const statusText = BOOK_STATUS_LABELS[bookStatus];

    const safeName = escapeHTML(book.name || "كتاب بدون اسم");
    const fileType = String(book.fileType || "").toLowerCase();
    const canStudyInRoom = ["docx", "epub"].includes(fileType);

    const safeType = escapeHTML(
        (book.fileType || "unknown").toUpperCase()
    );

    const progress = Math.min(
        100,
        Math.max(0, Number(book.progress) || 0)
    );
    const savedPage = Number(book.lastPage);
    const savedPageLabel = Number.isSafeInteger(savedPage) && savedPage > 0
        ? `<p class="library-book-date">آخر موضع قراءة: الصفحة ${savedPage}</p>`
        : "";
    const studyEntryTypeLabels = {
        note: "ملاحظة",
        question: "سؤال",
        idea: "فكرة",
        quote: "اقتباس",
        summary: "ملخص",
        bookmark: "علامة صفحة"
    };
    const activityType = latestStudyEntry
        ? studyEntryTypeLabels[latestStudyEntry.type] || "نشاط"
        : "";
    const activityTitle = latestStudyEntry
        ? String(latestStudyEntry.title || latestStudyEntry.content || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 80)
        : "";
    const activityPage = latestStudyEntry &&
        Number.isSafeInteger(Number(latestStudyEntry.pageNumber)) &&
        Number(latestStudyEntry.pageNumber) > 0
            ? Number(latestStudyEntry.pageNumber)
            : null;
    const latestStudyActivityLabel = latestStudyEntry
        ? `<p class="library-book-date">آخر نشاط دراسي: ${escapeHTML(activityType)}${activityTitle ? ` — ${escapeHTML(activityTitle)}` : ""}${activityPage ? ` · الصفحة ${activityPage}` : ""}</p>`
        : "";

    card.innerHTML = `

        <div class="library-book-cover">

            <div class="library-book-icon">
                📚
            </div>

            <span class="library-book-type">
                ${safeType}
            </span>

        </div>

        <div class="library-book-content">

            <h3 class="library-book-title">
                ${safeName}
            </h3>

            <p class="library-book-date">
                أضيف في ${formatDate(book.addedAt)}
            </p>

            <div class="library-book-status" data-status="${bookStatus}">
                ${statusText}
            </div>

            <div class="library-book-progress">

                <div class="progress-track">

                    <div
                        class="progress-fill"
                        style="width: ${progress}%"
                    ></div>

                </div>

                <span>
                    ${progress}%
                </span>

            </div>

            ${savedPageLabel}

            ${latestStudyActivityLabel}

            <div class="library-book-actions">

                <a
                    class="book-action-button notebook-open-link"
                    href="study-notebook.html?bookId=${encodeURIComponent(book.id)}"
                >
                    دفتر التعلم
                </a>

                <button
                    class="book-action-button open-book-button"
                    data-id="${book.id}"
                    data-file-type="${escapeHTML(fileType)}"
                    ${fileType !== "pdf" && !canStudyInRoom ? "disabled" : ""}
                >
                    ${
                        fileType === "pdf"
                        ? "فتح الكتاب"
                        : canStudyInRoom
                        ? "ابدأ الدراسة"
                        : "القراءة غير متاحة"
                    }
                </button>

                <button
                    class="book-action-button complete-book-button"
                    data-id="${book.id}"
                >
                    ${bookStatus === "completed" ? "إعادة إلى قيد الدراسة" : "تحديد كمكتمل"}
                </button>

                ${bookStatus === "active" || bookStatus === "paused" ? `
                    <button
                        class="book-action-button pause-book-button"
                        data-id="${book.id}"
                    >
                        ${bookStatus === "paused" ? "استئناف الدراسة" : "إيقاف مؤقت"}
                    </button>
                ` : ""}

                <button
                    class="book-action-button delete-book-button"
                    data-id="${book.id}"
                >
                    حذف
                </button>

            </div>

        </div>

    `;

    return card;

       }

    


    // ========================================
    // 10. عرض الكتب
    // ========================================

    async function renderLibrary() {

        if (!libraryGrid) {
            return;
        }

        try {

            const books = await getAllBooks();

            updateStatistics(books);

            // البحث

            const searchText = librarySearch
                ? librarySearch.value.trim().toLowerCase()
                : "";

            let filteredBooks = books.filter(
                function (book) {

                    return book.name
                        .toLowerCase()
                        .includes(searchText);

                }
            );


            // التصفية حسب الحالة

            const filterValue = libraryFilter
                ? libraryFilter.value
                : "all";

            if (filterValue !== "all") {
                filteredBooks = filteredBooks.filter(
                    function (book) {
                        return getBookStatus(book) === filterValue;
                    }
                );
            }


            // ترتيب الكتب

            const sortValue = librarySort
                ? librarySort.value
                : "recent";

            if (sortValue === "recent") {

                filteredBooks.sort(
                    function (a, b) {

                        return new Date(b.addedAt) -
                               new Date(a.addedAt);

                    }
                );

            }

            if (sortValue === "name") {

                filteredBooks.sort(
                    function (a, b) {

                        return a.name.localeCompare(
                            b.name,
                            "ar"
                        );

                    }
                );

            }

            if (sortValue === "progress") {

                filteredBooks.sort(
                    function (a, b) {

                        return (b.progress || 0) -
                               (a.progress || 0);

                    }
                );

            }


            let latestEntriesByBookId = new Map();
            if (window.RafiqStudyData && filteredBooks.length) {
                try {
                    const latestEntries =
                        await window.RafiqStudyData.getLatestEntriesByBooks(
                            filteredBooks.map(book => book.id)
                        );
                    latestEntriesByBookId = new Map(
                        latestEntries.map(entry => [String(entry.bookId), entry])
                    );
                } catch (error) {
                    console.warn("تعذر تحميل أحدث أنشطة دفتر التعلم:", error);
                }
            }

            // إظهار حالة المكتبة الفارغة

            if (libraryEmpty) {

                libraryEmpty.hidden =
                    books.length !== 0;

            }


            // إظهار حالة عدم وجود نتائج

            if (libraryNoResults) {

                libraryNoResults.hidden =
                    books.length === 0 ||
                    filteredBooks.length !== 0;

            }


            // إزالة البطاقات السابقة

            libraryGrid.innerHTML = "";


            // إنشاء البطاقات الجديدة

            filteredBooks.forEach(function (book) {

                const card = createBookCard(
                    book,
                    latestEntriesByBookId.get(String(book.id))
                );

                libraryGrid.appendChild(card);

            });


            // إخفاء الشبكة عند عدم وجود كتب

            libraryGrid.hidden =
                filteredBooks.length === 0;


        } catch (error) {

            console.error(error);

            libraryGrid.innerHTML =
                "<p>تعذر تحميل المكتبة.</p>";

        }

    }


    // ========================================
    // 11. أحداث البحث والتصفية والترتيب
    // ========================================

    if (librarySearch) {

        librarySearch.addEventListener(
            "input",
            renderLibrary
        );

    }

    if (libraryFilter) {

        libraryFilter.addEventListener(
            "change",
            renderLibrary
        );

    }

    if (librarySort) {

        librarySort.addEventListener(
            "change",
            renderLibrary
        );

    }


    // ========================================
    // 12. حذف الكتب وتغيير حالتها
    // ========================================

    if (libraryGrid) {

        libraryGrid.addEventListener(
            "click",
            async function (event) {

                const target = event.target;
// ========================================
// فتح الكتاب في قارئ PDF.js
// ========================================

const openButton = target.closest(".open-book-button");

if (openButton) {

    const requestedBookId = Number(
        openButton.dataset.id
    );

    if (!requestedBookId) {
        return;
    }

    const fileType = String(openButton.dataset.fileType || "").toLowerCase();
    const readerPage = ["docx", "epub"].includes(fileType)
        ? "study-room.html"
        : "pdf-reader.html";
    window.location.href =
        `${readerPage}?bookId=${encodeURIComponent(requestedBookId)}`;

    return;

}

const pauseButton = target.closest(".pause-book-button");
if (pauseButton) {
    const pausedBookId = Number(pauseButton.dataset.id);
    if (!Number.isSafeInteger(pausedBookId) || pausedBookId <= 0) return;

    try {
        const books = await getAllBooks();
        const book = books.find(item => Number(item.id) === pausedBookId);
        if (!book) return;

        book.status = getBookStatus(book) === "paused" ? "active" : "paused";
        await updateBook(book);
        await renderLibrary();
    } catch (error) {
        console.error(error);
        alert("تعذر تحديث حالة الكتاب.");
    }
    return;
}
                const bookId = Number(
                    target.dataset.id
                );

                if (!bookId) {
                    return;
                }


                // حذف كتاب

                if (
                    target.classList.contains(
                        "delete-book-button"
                    )
                ) {

                    const confirmed = confirm(
                        "سيُحذف الكتاب من المكتبة، وستبقى ملاحظاته وأسئلته في أرشيف التعلم. هل تريد المتابعة؟"
                    );

                    if (!confirmed) {
                        return;
                    }

                    let entriesArchived = false;
                    try {
                        const book = await window.RafiqDB.getBook(bookId);
                        if (!book) throw new Error("لم يتم العثور على الكتاب.");
                        if (!window.RafiqStudyData?.archiveEntriesByBook) {
                            throw new Error("تعذر تحميل أرشيف دفتر التعلم.");
                        }

                        await window.RafiqStudyData.archiveEntriesByBook(bookId, book.name);
                        entriesArchived = true;
                        await deleteBook(bookId);
                    } catch (error) {
                        console.error(error);
                        if (entriesArchived) {
                            try {
                                await window.RafiqStudyData.restoreEntriesByBook(bookId);
                            } catch (restoreError) {
                                console.error("تعذر استرجاع ملاحظات الكتاب من الأرشيف:", restoreError);
                                alert("تعذر حذف الكتاب. بقيت ملاحظاته محفوظة في أرشيف التعلم.");
                                return;
                            }
                        }
                        alert("تعذر حذف الكتاب؛ بقيت ملاحظاته في دفتره.");
                        return;
                    }

                    await renderLibrary();

                }


                // تغيير حالة الكتاب

                if (
                    target.classList.contains(
                        "complete-book-button"
                    )
                ) {

                    try {

                        const books = await getAllBooks();

                        const book = books.find(
                            function (item) {

                                return item.id === bookId;

                            }
                        );

                        if (!book) {
                            return;
                        }

                        if (getBookStatus(book) === "completed") {

                            book.status = "active";

                            book.progress = 0;
                            book.lastPage = 1;

                        } else {

                            book.status = "completed";

                            book.progress = 100;

                        }

                        await updateBook(book);

                        await renderLibrary();

                    } catch (error) {

                        console.error(error);

                        alert(
                            "تعذر تحديث حالة الكتاب."
                        );

                    }

                }

            }
        );

    }


    // ========================================
    // 13. الصفحة الرئيسية
    // ========================================

    const homeBookInput = document.getElementById(
        "book-file"
    );

    if (homeBookInput) {

        homeBookInput.addEventListener(
            "change",
            async function () {

                const file = this.files[0];

                if (!file) {
                    return;
                }

                const error = validateBookFile(file);

                if (error) {

                    alert(error);

                    this.value = "";

                    return;

                }

                this.disabled = true;

                try {

                    await saveBook({
                        name: file.name,
                        fileName: file.name,
                        fileType: file.name
                            .split(".")
                            .pop()
                            .toLowerCase(),
                        fileSize: file.size,
                        file: file,
                        addedAt: new Date().toISOString(),
                        status: "new",
                        progress: 0
                    });

                    alert(
                        "تمت إضافة الكتاب إلى مكتبتك المحلية على هذا الجهاز."
                    );

                    window.location.href = "pages/library.html";

                } catch (error) {

                    console.error(error);

                    alert(
                        "تعذر حفظ الكتاب في المكتبة المحلية. " +
                        "تحقق من مساحة التخزين وحاول مرة أخرى."
                    );

                } finally {

                    this.disabled = false;

                }

            }
        );

    }


    // ========================================
    // 14. بدء تشغيل الموقع
    // ========================================

    window.RafiqDB.getAllBooks()

        .then(function () {

            console.log(
                "تم تشغيل قاعدة بيانات رفيق العلم بنجاح."
            );

            renderLibrary();

        })

        .catch(function (error) {

            console.error(
                "خطأ في قاعدة البيانات:",
                error
            );

            alert(
                "تعذر تشغيل قاعدة البيانات المحلية. " +
                "قد تحتاج إلى فتح الموقع باستخدام متصفح حديث."
            );

        });

});
