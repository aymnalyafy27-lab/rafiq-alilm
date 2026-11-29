
/* =========================================
   رفيق العلم - الوظائف الأولية
   الملف: js/app.js
========================================= */

document.addEventListener("DOMContentLoaded", function () {

    // 1. الحصول على عناصر الصفحة

    const bookInput = document.getElementById("book-file");
    const depthSelect = document.getElementById("explanation-depth");

    // 2. التعامل مع اختيار الكتاب

    if (bookInput) {

        bookInput.addEventListener("change", function () {

            const file = this.files[0];

            if (!file) {
                return;
            }

            const allowedTypes = [
                "application/pdf",
                "application/epub+zip",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ];

            const fileName = file.name.toLowerCase();

            const allowedExtensions = [".pdf", ".epub", ".docx"];

            const hasAllowedExtension = allowedExtensions.some(function (extension) {
                return fileName.endsWith(extension);
            });

            if (!hasAllowedExtension) {
                alert("نوع الملف غير مدعوم حالياً. اختر ملف PDF أو EPUB أو DOCX.");
                this.value = "";
                return;
            }

            const maxSize = 20 * 1024 * 1024;

            if (file.size > maxSize) {
                alert("حجم الملف كبير. الحد المسموح حالياً 20 ميجابايت.");
                this.value = "";
                return;
            }

            alert("تم اختيار الكتاب بنجاح: " + file.name);

        });

    }

    // 3. حفظ مستوى الشرح المختار مؤقتاً

    if (depthSelect) {

        depthSelect.addEventListener("change", function () {

            const selectedDepth = this.value;

            console.log("مستوى الشرح المختار:", selectedDepth);

        });

    }

    // 4. إظهار رسالة ترحيبية في وحدة التحكم

    console.log("مرحباً بك في رفيق العلم.");
    console.log("تم تحميل وظائف الموقع الأولية بنجاح.");

});
