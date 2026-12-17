/**
 * recursive.js
 * Implementasi murni Binary Search versi Rekursif.
 *
 * Ketentuan:
 * - Menggunakan pemanggilan fungsi secara rekursif.
 * - Menggunakan parameter array, target, left, dan right (serta key opsional).
 * - Memiliki base case ketika left > right (mengembalikan -1).
 * - Tidak menggunakan fungsi pencarian bawaan (find, indexOf, includes, dll.).
 * - Prasyarat: array sudah terurut secara ascending berdasarkan key.
 * - Penanganan duplikasi: mengembalikan indeks mid pertama yang cocok (identik
 *   dengan versi iteratif sehingga konsisten dan mempertahankan Best Case O(1)).
 */
(function (global) {
  'use strict';

  /**
   * Binary Search Rekursif murni (digunakan untuk pengukuran running time benchmark
   * agar bebas dari overhead alokasi objek tambahan).
   *
   * @param {Array<Object|number>} arr - Array data yang sudah terurut ascending.
   * @param {number} target - Nilai key yang dicari.
   * @param {number} left - Batas indeks kiri.
   * @param {number} right - Batas indeks kanan.
   * @param {string|null} [key=null] - Nama properti numerik pada objek (opsional jika array primitif).
   * @returns {number} Indeks elemen jika ditemukan, atau -1 jika tidak ditemukan.
   */
  function binarySearchRecursive(arr, target, left, right, key) {
    if (!Array.isArray(arr) || left > right) {
      return -1;
    }

    const mid = Math.floor((left + right) / 2);
    const midVal = key !== undefined && key !== null ? arr[mid][key] : arr[mid];

    if (midVal === target) {
      return mid;
    }

    if (midVal < target) {
      return binarySearchRecursive(arr, target, mid + 1, right, key);
    }

    return binarySearchRecursive(arr, target, left, mid - 1, key);
  }

  /**
   * Helper internal untuk Binary Search Rekursif dengan pencatatan jumlah
   * perbandingan dan kedalaman call stack.
   */
  function _recursiveWithMetrics(arr, target, left, right, key, useKey, stats, depth) {
    if (left > right) {
      return -1;
    }

    stats.calls++;
    if (depth > stats.maxDepth) {
      stats.maxDepth = depth;
    }

    const mid = Math.floor((left + right) / 2);
    const midVal = useKey ? arr[mid][key] : arr[mid];

    stats.comparisons++;
    if (midVal === target) {
      return mid;
    }

    if (midVal < target) {
      return _recursiveWithMetrics(arr, target, mid + 1, right, key, useKey, stats, depth + 1);
    }

    return _recursiveWithMetrics(arr, target, left, mid - 1, key, useKey, stats, depth + 1);
  }

  /**
   * Binary Search Rekursif dengan pencatatan jumlah perbandingan & kedalaman rekursi.
   *
   * @param {Array<Object|number>} arr - Array data yang sudah terurut ascending.
   * @param {number} target - Nilai key yang dicari.
   * @param {number} [left=0] - Batas indeks kiri.
   * @param {number} [right=arr.length - 1] - Batas indeks kanan.
   * @param {string|null} [key=null] - Nama properti numerik pada objek.
   * @returns {{ index: number, comparisons: number, calls: number, maxDepth: number }}
   */
  function binarySearchRecursiveWithMetrics(arr, target, left, right, key) {
    if (!Array.isArray(arr) || arr.length === 0) {
      return { index: -1, comparisons: 0, calls: 0, maxDepth: 0 };
    }

    const startLeft = typeof left === 'number' ? left : 0;
    const startRight = typeof right === 'number' ? right : arr.length - 1;
    const useKey = key !== undefined && key !== null;
    const stats = { comparisons: 0, calls: 0, maxDepth: 0 };

    const index = _recursiveWithMetrics(
      arr,
      target,
      startLeft,
      startRight,
      key,
      useKey,
      stats,
      1
    );

    return {
      index,
      comparisons: stats.comparisons,
      calls: stats.calls,
      maxDepth: stats.maxDepth,
    };
  }

  const api = {
    binarySearchRecursive,
    binarySearchRecursiveWithMetrics,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Recursive = api;
})(typeof window !== 'undefined' ? window : globalThis);
