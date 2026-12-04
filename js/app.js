/* ==========================================
   RAFIQ AL-ILM
   Main JavaScript
   ========================================== */

document.addEventListener("DOMContentLoaded", function () {

    // ========================================
    // 1. إعداد قاعدة البيانات
    // ========================================

    const DATABASE_NAME = "RafiqAlIlmDatabase";
    const DATABASE_VERSION = 1;
    const STORE_NAME = "books";

    let database = null;

    function openDatabase() {

        if (database) {
            return Promise.resolve(database);
        }

        return new Promise(function (resolve, reject) {

            if (!window.indexedDB) {
                reject(new Error("متصفحك لا يدعم قاعدة البيانات المحلية."));
                return;
            }

            const request = indexedDB.open(
                DATABASE_NAME,
                DATABASE_VERSION
            );

            request.onupgradeneeded = function (event) {

                const db = event.target.result;

                if (!db.objectStoreNames.contains(STORE_NAME)) {

                    const store = db.createObjectStore(
                        STORE_NAME,
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );

                    store.createIndex(
                        "name",
                        "name",
                        { unique: false }
                    );

                    store.createIndex(
                        "status",
                        "status",
                        { unique: false }
                    );

                    store.createIndex(
                        "addedAt",
                        "addedAt",
                        { unique: false }
                    );

                }

            };

            request.onsuccess = function () {

                database = request.result;

                resolve(database);

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }


    // ========================================
    // 2. حفظ كتاب في قاعدة البيانات
    // ========================================

    function saveBook(book) {

        return new Promise(function (resolve, reject) {

            const transaction = database.transaction(
                STORE_NAME,
                "readwrite"
            );

            const store = transaction.objectStore(STORE_NAME);

            const request = store.add(book);

            request.onsuccess = function () {

                resolve(request.result);

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }


    // ========================================
    // 3. الحصول على جميع الكتب
    // ========================================

    function getAllBooks() {

        return new Promise(function (resolve, reject) {

            const transaction = database.transaction(
                STORE_NAME,
                "readonly"
            );

            const store = transaction.objectStore(STORE_NAME);

            const request = store.getAll();

            request.onsuccess = function () {

                resolve(request.result || []);

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }


    // ========================================
    // 4. حذف كتاب
    // ========================================

    function deleteBook(bookId) {

        return new Promise(function (resolve, reject) {

            const transaction = database.transaction(
                STORE_NAME,
                "readwrite"
            );

            const store = transaction.objectStore(STORE_NAME);

            const request = store.delete(bookId);

            request.onsuccess = function () {

                resolve();

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }


    // ========================================
    // 5. تحديث بيانات كتاب
    // ========================================

    function updateBook(book) {

        return new Promise(function (resolve, reject) {

            const transaction = database.transaction(
                STORE_NAME,
                "readwrite"
            );

            const store = transaction.objectStore(STORE_NAME);

            const request = store.put(book);

            request.onsuccess = function () {

                resolve();

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }


    // ========================================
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

                        status: "active",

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

    const completedBooksElement = document.getElementById(
        "completed-books"
    );

    const lastBookElement = document.getElementById(
        "last-book"
    );


    function updateStatistics(books) {

        const activeBooks = books.filter(
            function (book) {

                return book.status === "active";

            }
        );

        const completedBooks = books.filter(
            function (book) {

                return book.status === "completed";

            }
        );

        if (totalBooksElement) {

            totalBooksElement.textContent =
                books.length;

        }

        if (activeBooksElement) {

            activeBooksElement.textContent =
                activeBooks.length;

        }

        if (completedBooksElement) {

            completedBooksElement.textContent =
                completedBooks.length;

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

function createBookCard(book) {

    const card = document.createElement("article");

    card.className = "library-book-card";

    const statusText =
        book.status === "completed"
            ? "مكتمل"
            : "قيد الدراسة";

    const safeName = escapeHTML(book.name || "كتاب بدون اسم");

    const safeType = escapeHTML(
        (book.fileType || "unknown").toUpperCase()
    );

    const progress = Math.min(
        100,
        Math.max(0, Number(book.progress) || 0)
    );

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

            <div class="library-book-status">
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
                    ${book.fileType !== "pdf" ? "disabled" : ""}
                >
                    ${
                        book.fileType === "pdf"
                        ? "فتح الكتاب"
                        : "قارئ PDF غير متاح"
                    }
                </button>

                <button
                    class="book-action-button complete-book-button"
                    data-id="${book.id}"
                >
                    ${
                        book.status === "completed"
                        ? "إعادة إلى الكتب النشطة"
                        : "تحديد كمكتمل"
                    }
                </button>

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

            if (filterValue === "active") {

                filteredBooks = filteredBooks.filter(
                    function (book) {

                        return book.status === "active";

                    }
                );

            }

            if (filterValue === "completed") {

                filteredBooks = filteredBooks.filter(
                    function (book) {

                        return book.status === "completed";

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

                const card = createBookCard(book);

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

    window.location.href =
        "pdf-reader.html?bookId=" +
        encodeURIComponent(requestedBookId);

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
                        "هل أنت متأكد من حذف هذا الكتاب؟"
                    );

                    if (!confirmed) {
                        return;
                    }

                    try {

                        await deleteBook(bookId);

                        await renderLibrary();

                    } catch (error) {

                        console.error(error);

                        alert("تعذر حذف الكتاب.");

                    }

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

                        if (book.status === "completed") {

                            book.status = "active";

                            book.progress = 0;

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

                    await openDatabase();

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
                        status: "active",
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

    openDatabase()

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
