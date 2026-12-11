
/*
 * Rafiq Al-Ilm
 * Study Notebook Data Manager
 *
 * مسؤول عن تخزين وإدارة:
 * - الملاحظات
 * - الأسئلة
 * - الأفكار
 * - الاقتباسات
 * - الملخصات
 * - العلامات المرجعية
 *
 * قاعدة البيانات مستقلة عن قاعدة بيانات الكتب.
 */

(function () {
  "use strict";

  const DB_NAME = "RafiqAlIlmStudyDatabase";
  const DB_VERSION = 1;
  const STORE_NAME = "studyEntries";

  const ENTRY_TYPES = [
    "note",
    "question",
    "idea",
    "quote",
    "summary",
    "bookmark"
  ];

  let dbPromise = null;


  // =========================================
  // 1. فتح قاعدة البيانات
  // =========================================

  function openDatabase() {
    if (dbPromise) {
      return dbPromise;
    }

    if (!("indexedDB" in window)) {
      return Promise.reject(
        new Error("هذا المتصفح لا يدعم IndexedDB.")
      );
    }

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(
        DB_NAME,
        DB_VERSION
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
            "bookId",
            "bookId",
            { unique: false }
          );

          store.createIndex(
            "type",
            "type",
            { unique: false }
          );

          store.createIndex(
            "updatedAt",
            "updatedAt",
            { unique: false }
          );
        }
      };

      request.onsuccess = function () {
        const db = request.result;

        db.onversionchange = function () {
          db.close();
          dbPromise = null;
        };

        resolve(db);
      };

      request.onerror = function () {
        dbPromise = null;

        reject(
          request.error ||
          new Error("تعذر فتح قاعدة بيانات دفتر التعلم.")
        );
      };

      request.onblocked = function () {
        dbPromise = null;

        reject(
          new Error(
            "قاعدة البيانات مشغولة في نافذة أخرى."
          )
        );
      };
    });

    return dbPromise;
  }


  // =========================================
  // 2. تنفيذ طلب داخل معاملة
  // =========================================

  async function runRequest(mode, requestFactory) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      let transaction;
      let result;

      try {
        transaction = db.transaction(
          STORE_NAME,
          mode
        );

        const store = transaction.objectStore(
          STORE_NAME
        );

        const request = requestFactory(store);

        request.onsuccess = function () {
          result = request.result;
        };

        request.onerror = function () {
          reject(
            request.error ||
            new Error("تعذر تنفيذ طلب التخزين.")
          );
        };

        transaction.oncomplete = function () {
          resolve(result);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error("حدث خطأ أثناء تنفيذ المعاملة.")
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error("تم إلغاء عملية التخزين.")
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  }


  // =========================================
  // 3. التحقق من بيانات العنصر
  // =========================================

  function prepareEntry(entry) {
    if (!entry || typeof entry !== "object") {
      throw new Error("بيانات العنصر غير صحيحة.");
    }

    const validBookId =
      typeof entry.bookId === "string" &&
      entry.bookId.trim() !== "";

    const numericBookId =
      typeof entry.bookId === "number" &&
      Number.isFinite(entry.bookId);

    if (!validBookId && !numericBookId) {
      throw new Error("يجب تحديد الكتاب المرتبط بالعنصر.");
    }

    if (!ENTRY_TYPES.includes(entry.type)) {
      throw new Error("نوع العنصر غير مدعوم.");
    }

    let pageNumber = null;

    if (
      entry.pageNumber !== null &&
      entry.pageNumber !== undefined &&
      entry.pageNumber !== ""
    ) {
      pageNumber = Number(entry.pageNumber);

      if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1
      ) {
        throw new Error("رقم الصفحة غير صحيح.");
      }
    }

    if (
      entry.type === "bookmark" &&
      pageNumber === null
    ) {
      throw new Error(
        "يجب تحديد رقم الصفحة للعلامة المرجعية."
      );
    }

    const now = new Date().toISOString();

    const prepared = {
      bookId: entry.bookId,
      type: entry.type,

      title:
        typeof entry.title === "string"
          ? entry.title.trim()
          : "",

      content:
        typeof entry.content === "string"
          ? entry.content
          : "",

      pageNumber: pageNumber,

      tags: Array.isArray(entry.tags)
        ? [...new Set(
            entry.tags
              .filter(tag => typeof tag === "string")
              .map(tag => tag.trim())
              .filter(Boolean)
          )]
        : [],

      createdAt: entry.createdAt || now,
      updatedAt: now
    };

    if (
      entry.id !== undefined &&
      (
        typeof entry.id === "number" ||
        typeof entry.id === "string"
      )
    ) {
      prepared.id = entry.id;
    }

    return prepared;
  }


  // =========================================
  // 4. حفظ عنصر جديد أو تحديث عنصر موجود
  // =========================================

  async function saveEntry(entry) {
    const prepared = prepareEntry(entry);

    const id = await runRequest(
      "readwrite",
      store => store.put(prepared)
    );

    return {
      ...prepared,
      id: id
    };
  }


  // =========================================
  // 5. جلب عنصر واحد بواسطة رقمه
  // =========================================

  async function getEntry(id) {
    return runRequest(
      "readonly",
      store => store.get(id)
    );
  }


  // =========================================
  // 6. جلب جميع عناصر كتاب معين
  // =========================================

  async function getEntriesByBook(bookId) {
    const validBookId =
      (
        typeof bookId === "string" &&
        bookId.trim() !== ""
      ) ||
      (
        typeof bookId === "number" &&
        Number.isFinite(bookId)
      );

    if (!validBookId) {
      throw new Error("رقم الكتاب غير صحيح.");
    }

    const entries = await runRequest(
      "readonly",
      store => store
        .index("bookId")
        .getAll(bookId)
    );

    return entries.filter(entry => !entry.isArchived).sort((a, b) => {
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }


  async function getArchivedEntries() {
    const entries = await runRequest(
      "readonly",
      store => store.getAll()
    );

    return entries
      .filter(entry => entry.isArchived === true)
      .sort((a, b) => String(b.archivedAt || b.updatedAt || "")
        .localeCompare(String(a.archivedAt || a.updatedAt || "")));
  }


  async function createArchiveBackup() {
    const randomId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return {
      format: "rafiq-alilm-study-archive",
      version: 1,
      backupId: randomId,
      exportedAt: new Date().toISOString(),
      entries: await getArchivedEntries()
    };
  }


  function archiveBackupError(message) {
    const error = new Error(message);
    error.name = "ArchiveBackupError";
    return error;
  }


  async function importArchiveBackup(backup) {
    if (!backup || backup.format !== "rafiq-alilm-study-archive"
        || backup.version !== 1 || typeof backup.backupId !== "string"
        || !backup.backupId.trim() || backup.backupId.length > 200
        || !Array.isArray(backup.entries)) {
      throw archiveBackupError("ملف النسخة غير صالح أو غير مدعوم.");
    }

    const importedAt = new Date().toISOString();
    const entries = backup.entries.map(entry => {
      if (!entry || typeof entry !== "object") {
        throw archiveBackupError("يحتوي ملف النسخة على عنصر غير صالح.");
      }
      const validBookId = (
        (typeof entry.bookId === "string" && entry.bookId.trim() !== "") ||
        (typeof entry.bookId === "number" && Number.isFinite(entry.bookId))
      );
      const validEntryId = (typeof entry.id === "string" && entry.id.trim() !== "") ||
        (typeof entry.id === "number" && Number.isSafeInteger(entry.id) && entry.id > 0);
      if (!validBookId || !ENTRY_TYPES.includes(entry.type) || !validEntryId) {
        throw archiveBackupError("يحتوي ملف النسخة على عنصر غير صالح.");
      }

      const pageNumber = entry.pageNumber === null || entry.pageNumber === undefined
        ? null
        : Number(entry.pageNumber);
      if (pageNumber !== null && (!Number.isInteger(pageNumber) || pageNumber < 1)) {
        throw archiveBackupError("يحتوي ملف النسخة على رقم صفحة غير صالح.");
      }
      if (entry.type === "bookmark" && pageNumber === null) {
        throw archiveBackupError("تحتوي النسخة على علامة مرجعية بلا رقم صفحة.");
      }

      const validDate = value => typeof value === "string" && !Number.isNaN(Date.parse(value))
        ? value
        : importedAt;
      const backupImportId = typeof entry.backupImportId === "string"
        && entry.backupImportId.trim()
        ? entry.backupImportId.slice(0, 500)
        : `${backup.backupId}:${String(entry.id)}`;

      return {
        bookId: entry.bookId,
        type: entry.type,
        title: typeof entry.title === "string" ? entry.title : "",
        content: typeof entry.content === "string" ? entry.content : "",
        pageNumber,
        tags: Array.isArray(entry.tags)
          ? [...new Set(entry.tags.filter(tag => typeof tag === "string"))]
          : [],
        createdAt: validDate(entry.createdAt),
        updatedAt: validDate(entry.updatedAt),
        isArchived: true,
        archivedBookTitle: typeof entry.archivedBookTitle === "string"
          ? entry.archivedBookTitle.slice(0, 200)
          : "كتاب مستعاد من نسخة احتياطية",
        archivedAt: validDate(entry.archivedAt),
        backupImportId
      };
    });

    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      let transaction;
      let importedCount = 0;
      let skippedCount = 0;

      try {
        transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = function () {
          const existingIds = new Set(
            request.result
              .map(entry => entry.backupImportId)
              .filter(value => typeof value === "string" && value)
          );
          const fingerprint = entry => JSON.stringify([
            typeof entry.bookId,
            String(entry.bookId),
            entry.type,
            entry.title || "",
            entry.content || "",
            entry.pageNumber ?? null,
            Array.isArray(entry.tags) ? entry.tags : [],
            entry.createdAt || "",
            entry.updatedAt || "",
            entry.archivedBookTitle || "",
            entry.archivedAt || ""
          ]);
          const existingFingerprints = new Set(
            request.result
              .filter(entry => entry.isArchived === true)
              .map(fingerprint)
          );

          entries.forEach(entry => {
            const entryFingerprint = fingerprint(entry);
            if (existingIds.has(entry.backupImportId)
                || existingFingerprints.has(entryFingerprint)) {
              skippedCount += 1;
              return;
            }
            store.add(entry);
            existingIds.add(entry.backupImportId);
            existingFingerprints.add(entryFingerprint);
            importedCount += 1;
          });
        };
        request.onerror = function () {
          reject(request.error || new Error("تعذر قراءة دفتر التعلم."));
        };
        transaction.oncomplete = function () {
          resolve({ imported: importedCount, skipped: skippedCount });
        };
        transaction.onerror = function () {
          reject(transaction.error || new Error("تعذر استيراد النسخة."));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error("تم إلغاء استيراد النسخة."));
        };
      } catch (error) {
        reject(error);
      }
    });
  }


  async function getLatestEntriesByBooks(bookIds) {
    if (!Array.isArray(bookIds)) {
      throw new Error("قائمة الكتب غير صحيحة.");
    }

    const requestedBookIds = new Set(
      bookIds
        .filter(id =>
          (typeof id === "string" && id.trim() !== "") ||
          (typeof id === "number" && Number.isFinite(id))
        )
        .map(String)
    );

    if (requestedBookIds.size === 0) return [];

    const entries = await runRequest(
      "readonly",
      store => store.getAll()
    );
    const latestByBookId = new Map();

    entries.forEach(entry => {
      if (entry.isArchived) return;
      const bookId = String(entry.bookId);
      if (!requestedBookIds.has(bookId)) return;

      const current = latestByBookId.get(bookId);
      const updatedAt = String(entry.updatedAt || entry.createdAt || "");
      const currentUpdatedAt = current
        ? String(current.updatedAt || current.createdAt || "")
        : "";

      if (!current || updatedAt >= currentUpdatedAt) {
        latestByBookId.set(bookId, entry);
      }
    });

    return Array.from(latestByBookId.values());
  }


  // =========================================
  // 7. حذف عنصر واحد
  // =========================================

  async function deleteEntry(id) {
    await runRequest(
      "readwrite",
      store => store.delete(id)
    );

    return true;
  }


  // =========================================
  // 8. حذف جميع عناصر كتاب معين
  // =========================================

  async function deleteEntriesByBook(bookId) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      let transaction;

      try {
        transaction = db.transaction(
          STORE_NAME,
          "readwrite"
        );

        const store = transaction.objectStore(
          STORE_NAME
        );

        const index = store.index("bookId");

        const request = index.openCursor(
          IDBKeyRange.only(bookId)
        );

        request.onsuccess = function () {
          const cursor = request.result;

          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };

        request.onerror = function () {
          reject(
            request.error ||
            new Error("تعذر حذف عناصر الكتاب.")
          );
        };

        transaction.oncomplete = function () {
          resolve(true);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error("حدث خطأ أثناء حذف عناصر الكتاب.")
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error("تم إلغاء عملية الحذف.")
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  }


  function updateMatchingEntries(openCursor, transformEntry) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
      let transaction;
      let updatedCount = 0;

      try {
        transaction = db.transaction(STORE_NAME, "readwrite");
        const request = openCursor(transaction.objectStore(STORE_NAME));

        request.onsuccess = function () {
          const cursor = request.result;
          if (!cursor) return;

          const updatedEntry = transformEntry(cursor.value);
          if (updatedEntry) {
            cursor.update(updatedEntry);
            updatedCount += 1;
          }
          cursor.continue();
        };

        request.onerror = function () {
          reject(request.error || new Error("تعذر تحديث عناصر الكتاب."));
        };
        transaction.oncomplete = function () { resolve(updatedCount); };
        transaction.onerror = function () {
          reject(transaction.error || new Error("حدث خطأ أثناء تحديث عناصر الكتاب."));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error("تم إلغاء تحديث عناصر الكتاب."));
        };
      } catch (error) {
        reject(error);
      }
    }));
  }


  function updateEntriesByBook(bookId, transformEntry) {
    const validBookId =
      (typeof bookId === "string" && bookId.trim() !== "") ||
      (typeof bookId === "number" && Number.isFinite(bookId));
    if (!validBookId) return Promise.reject(new Error("رقم الكتاب غير صحيح."));

    return updateMatchingEntries(
      store => store.index("bookId").openCursor(IDBKeyRange.only(bookId)),
      transformEntry
    );
  }


  function archiveOrphanedEntries(existingBookIds) {
    if (!Array.isArray(existingBookIds)) {
      return Promise.reject(new Error("قائمة الكتب الحالية غير صحيحة."));
    }
    const currentBookIds = new Set(existingBookIds.map(String));
    const archivedAt = new Date().toISOString();

    return updateMatchingEntries(
      store => store.openCursor(),
      entry => entry.isArchived || currentBookIds.has(String(entry.bookId))
        ? null
        : { ...entry, isArchived: true, archivedBookTitle: "كتاب محذوف سابقًا", archivedAt }
    );
  }


  function archiveEntriesByBook(bookId, bookTitle) {
    const archivedBookTitle = typeof bookTitle === "string" && bookTitle.trim()
      ? bookTitle.trim().slice(0, 200)
      : "كتاب محذوف";
    const archivedAt = new Date().toISOString();

    return updateEntriesByBook(bookId, entry => entry.isArchived
      ? null
      : { ...entry, isArchived: true, archivedBookTitle, archivedAt });
  }


  function restoreEntriesByBook(bookId) {
    return updateEntriesByBook(bookId, entry => {
      if (!entry.isArchived) return null;
      const restoredEntry = { ...entry };
      delete restoredEntry.isArchived;
      delete restoredEntry.archivedBookTitle;
      delete restoredEntry.archivedAt;
      return restoredEntry;
    });
  }


  // =========================================
  // 9. إتاحة الوظائف لبقية ملفات الموقع
  // =========================================

  window.RafiqStudyData = Object.freeze({

    saveEntry,
    getEntry,
    getEntriesByBook,
    getArchivedEntries,
    createArchiveBackup,
    importArchiveBackup,
    getLatestEntriesByBooks,
    deleteEntry,
    deleteEntriesByBook,
    archiveOrphanedEntries,
    archiveEntriesByBook,
    restoreEntriesByBook,

    entryTypes: ENTRY_TYPES

  });

})();
