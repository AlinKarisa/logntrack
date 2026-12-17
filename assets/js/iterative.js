/**
 * iterative.js
 * Implementasi murni Binary Search versi Iteratif.
 *
 * Ketentuan:
 * - Menggunakan perulangan while dengan variabel left, right, dan mid.
 * - Tidak menggunakan fungsi pencarian bawaan (find, indexOf, includes, dll.).
 * - Prasyarat: array sudah terurut secara ascending berdasarkan key.
 * - Mengembalikan indeks data yang ditemukan, atau -1 jika tidak ditemukan.
 * - Penanganan duplikasi: mengembalikan indeks mid pertama yang cocok (identik
 *   dengan versi rekursif sehingga konsisten dan mempertahankan Best Case O(1)).
 */
(function (global) {
  'use strict';

  /**
   * Binary Search Iteratif murni (digunakan untuk pengukuran running time benchmark
   * agar bebas dari overhead alokasi objek tambahan).
   *
   * @param {Array<Object|number>} arr - Array data yang sudah terurut ascending.
   * @param {number} target - Nilai key yang dicari.
   * @param {string|null} [key=null] - Nama properti numerik pada objek (opsional jika array primitif).
   * @returns {number} Indeks elemen jika ditemukan, atau -1 jika tidak ditemukan.
   */
  function binarySearchIterative(arr, target, key) {
    if (!Array.isArray(arr) || arr.length === 0) {
      return -1;
    }

    let left = 0;
    let right = arr.length - 1;
    const useKey = key !== undefined && key !== null;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const midVal = useKey ? arr[mid][key] : arr[mid];

      if (midVal === target) {
        return mid;
      }

      if (midVal < target) {
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    }

    return -1;
  }

  /**
   * Binary Search Iteratif dengan pencatatan jumlah perbandingan elemen.
   *
   * @param {Array<Object|number>} arr - Array data yang sudah terurut ascending.
   * @param {number} target - Nilai key yang dicari.
   * @param {string|null} [key=null] - Nama properti numerik pada objek.
   * @returns {{ index: number, comparisons: number, iterations: number }}
   */
  function binarySearchIterativeWithMetrics(arr, target, key) {
    if (!Array.isArray(arr) || arr.length === 0) {
      return { index: -1, comparisons: 0, iterations: 0 };
    }

    let left = 0;
    let right = arr.length - 1;
    let comparisons = 0;
    let iterations = 0;
    const useKey = key !== undefined && key !== null;

    while (left <= right) {
      iterations++;
      const mid = Math.floor((left + right) / 2);
      const midVal = useKey ? arr[mid][key] : arr[mid];

      comparisons++;
      if (midVal === target) {
        return { index: mid, comparisons, iterations };
      }

      if (midVal < target) {
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    }

    return { index: -1, comparisons, iterations };
  }

  const api = {
    binarySearchIterative,
    binarySearchIterativeWithMetrics,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Iterative = api;
})(typeof window !== 'undefined' ? window : globalThis);
