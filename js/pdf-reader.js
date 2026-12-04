
/* ==========================================
   RAFIQ AL-ILM
   Advanced PDF Reader Connector
   ========================================== */

document.addEventListener("DOMContentLoaded", async function () {

    "use strict";

    // ========================================
    // 1. إعدادات النظام
    // ========================================

    const elements = {
        frame: document.getElementById("pdfjs-frame"),
        loading: document.getElementById("reader-loading"),
        loadingTitle: document.getElementById("loading-title"),
        loadingDescription: document.getElementById("loading-description"),
        bookTitle: document.getElementById("reader-book-title"),
        studyRoomButton: document.getElementById("reader-study-room-button")
    };

    let bookObjectURL = null;
    let readingSaveTimer = null;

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
    // 7. موضع القراءة وحفظ التقدم محليًا
    // ========================================

    function getReaderPosition() {
        try {
            const viewerWindow = elements.frame.contentWindow;
            if (!viewerWindow) return null;

            const hashParameters = new URLSearchParams(
                viewerWindow.location.hash.replace(/^#/, "")
            );
            const viewerApp = viewerWindow.PDFViewerApplication;
            const pageFromHash = Number(hashParameters.get("page"));
            const pageFromViewer = Number(
                viewerApp && viewerApp.pdfViewer
                    ? viewerApp.pdfViewer.currentPageNumber
                    : 0
            );
            const page = Number.isSafeInteger(pageFromHash) && pageFromHash > 0
                ? pageFromHash
                : pageFromViewer;

            if (!Number.isSafeInteger(page) || page <= 0) return null;

            let totalPages = Number(
                viewerApp && (viewerApp.pagesCount ||
                    (viewerApp.pdfDocument && viewerApp.pdfDocument.numPages))
            );
            if (!Number.isSafeInteger(totalPages) || totalPages <= 0) {
                const label = viewerWindow.document.getElementById("numPages");
                const numbers = label && label.textContent.match(/[0-9]+/g);
                totalPages = numbers ? Number(numbers[numbers.length - 1]) : 0;
            }

            const validTotalPages = Number.isSafeInteger(totalPages) && totalPages > 0
                ? totalPages
                : 0;
            return {
                page: validTotalPages ? Math.min(page, validTotalPages) : page,
                totalPages: validTotalPages
            };
        } catch (error) {
            console.warn("تعذر قراءة موضع PDF الحالي:", error);
            return null;
        }
    }

    async function saveReadingPosition(book) {
        window.clearTimeout(readingSaveTimer);
        readingSaveTimer = null;
        const position = getReaderPosition();
        if (!position || !book) return;

        const latestBook = await window.RafiqDB.getBook(book.id);
        if (!latestBook) return;

        const updatedBook = { ...latestBook, lastPage: position.page };
        if (position.totalPages && latestBook.status !== "completed") {
            updatedBook.progress = Math.min(
                100,
                Math.round((position.page / position.totalPages) * 100)
            );
        }

        await window.RafiqDB.updateBook(updatedBook);
        Object.assign(book, updatedBook);
    }

    function scheduleReadingPositionSave(book) {
        window.clearTimeout(readingSaveTimer);
        readingSaveTimer = window.setTimeout(function () {
            saveReadingPosition(book).catch(function (error) {
                console.error("تعذر حفظ موضع القراءة:", error);
            });
        }, 700);
    }

    // ========================================
    // 8. التحقق من ملف الكتاب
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
    // 9. إعداد رابط العارض الكامل
    // ========================================

    
function createViewerURL(blobURL, savedPage) {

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
            : Number.isSafeInteger(Number(savedPage)) && Number(savedPage) > 0
                ? Number(savedPage)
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
    // 10. تشغيل القارئ
    // ========================================

    async function startReader() {

        try {

            showLoading(
                "جارٍ استرجاع كتابك",
                "نبحث عن الملف المحفوظ في مكتبتك المحلية."
            );

            // فتح قاعدة البيانات

            const book = await window.RafiqDB.getBook(bookId);

            // التأكد من سلامة الملف

            validateBook(book);

            if (!['active', 'completed'].includes(book.status)) {
                const previousStatus = book.status;
                book.status = 'active';
                try {
                    await window.RafiqDB.updateBook(book);
                } catch (statusError) {
                    book.status = previousStatus;
                    console.warn('تعذر تحديث حالة الكتاب عند فتحه:', statusError);
                }
            }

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

            const viewerURL = createViewerURL(bookObjectURL, book.lastPage);

            // انتظار تحميل العارض

            elements.frame.addEventListener(
                "load",
                function () {

                    elements.frame.hidden = false;

                    elements.loading.hidden = true;

                    try {
                        elements.frame.contentWindow.addEventListener(
                            "hashchange",
                            function () {
                                scheduleReadingPositionSave(book);
                            }
                        );
                        scheduleReadingPositionSave(book);
                    } catch (error) {
                        console.warn("تعذر ربط حفظ موضع القراءة:", error);
                    }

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
        async function (event) {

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

            // حفظ آخر موضع قبل الانتقال إلى دفتر التعلم
            try {
                await saveReadingPosition(book);
            } catch (error) {
                console.error("تعذر حفظ موضع القراءة قبل فتح الدفتر:", error);
            }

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


        }
    );

    // ========================================
    // 11. تشغيل النظام
    // ========================================

    await startReader();

});
