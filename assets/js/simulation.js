/**
 * simulation.js
 * Modul simulasi langkah-demi-langkah (step-by-step) Binary Search Iteratif dan Rekursif.
 *
 * Fitur:
 * - Merekam setiap langkah pencarian (left, right, mid, nilai elemen, keputusan,
 *   sisa ruang pencarian, serta call stack frame untuk versi rekursif).
 * - Pengukuran waktu eksekusi dilakukan terpisah pada fungsi murni (tanpa overhead
 *   perekaman langkah & DOM) agar hasil waktu tetap adil dan akurat.
 * - Menyediakan visualisasi 2 lapis:
 *   1) Search Space Halving Bar (rentang 0..n-1 menyusut setengah tiap langkah).
 *   2) Windowed Parcel Strip (kartu paket konkret di sekitar mid, left, right).
 * - Perbedaan visual yang jelas:
 *   - Iteratif (Aksen Orange): Loop State Register (while left <= right, O(1) space).
 *   - Rekursif (Aksen Turquoise): Live Call Stack Frames (tumpukan frame rekursi, O(log n) space).
 */
(function (global) {
  'use strict';

  function getCoreModules() {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      return {
        Iterative: require('./iterative.js'),
        Recursive: require('./recursive.js'),
      };
    }
    return {
      Iterative: global.BSA.Iterative,
      Recursive: global.BSA.Recursive,
    };
  }

  /**
   * Merekam seluruh langkah Binary Search Iteratif (while loop).
   * @param {Array<Object>} sortedArr
   * @param {number} target
   * @param {'Delivery_Time'|'Distance'} key
   * @returns {Object} Trace lengkap simulasi iteratif
   */
  function traceIterative(sortedArr, target, key) {
    const steps = [];
    const n = sortedArr.length;
    if (n === 0) {
      return { mode: 'iterative', found: false, foundIndex: -1, comparisons: 0, steps, n: 0, target, key };
    }

    let left = 0;
    let right = n - 1;
    let comparisons = 0;
    let foundIndex = -1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const midVal = sortedArr[mid][key];
      const activeRange = right - left + 1;
      const remainingPct = Math.round((activeRange / n) * 10000) / 100;
      comparisons++;

      let decision = '';
      let direction = 'match';
      let nextLeft = left;
      let nextRight = right;

      if (midVal === target) {
        decision = `Cocok! arr[${mid}].${key} (${midVal}) === target (${target}). Pencarian berhenti.`;
        direction = 'found';
        foundIndex = mid;
      } else if (midVal < target) {
        nextLeft = mid + 1;
        decision = `arr[${mid}].${key} (${midVal}) < target (${target}) → buang separuh kiri, geser left = ${nextLeft}.`;
        direction = 'right';
      } else {
        nextRight = mid - 1;
        decision = `arr[${mid}].${key} (${midVal}) > target (${target}) → buang separuh kanan, geser right = ${nextRight}.`;
        direction = 'left';
      }

      steps.push({
        stepNumber: comparisons,
        left,
        right,
        mid,
        midVal,
        midOrderId: sortedArr[mid].Order_ID,
        activeRange,
        remainingPct,
        decision,
        direction,
        nextLeft,
        nextRight,
        loopCondition: `while (${left} <= ${right}) → true`,
      });

      if (direction === 'found') break;
      left = nextLeft;
      right = nextRight;
    }

    return {
      mode: 'iterative',
      found: foundIndex !== -1,
      foundIndex,
      comparisons,
      maxDepth: 1,
      steps,
      n,
      target,
      key,
    };
  }

  /**
   * Merekam seluruh langkah Binary Search Rekursif beserta isi Call Stack pada tiap langkah.
   * @param {Array<Object>} sortedArr
   * @param {number} target
   * @param {'Delivery_Time'|'Distance'} key
   * @returns {Object} Trace lengkap simulasi rekursif
   */
  function traceRecursive(sortedArr, target, key) {
    const steps = [];
    const n = sortedArr.length;
    if (n === 0) {
      return { mode: 'recursive', found: false, foundIndex: -1, comparisons: 0, maxDepth: 0, steps, n: 0, target, key };
    }

    let comparisons = 0;
    let maxDepth = 0;

    function recurse(left, right, depth, stackSnapshot) {
      if (left > right) {
        return -1;
      }

      if (depth > maxDepth) maxDepth = depth;
      const mid = Math.floor((left + right) / 2);
      const midVal = sortedArr[mid][key];
      const activeRange = right - left + 1;
      const remainingPct = Math.round((activeRange / n) * 10000) / 100;
      comparisons++;

      const currentFrame = {
        depth,
        call: `binarySearchRec(arr, ${target}, ${left}, ${right})`,
        left,
        right,
        mid,
      };
      const nextStack = stackSnapshot.concat([currentFrame]);

      let decision = '';
      let direction = 'match';
      let nextLeft = left;
      let nextRight = right;

      if (midVal === target) {
        decision = `Base/Match! arr[${mid}].${key} (${midVal}) === target (${target}). Return indeks ${mid} ke caller.`;
        direction = 'found';
      } else if (midVal < target) {
        nextLeft = mid + 1;
        decision = `arr[${mid}].${key} (${midVal}) < target (${target}) → panggil rekursif kanan (${nextLeft}, ${right}).`;
        direction = 'right';
      } else {
        nextRight = mid - 1;
        decision = `arr[${mid}].${key} (${midVal}) > target (${target}) → panggil rekursif kiri (${left}, ${nextRight}).`;
        direction = 'left';
      }

      steps.push({
        stepNumber: comparisons,
        left,
        right,
        mid,
        midVal,
        midOrderId: sortedArr[mid].Order_ID,
        activeRange,
        remainingPct,
        decision,
        direction,
        nextLeft,
        nextRight,
        depth,
        callStack: nextStack,
      });

      if (direction === 'found') return mid;
      if (direction === 'right') return recurse(mid + 1, right, depth + 1, nextStack);
      return recurse(left, mid - 1, depth + 1, nextStack);
    }

    const foundIndex = recurse(0, n - 1, 1, []);

    return {
      mode: 'recursive',
      found: foundIndex !== -1,
      foundIndex,
      comparisons,
      maxDepth,
      steps,
      n,
      target,
      key,
    };
  }

  /**
   * Mengukur waktu eksekusi murni (di luar pencatatan trace) untuk simulasi
   * menggunakan fungsi murni dari iterative.js / recursive.js.
   */
  function measurePureExecutionMs(sortedArr, target, key, mode) {
    const { Iterative, Recursive } = getCoreModules();
    const reps = 500;
    const n = sortedArr.length;
    let sink = 0;

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (mode === 'iterative') {
      for (let i = 0; i < reps; i++) {
        sink += Iterative.binarySearchIterative(sortedArr, target, key);
      }
    } else {
      for (let i = 0; i < reps; i++) {
        sink += Recursive.binarySearchRecursive(sortedArr, target, 0, n - 1, key);
      }
    }
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (sink === Number.MIN_SAFE_INTEGER) throw new Error('Unreachable');

    return (t1 - t0) / reps;
  }

  /**
   * Menghasilkan jendela elemen konkret di sekitar `mid` (maksimal 11 kartu paket)
   * agar visualisasi array tetap informatif meski dataset memiliki 40.046 baris.
   */
  function buildVisualWindow(sortedArr, step, key, maxCards) {
    const n = sortedArr.length;
    const cap = maxCards || 11;
    if (n === 0 || !step) return [];

    // Jika n <= cap, tampilkan semua elemen 0..n-1
    if (n <= cap) {
      const items = [];
      for (let i = 0; i < n; i++) {
        items.push({
          index: i,
          value: sortedArr[i][key],
          orderId: sortedArr[i].Order_ID,
          isLeft: i === step.left,
          isRight: i === step.right,
          isMid: i === step.mid,
          isEliminated: i < step.left || i > step.right,
          isFound: i === step.mid && step.direction === 'found',
        });
      }
      return items;
    }

    // Jika n > cap, ambil jendela berpusat di step.mid (radius 5) + pastikan left & right terwakili
    const half = Math.floor(cap / 2);
    let start = Math.max(0, step.mid - half);
    let end = Math.min(n - 1, start + cap - 1);
    if (end - start + 1 < cap) {
      start = Math.max(0, end - cap + 1);
    }

    const indices = [];
    if (step.left < start) {
      indices.push({ type: 'item', index: step.left });
      indices.push({ type: 'ellipsis' });
      start = Math.min(step.mid, start + 2);
    }

    for (let i = start; i <= end; i++) {
      if (step.right > end && i >= end - 1 && i !== step.mid) continue;
      indices.push({ type: 'item', index: i });
    }

    if (step.right > end) {
      indices.push({ type: 'ellipsis' });
      indices.push({ type: 'item', index: step.right });
    }

    return indices.map((entry) => {
      if (entry.type === 'ellipsis') return { ellipsis: true };
      const i = entry.index;
      return {
        ellipsis: false,
        index: i,
        value: sortedArr[i][key],
        orderId: sortedArr[i].Order_ID,
        isLeft: i === step.left,
        isRight: i === step.right,
        isMid: i === step.mid,
        isEliminated: i < step.left || i > step.right,
        isFound: i === step.mid && step.direction === 'found',
      };
    });
  }

  /**
   * Menjalankan simulasi lengkap (trace + waktu eksekusi murni).
   */
  function runSimulation(sortedArr, target, key, mode) {
    const trace =
      mode === 'recursive'
        ? traceRecursive(sortedArr, target, key)
        : traceIterative(sortedArr, target, key);
    trace.executionTimeMs = measurePureExecutionMs(sortedArr, target, key, trace.mode);
    return trace;
  }

  const api = {
    traceIterative,
    traceRecursive,
    measurePureExecutionMs,
    buildVisualWindow,
    runSimulation,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Simulation = api;
})(typeof window !== 'undefined' ? window : globalThis);
