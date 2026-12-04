/*
 * Rafiq Al-Ilm
 * Shared books database (IndexedDB)
 *
 * أداة مساعدة لمساحة الدراسة لفتح قاعدة الكتب المحلية نفسها.
 * لا تنشئ قاعدة مختلفة عن RafiqAlIlmDatabase التي يستخدمها الموقع.
 */

(function () {
  "use strict";

  const DB_NAME = "RafiqAlIlmDatabase";
  const DB_VERSION = 1;
  const BOOKS_STORE = "books";

  // يفتح اتصالًا جديدًا في كل مرة؛ على المستدعي إغلاقه إن أراد.
  function open() {
    return new Promise(function (resolve, reject) {

      if (!window.indexedDB) {
        reject(new Error("متصفحك لا يدعم قاعدة البيانات المحلية."));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = function (event) {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(BOOKS_STORE)) {
          const store = db.createObjectStore(BOOKS_STORE, {
            keyPath: "id",
            autoIncrement: true
          });

          store.createIndex("name", "name", { unique: false });
          store.createIndex("status", "status", { unique: false });
          store.createIndex("addedAt", "addedAt", { unique: false });
        }
      };

      request.onsuccess = function () {
        const db = request.result;

        // حماية إضافية: لو وُجدت قاعدة قديمة بلا مخزن (من النسخة السابقة)
        if (!db.objectStoreNames.contains(BOOKS_STORE)) {
          const nextVersion = db.version + 1;
          db.close();

          const repair = indexedDB.open(DB_NAME, nextVersion);

          repair.onupgradeneeded = function (event) {
            const upgradeDb = event.target.result;

            if (!upgradeDb.objectStoreNames.contains(BOOKS_STORE)) {
              const store = upgradeDb.createObjectStore(BOOKS_STORE, {
                keyPath: "id",
                autoIncrement: true
              });

              store.createIndex("name", "name", { unique: false });
              store.createIndex("status", "status", { unique: false });
              store.createIndex("addedAt", "addedAt", { unique: false });
            }
          };

          repair.onsuccess = function () { resolve(repair.result); };
          repair.onerror = function () { reject(repair.error); };
          return;
        }

        db.onversionchange = function () { db.close(); };

        resolve(db);
      };

      request.onerror = function () {
        reject(request.error || new Error("تعذر فتح قاعدة بيانات الكتب."));
      };

      request.onblocked = function () {
        reject(new Error("قاعدة البيانات مشغولة في نافذة أخرى."));
      };
    });
  }

  // يطلب من المتصفح عدم حذف كتب المستخدم عند ضيق المساحة.
  async function requestPersistence() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = await navigator.storage.persisted();
        if (!already) {
          return await navigator.storage.persist();
        }
        return true;
      }
    } catch (error) {
      console.warn("تعذر طلب التخزين الدائم:", error);
    }
    return false;
  }

  window.RafiqDB = Object.freeze({
    open: open,
    requestPersistence: requestPersistence,
    BOOKS_STORE: BOOKS_STORE
  });

})();
