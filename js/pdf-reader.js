
/* ==========================================
   RAFIQ AL-ILM
   Advanced PDF Reader Connector
   ========================================== */

document.addEventListener("DOMContentLoaded", async function () {

    "use strict";

    // ========================================
    // 1. إعدادات النظام
    // ========================================

    const DATABASE_NAME = "RafiqAlIlmDatabase";
    const DATABASE_VERSION = 1;
    const STORE_NAME = "books";

    const elements = {
        frame: document.getElementById("pdfjs-frame"),
        loading: document.getElementById("reader-loading"),
        loadingTitle: document.getElementById("loading-title"),
        loadingDescription: document.getElementById("loading-description"),
        bookTitle: document.getElementById("reader-book-title"),
        studyRoomButton: document.getElementById("reader-study-room-button")
    };

    let database = null;
    let bookObjectURL = null;

    // ========================================
    // 2. التحقق من عناصر الصفحة
    // ========================================

    if (
        !elements.frame ||
        !elements.loading ||
        !elements.bookTitle
    ) {
        console.error("عناصر قارئ PDF غير مكتملة.");
        return;
    }

    // ========================================
    // 3. عرض رسائل التحميل
    // ========================================

    function showLoading(title, description) {

        elements.loading.hidden = false;

        elements.loadingTitle.textContent = title;

        elements.loadingDescription.textContent =
            description;

    }

    function showError(message) {

        showLoading(
            "تعذر فتح الكتاب",
            message
        );

        elements.loading.classList.add("error-message");

    }

    // ========================================
    // 4. قراءة رقم الكتاب من الرابط
    // ========================================

    const parameters = new URLSearchParams(
        window.location.search
    );

    const bookId = Number(
        parameters.get("bookId")
    );

    if (
        !Number.isSafeInteger(bookId) ||
        bookId <= 0
    ) {

        showError(
            "لم يتم تحديد كتاب صحيح. ارجع إلى المكتبة وافتح الكتاب منها."
        );

        return;

    }

    if (elements.studyRoomButton) {
        elements.studyRoomButton.href =
            "study-room.html?bookId=" + encodeURIComponent(bookId);
    }

    // ========================================
    // 5. فتح قاعدة البيانات
    // ========================================

    function openDatabase() {

        return new Promise(function (resolve, reject) {

            if (!window.indexedDB) {

                reject(
                    new Error("IndexedDB غير مدعوم في هذا المتصفح.")
                );

                return;

            }

            const request = indexedDB.open(
                DATABASE_NAME,
                DATABASE_VERSION
            );

            request.onsuccess = function () {

                resolve(request.result);

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }

    // ========================================
    // 6. استرجاع الكتاب
    // ========================================

    function getBook(db, id) {

        return new Promise(function (resolve, reject) {

            const transaction = db.transaction(
                STORE_NAME,
                "readonly"
            );

            const store = transaction.objectStore(
                STORE_NAME
            );

            const request = store.get(id);

            request.onsuccess = function () {

                resolve(request.result || null);

            };

            request.onerror = function () {

                reject(request.error);

            };

        });

    }

    // ========================================
    // 7. التحقق من ملف الكتاب
    // ========================================

    function validateBook(book) {

        if (!book) {

            throw new Error(
                "لم يتم العثور على الكتاب في مكتبتك."
            );

        }

        if (!book.file) {

            throw new Error(
                "بيانات الكتاب موجودة، لكن الملف غير محفوظ."
            );

        }

        if (
            book.fileType !== "pdf" &&
            !book.name.toLowerCase().endsWith(".pdf")
        ) {

            throw new Error(
                "هذه النسخة من القارئ مخصصة لملفات PDF."
            );

        }

        if (!(book.file instanceof Blob)) {

            throw new Error(
                "صيغة الملف المحفوظ غير صالحة للقراءة."
            );

        }

        return true;

    }

    // ========================================
    // 8. إعداد رابط العارض الكامل
    // ========================================

    
function createViewerURL(blobURL) {

    // قراءة رقم الصفحة المطلوب من رابط الموقع
    const parameters = new URLSearchParams(
        window.location.search
    );

    const requestedPage = Number(
        parameters.get("page")
    );

    // التحقق من صحة رقم الصفحة
    const initialPage =
        Number.isInteger(requestedPage) &&
        requestedPage > 0
            ? requestedPage
            : 1;

    // تجهيز رابط عارض PDF.js
    const viewerURL = new URL(
        "../vendor/pdfjs/web/viewer.html",
        window.location.href
    );

    // تمرير ملف الكتاب
    viewerURL.searchParams.set(
        "file",
        blobURL
    );

    // فتح الصفحة المطلوبة
    viewerURL.hash =
        "page=" + initialPage +
        "&zoom=page-width";

    return viewerURL.href;

}


    // ========================================
    // 9. تشغيل القارئ
    // ========================================

    async function startReader() {

        try {

            showLoading(
                "جارٍ استرجاع كتابك",
                "نبحث عن الملف المحفوظ في مكتبتك المحلية."
            );

            // فتح قاعدة البيانات

            database = await openDatabase();

            const book = await getBook(
                database,
                bookId
            );

            database.close();

            database = null;

            // التأكد من سلامة الملف

            validateBook(book);

            // عرض اسم الكتاب

            elements.bookTitle.textContent =
                book.name;

            showLoading(
                "جارٍ تجهيز قارئ PDF",
                "نعد الكتاب للعرض داخل رفيق العلم."
            );

            // إنشاء رابط مؤقت من الملف المحفوظ

            bookObjectURL = URL.createObjectURL(
                book.file
            );

            // تجهيز رابط PDF.js الكامل

            const viewerURL = createViewerURL(
                bookObjectURL
            );

            // انتظار تحميل العارض

            elements.frame.addEventListener(
                "load",
                function () {

                    elements.frame.hidden = false;

                    elements.loading.hidden = true;

                },
                { once: true }
            );

            // فتح العارض داخل الموقع

            elements.frame.src = viewerURL;
// ========================================
// ربط دفتر التعلم برقم الكتاب والصفحة
// ========================================

const notebookButton = document.getElementById(
    "reader-notebook-button"
);

if (notebookButton) {

    notebookButton.addEventListener(
        "click",
        function (event) {

            event.preventDefault();

            // الصفحة الافتراضية
            let currentPage = 1;

            try {

                // قراءة عنوان الصفحة داخل عارض PDF.js
                const viewerHash =
                    elements.frame.contentWindow.location.hash;

                const hashParameters = new URLSearchParams(
                    viewerHash.replace(/^#/, "")
                );

                const pageValue = Number(
                    hashParameters.get("page")
                );

                if (
                    Number.isInteger(pageValue) &&
                    pageValue > 0
                ) {

                    currentPage = pageValue;

                }

            } catch (error) {

                console.warn(
                    "تعذر قراءة رقم الصفحة الحالية:",
                    error
                );

            }

            // إنشاء رابط دفتر الكتاب
            const notebookURL = new URL(
                "study-notebook.html",
                window.location.href
            );

            notebookURL.searchParams.set(
                "bookId",
                String(bookId)
            );

            notebookURL.searchParams.set(
                "page",
                String(currentPage)
            );

            // الانتقال إلى دفتر التعلم
            window.location.href = notebookURL.href;

        }
    );

        }
        } catch (error) {

            console.error(
                "PDF Reader Error:",
                error
            );

            showError(
                error.message ||
                "حدث خطأ غير متوقع أثناء فتح الكتاب."
            );

        }

    }

    // ========================================
    // 10. تنظيف الرابط المؤقت
    // ========================================

    window.addEventListener(
        "pagehide",
        function () {

            if (bookObjectURL) {

                URL.revokeObjectURL(
                    bookObjectURL
                );

                bookObjectURL = null;

            }

            if (database) {

                database.close();

                database = null;

            }

        }
    );

    // ========================================
    // 11. تشغيل النظام
    // ========================================

    await startReader();

});
