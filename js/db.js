/*
 * Rafiq Al-Ilm
 * Shared local books database (IndexedDB).
 * Keeps the existing RafiqAlIlmDatabase/books store so saved books remain intact.
 */

(function () {
  "use strict";

  const DB_NAME = "RafiqAlIlmDatabase";
  const DB_VERSION = 1;
  const BOOKS_STORE = "books";

  function createBooksStore(db) {
    if (db.objectStoreNames.contains(BOOKS_STORE)) return;
    const store = db.createObjectStore(BOOKS_STORE, {
      keyPath: "id",
      autoIncrement: true
    });
    store.createIndex("name", "name", { unique: false });
    store.createIndex("status", "status", { unique: false });
    store.createIndex("addedAt", "addedAt", { unique: false });
  }

  function open() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("متصفحك لا يدعم قاعدة البيانات المحلية."));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = function (event) {
        createBooksStore(event.target.result);
      };
      request.onsuccess = function () {
        const db = request.result;
        if (!db.objectStoreNames.contains(BOOKS_STORE)) {
          const nextVersion = db.version + 1;
          db.close();
          const repair = indexedDB.open(DB_NAME, nextVersion);
          repair.onupgradeneeded = function (event) {
            createBooksStore(event.target.result);
          };
          repair.onsuccess = function () {
            repair.result.onversionchange = function () { repair.result.close(); };
            resolve(repair.result);
          };
          repair.onerror = function () {
            reject(repair.error || new Error("تعذر إصلاح قاعدة بيانات الكتب."));
          };
          repair.onblocked = function () {
            reject(new Error("قاعدة البيانات مشغولة في نافذة أخرى."));
          };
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

  async function runRequest(mode, createRequest) {
    const db = await open();
    return new Promise(function (resolve, reject) {
      let transaction;
      let result;
      let settled = false;
      const fail = function (error) {
        if (settled) return;
        settled = true;
        db.close();
        reject(error || new Error("تعذر تنفيذ عملية قاعدة البيانات."));
      };

      try {
        transaction = db.transaction(BOOKS_STORE, mode);
        const request = createRequest(transaction.objectStore(BOOKS_STORE));
        request.onsuccess = function () { result = request.result; };
        transaction.oncomplete = function () {
          if (settled) return;
          settled = true;
          db.close();
          resolve(result);
        };
        transaction.onerror = function () { fail(transaction.error || request.error); };
        transaction.onabort = function () { fail(transaction.error || request.error); };
      } catch (error) {
        fail(error);
      }
    });
  }

  function getAllBooks() {
    return runRequest("readonly", function (store) { return store.getAll(); });
  }

  function getBook(id) {
    const bookId = Number(id);
    if (!Number.isSafeInteger(bookId) || bookId <= 0) {
      return Promise.reject(new Error("رقم الكتاب غير صحيح."));
    }
    return runRequest("readonly", function (store) { return store.get(bookId); });
  }

  function addBook(book) {
    return runRequest("readwrite", function (store) { return store.add(book); });
  }

  function updateBook(book) {
    return runRequest("readwrite", function (store) { return store.put(book); });
  }

  async function deleteBook(id) {
    const bookId = Number(id);
    if (!Number.isSafeInteger(bookId) || bookId <= 0) {
      throw new Error("رقم الكتاب غير صحيح.");
    }
    await runRequest("readwrite", function (store) { return store.delete(bookId); });
    return true;
  }

  async function requestPersistence() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = await navigator.storage.persisted();
        if (!already) return await navigator.storage.persist();
        return true;
      }
    } catch (error) {
      console.warn("تعذر طلب التخزين الدائم:", error);
    }
    return false;
  }

  window.RafiqDB = Object.freeze({
    open: open,
    getAllBooks: getAllBooks,
    getBook: getBook,
    addBook: addBook,
    updateBook: updateBook,
    deleteBook: deleteBook,
    requestPersistence: requestPersistence,
    BOOKS_STORE: BOOKS_STORE
  });
})();
