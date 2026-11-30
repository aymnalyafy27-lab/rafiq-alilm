
/* ==========================================
   RAFIQ AL-ILM
   PDF Reader Engine
   الملف: js/pdf-reader.js
========================================== */

document.addEventListener("DOMContentLoaded", function () {

    // ========================================
    // 1. إعدادات قاعدة البيانات
    // ========================================

    const DATABASE_NAME = "RafiqAlIlmDatabase";
    const DATABASE_VERSION = 1;
    const STORE_NAME = "books";

    // ========================================
    // 2. عناصر صفحة القارئ
    // ========================================

    const canvas = document.getElementById("pdf-canvas");

    const context = canvas
        ? canvas.getContext("2d")
        : null;

    const titleElement = document.getElementById(
        "reader-book-title"
    );

    const statusElement = document.getElementById(
        "reader-status"
    );

    const pageNumberInput = document.getElementById(
        "page-number"
    );

    const totalPagesElement = document.getElementById(
        "total-pages"
    );

    const previousButton = document.getElementById(
        "previous-page"
    );

    const nextButton = document.getElementById(
        "next-page"
    );

    const zoomInButton = document.getElementById(
        "zoom-in"
    );

    const zoomOutButton = document.getElementById(
        "zoom-out"
    );

    // ========================================
    // 3. متغيرات القارئ
    // ========================================

    let pdfDocument = null;

    let currentPage = 1;

    let zoomLevel = 1;

    let currentRenderTask = null;

    const MIN_ZOOM = 0.6;
    const MAX_ZOOM = 2.5;
    const ZOOM_STEP = 0.2;

    // ========================================
    // 4. عرض رسائل الحالة
    // ========================================

    function showStatus(message) {

        if (statusElement) {

            statusElement.textContent = message;

        }

    }

    function showError(message) {

        showStatus(message);

        if (canvas) {

            canvas.style.display = "none";

        }

    }

    // ========================================
    // 5. قراءة رقم الكتاب من الرابط
    // ========================================

    const urlParameters = new URLSearchParams(
        window.location.search
    );

    const bookId = Number(
        urlParameters.get("bookId")
    );

    // ========================================
    // 6. فتح قاعدة البيانات
    // ========================================

    function openDatabase() {

        return new Promise(function (resolve, reject) {

            if (!window.indexedDB) {

                reject(
                    new Error("المتصفح لا يدعم IndexedDB.")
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
    // 7. الحصول على الكتاب باستخدام رقمه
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
    // 8. تحديث أدوات التنقل
    // ========================================

    function updateNavigation() {

        if (!pdfDocument) {
            return;
        }

        pageNumberInput.value = currentPage;

        totalPagesElement.textContent =
            "/ " + pdfDocument.numPages;

        previousButton.disabled =
            currentPage <= 1;

        nextButton.disabled =
            currentPage >= pdfDocument.numPages;

        pageNumberInput.max =
            pdfDocument.numPages;

    }

    function enableControls() {

        pageNumberInput.disabled = false;
        zoomInButton.disabled = false;
        zoomOutButton.disabled = false;

        updateNavigation();

    }

    // ========================================
    // 9. رسم صفحة PDF
    // ========================================

    async function renderPage(pageNumber) {

        if (!pdfDocument) {
            return;
        }

        try {

            // إيقاف عملية الرسم السابقة إن وجدت

            if (currentRenderTask) {

                try {

                    currentRenderTask.cancel();

                } catch (error) {

                    console.log(error);

                }

                currentRenderTask = null;

            }

            showStatus(
                "جارٍ تحميل الصفحة " + pageNumber + "..."
            );

            const page = await pdfDocument.getPage(
                pageNumber
            );

            // تحديد حجم العرض المناسب

            const baseViewport = page.getViewport({
                scale: 1
            });

            const container = document.querySelector(
                ".pdf-viewer-container"
            );

            const containerWidth =
                container.clientWidth || window.innerWidth;

            const availableWidth = Math.max(
                250,
                containerWidth - 30
            );

            const fitScale = Math.min(
                1.5,
                availableWidth / baseViewport.width
            );

            const finalScale = fitScale * zoomLevel;

            const viewport = page.getViewport({
                scale: finalScale
            });

            // إعداد دقة العرض

            const outputScale = Math.min(
                window.devicePixelRatio || 1,
                2
            );

            canvas.width = Math.floor(
                viewport.width * outputScale
            );

            canvas.height = Math.floor(
                viewport.height * outputScale
            );

            canvas.style.width =
                Math.floor(viewport.width) + "px";

            canvas.style.height =
                Math.floor(viewport.height) + "px";

            context.setTransform(
                outputScale,
                0,
                0,
                outputScale,
                0,
                0
            );

            // رسم الصفحة

            currentRenderTask = page.render({

                canvasContext: context,

                viewport: viewport

            });

            await currentRenderTask.promise;

            currentRenderTask = null;

            currentPage = pageNumber;

            updateNavigation();

            showStatus(
                "الصفحة " + currentPage +
                " من " + pdfDocument.numPages
            );

            canvas.style.display = "block";

        } catch (error) {

            if (
                error.name ===
                "RenderingCancelledException"
            ) {
                return;
            }

            console.error(error);

            showError(
                "حدث خطأ أثناء عرض الصفحة. حاول إعادة تحميلها."
            );

        }

    }

    // ========================================
    // 10. فتح الكتاب وعرضه
    // ========================================

    async function loadBook() {

        try {

            if (!bookId || !Number.isSafeInteger(bookId)) {

                showError(
                    "لم يتم تحديد كتاب صحيح. ارجع إلى المكتبة وافتح الكتاب من هناك."
                );

                return;

            }

            if (typeof pdfjsLib === "undefined") {

                showError(
                    "تعذر تحميل مكتبة PDF.js. تحقق من اتصال الإنترنت ثم أعد فتح الصفحة."
                );

                return;

            }

            if (!canvas || !context) {

                showError(
                    "تعذر العثور على مساحة عرض الكتاب."
                );

                return;

            }

            showStatus(
                "جارٍ الوصول إلى الكتاب المحفوظ..."
            );

            const db = await openDatabase();

            let book;

            try {

                book = await getBook(db, bookId);

            } finally {

                db.close();

            }

            if (!book) {

                showError(
                    "لم نعثر على هذا الكتاب في مكتبتك. ربما تم حذفه."
                );

                return;

            }

            if (!book.file) {

                showError(
                    "بيانات الكتاب موجودة، لكن الملف نفسه غير محفوظ."
                );

                return;

            }

            if (book.fileType !== "pdf") {

                showError(
                    "قارئ هذه النسخة يدعم PDF فقط. دعم DOCX وEPUB سيأتي لاحقًا."
                );

                return;

            }

            titleElement.textContent = book.name;

            showStatus(
                "جارٍ تجهيز صفحات الكتاب..."
            );

            const fileData = await book.file.arrayBuffer();

            pdfjsLib.GlobalWorkerOptions.workerSrc =
                "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

            const loadingTask = pdfjsLib.getDocument({

                data: fileData

            });

            pdfDocument = await loadingTask.promise;

            currentPage = 1;

            enableControls();

            await renderPage(1);

            console.log(
                "تم تحميل الكتاب بنجاح:",
                book.name
            );

        } catch (error) {

            console.error(error);

            showError(
                "تعذر فتح الكتاب. تحقق من سلامة ملف PDF واتصال الإنترنت."
            );

        }

    }

    // ========================================
    // 11. الصفحة السابقة
    // ========================================

    previousButton.addEventListener(
        "click",
        function () {

            if (currentPage > 1) {

                renderPage(currentPage - 1);

            }

        }
    );

    // ========================================
    // 12. الصفحة التالية
    // ========================================

    nextButton.addEventListener(
        "click",
        function () {

            if (
                pdfDocument &&
                currentPage < pdfDocument.numPages
            ) {

                renderPage(currentPage + 1);

            }

        }
    );

    // ========================================
    // 13. الانتقال إلى صفحة محددة
    // ========================================

    pageNumberInput.addEventListener(
        "change",
        function () {

            if (!pdfDocument) {
                return;
            }

            let requestedPage = Number(
                this.value
            );

            requestedPage = Math.max(
                1,
                Math.min(
                    pdfDocument.numPages,
                    Math.floor(requestedPage)
                )
            );

            renderPage(requestedPage);

        }
    );

    // ========================================
    // 14. التكبير
    // ========================================

    zoomInButton.addEventListener(
        "click",
        function () {

            if (zoomLevel < MAX_ZOOM) {

                zoomLevel = Math.min(
                    MAX_ZOOM,
                    zoomLevel + ZOOM_STEP
                );

                renderPage(currentPage);

            }

        }
    );

    // ========================================
    // 15. التصغير
    // ========================================

    zoomOutButton.addEventListener(
        "click",
        function () {

            if (zoomLevel > MIN_ZOOM) {

                zoomLevel = Math.max(
                    MIN_ZOOM,
                    zoomLevel - ZOOM_STEP
                );

                renderPage(currentPage);

            }

        }
    );

    // ========================================
    // 16. بدء تشغيل قارئ PDF
    // ========================================

    loadBook();

});
