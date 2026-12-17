/**
 * benchmark.js
 * Engine pengujian benchmark Binary Search Iteratif vs Rekursif.
 *
 * Prinsip validitas pengukuran:
 * - Ukuran input standar: 1, 10, 20, 50, 100, 500, 1.000, 2.000, 5.000, 10.000, 20.000, 40.000.
 * - Ukuran input > jumlah data valid akan dilewati (tidak dipaksakan).
 * - Data di-slice dari data valid dan diurutkan ascending SEBELUM timer dimulai
 *   (waktu sorting tidak pernah dimasukkan dalam running time Binary Search).
 * - Target pencarian identik untuk kedua algoritma pada ketiga skenario
 *   (Best Case, Average Case, Worst Case).
 * - Menggunakan performance.now(), warm-up JIT, interleaved sampling, dan
 *   penghitungan rata-rata (mean) serta median running time (ms).
 * - Bebas dari operasi DOM, console.log, atau alokasi objek di dalam loop pengukuran.
 */
(function (global) {
  'use strict';

  const DEFAULT_INPUT_SIZES = [
    1, 10, 20, 50, 100, 500, 1000, 2000, 5000, 10000, 20000, 40000,
  ];

  const SCENARIOS = [
    {
      id: 'best',
      label: 'Best Case',
      description: 'Target berada tepat pada posisi tengah (indeks mid awal), ditemukan dalam 1 perbandingan: O(1).',
    },
    {
      id: 'average',
      label: 'Average Case',
      description: 'Target tersebar pada berbagai posisi non-tengah dalam array terurut: O(log n).',
    },
    {
      id: 'worst',
      label: 'Worst Case',
      description: 'Target tidak ditemukan (di luar rentang data) sehingga menempuh langkah maksimum ⌊log₂(n)⌋ + 1: O(log n).',
    },
  ];

  function getModules() {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      return {
        Iterative: require('./iterative.js'),
        Recursive: require('./recursive.js'),
        Dataset: require('./dataset.js'),
      };
    }
    return {
      Iterative: global.BSA.Iterative,
      Recursive: global.BSA.Recursive,
      Dataset: global.BSA.Dataset,
    };
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function computeMean(values) {
    if (!values.length) return 0;
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i];
    return sum / values.length;
  }

  function computeMedian(values) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  /**
   * Membangun daftar target deterministik untuk sebuah sub-array terurut berukuran n.
   * Daftar target yang sama digunakan oleh Iteratif dan Rekursif agar adil.
   */
  function buildScenarioTargets(sortedSub, key, scenarioId) {
    const n = sortedSub.length;
    const initialMid = Math.floor((n - 1) / 2);

    if (scenarioId === 'best') {
      return [sortedSub[initialMid][key]];
    }

    if (scenarioId === 'worst') {
      // Target dijamin tidak ada di array terurut (lebih besar dari nilai maksimum)
      const maxVal = sortedSub[n - 1][key];
      return [maxVal + 1000];
    }

    // Average Case: pilih hingga 32 posisi merata di seluruh array (hindari exact initialMid bila n > 2)
    if (n === 1) {
      return [sortedSub[0][key]];
    }
    if (n === 2) {
      return [sortedSub[1][key]];
    }

    const targets = [];
    const sampleCount = Math.min(n - 1, 32);
    for (let i = 0; i < sampleCount; i++) {
      let idx = Math.floor(((i + 0.5) * n) / sampleCount);
      if (idx === initialMid) {
        idx = idx + 1 < n ? idx + 1 : idx - 1;
      }
      targets.push(sortedSub[idx][key]);
    }
    return targets;
  }

  /**
   * Mengukur satu skenario pada sub-array terurut berukuran n.
   */
  function measureScenario(sortedSub, key, scenarioId, iterations, samplesCount, algorithmMode) {
    const { Iterative, Recursive } = getModules();
    const mode = algorithmMode || 'both';
    const runIterEnabled = mode === 'both' || mode === 'iterative';
    const runRecEnabled = mode === 'both' || mode === 'recursive';
    const n = sortedSub.length;
    const targets = buildScenarioTargets(sortedSub, key, scenarioId);
    const tLen = targets.length;

    // 1. Verifikasi kebenaran & hitung rata-rata jumlah perbandingan (DI LUAR timer)
    let iterCompSum = 0;
    let recCompSum = 0;
    let recMaxDepthSum = 0;
    let consistent = true;

    for (let i = 0; i < tLen; i++) {
      const target = targets[i];
      const iterRes = runIterEnabled
        ? Iterative.binarySearchIterativeWithMetrics(sortedSub, target, key)
        : null;
      const recRes = runRecEnabled
        ? Recursive.binarySearchRecursiveWithMetrics(sortedSub, target, 0, n - 1, key)
        : null;

      if (iterRes) iterCompSum += iterRes.comparisons;
      if (recRes) {
        recCompSum += recRes.comparisons;
        recMaxDepthSum += recRes.maxDepth;
      }
      if (iterRes && recRes && (iterRes.index !== recRes.index || iterRes.comparisons !== recRes.comparisons)) {
        consistent = false;
      }
    }

    const iterComparisons = runIterEnabled ? Math.round((iterCompSum / tLen) * 100) / 100 : null;
    const recComparisons = runRecEnabled ? Math.round((recCompSum / tLen) * 100) / 100 : null;
    const recMaxDepth = runRecEnabled ? Math.round((recMaxDepthSum / tLen) * 100) / 100 : null;

    // 2. Warm-up singkat agar JIT compiler stabil sebelum pengukuran
    let sink = 0;
    const warmupOps = Math.min(iterations, 200);
    for (let w = 0; w < warmupOps; w++) {
      const target = targets[w % tLen];
      if (runIterEnabled) sink += Iterative.binarySearchIterative(sortedSub, target, key);
      if (runRecEnabled) sink += Recursive.binarySearchRecursive(sortedSub, target, 0, n - 1, key);
    }

    // 3. Pengukuran interleaved
    const innerMultiplier = Math.max(1, Math.ceil(2000 / iterations));
    const opsPerBatch = iterations * innerMultiplier;
    const iterPerCallSamples = [];
    const recPerCallSamples = [];

    for (let s = 0; s < samplesCount; s++) {
      const runIterFirst = s % 2 === 0;

      const runIter = () => {
        if (!runIterEnabled) return;
        const t0 = nowMs();
        for (let k = 0; k < opsPerBatch; k++) {
          sink += Iterative.binarySearchIterative(sortedSub, targets[k % tLen], key);
        }
        const t1 = nowMs();
        iterPerCallSamples.push((t1 - t0) / opsPerBatch);
      };

      const runRec = () => {
        if (!runRecEnabled) return;
        const t0 = nowMs();
        for (let k = 0; k < opsPerBatch; k++) {
          sink += Recursive.binarySearchRecursive(sortedSub, targets[k % tLen], 0, n - 1, key);
        }
        const t1 = nowMs();
        recPerCallSamples.push((t1 - t0) / opsPerBatch);
      };

      if (runIterFirst) {
        runIter();
        runRec();
      } else {
        runRec();
        runIter();
      }
    }

    if (sink === Number.MIN_SAFE_INTEGER) {
      throw new Error('Unreachable');
    }

    const statusKey =
      mode === 'both'
        ? consistent
          ? 'valid_consistent'
          : 'mismatch'
        : mode === 'iterative'
          ? 'valid_iter'
          : 'valid_rec';

    const statusText =
      mode === 'both'
        ? consistent
          ? 'Valid (Konsisten)'
          : 'Perbedaan Terdeteksi'
        : mode === 'iterative'
          ? 'Valid (Iteratif)'
          : 'Valid (Rekursif)';

    return {
      n,
      scenario: scenarioId,
      algorithmMode: mode,
      skipped: false,
      statusKey,
      status: statusText,
      consistent,
      iterations,
      samplesCount,
      opsPerBatch,
      iterative: runIterEnabled
        ? {
            meanMs: computeMean(iterPerCallSamples),
            medianMs: computeMedian(iterPerCallSamples),
            comparisons: iterComparisons,
          }
        : null,
      recursive: runRecEnabled
        ? {
            meanMs: computeMean(recPerCallSamples),
            medianMs: computeMedian(recPerCallSamples),
            comparisons: recComparisons,
            maxDepth: recMaxDepth,
          }
        : null,
      theoreticalMaxComparisons: Math.floor(Math.log2(n)) + 1,
    };
  }

  /**
   * Menjalankan benchmark lengkap (semua ukuran input x 3 skenario) secara asinkron
   * agar UI tetap responsif dengan callback progres di antara ukuran input
   * (tidak pernah di dalam loop pengukuran).
   *
   * @param {Array<Object>} validRecords - Data valid (belum harus terurut; akan di-slice & sort per n).
   * @param {Object} options
   * @param {'Delivery_Time'|'Distance'} [options.key='Delivery_Time']
   * @param {number} [options.iterations=500]
   * @param {number} [options.samplesCount=9]
   * @param {Array<number>} [options.inputSizes=DEFAULT_INPUT_SIZES]
   * @param {Function} [options.onProgress]
   * @returns {Promise<Object>}
   */
  async function runFullBenchmark(validRecords, options) {
    const { Dataset } = getModules();
    const opts = options || {};
    const key = opts.key || 'Delivery_Time';
    const algorithmMode = opts.algorithmMode || 'both';
    const iterations = Math.max(100, Math.min(5000, Number(opts.iterations) || 500));
    const samplesCount = Math.max(5, Math.min(21, Number(opts.samplesCount) || 9));
    const inputSizes = Array.isArray(opts.inputSizes) && opts.inputSizes.length
      ? opts.inputSizes
      : DEFAULT_INPUT_SIZES;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

    const totalValid = validRecords.length;
    const startedAt = new Date().toISOString();
    const scenariosResult = {
      best: [],
      average: [],
      worst: [],
    };

    const totalSteps = inputSizes.length;

    // Global JIT warm-up (di luar timer) agar n kecil (n=1, n=10) tidak terkena cold-start JIT
    if (totalValid > 0) {
      const { Iterative, Recursive } = getModules();
      const warmSlice = Dataset.sortRecords(validRecords.slice(0, Math.min(totalValid, 1000)), key);
      const warmTarget = warmSlice[Math.floor(warmSlice.length / 2)][key];
      let warmSink = 0;
      for (let w = 0; w < 5000; w++) {
        warmSink += Iterative.binarySearchIterative(warmSlice, warmTarget, key);
        warmSink += Recursive.binarySearchRecursive(warmSlice, warmTarget, 0, warmSlice.length - 1, key);
      }
      if (warmSink === Number.MIN_SAFE_INTEGER) {
        throw new Error('Unreachable');
      }
    }

    for (let i = 0; i < inputSizes.length; i++) {
      const n = inputSizes[i];

      if (onProgress) {
        const i18n = global.BSA && global.BSA.I18n;
        const loc = i18n ? i18n.getLocale() : 'id-ID';
        const msg = i18n
          ? n > totalValid
            ? i18n.t('bench.progressSkip', {
                n: n.toLocaleString(loc),
                total: totalValid.toLocaleString(loc),
              })
            : i18n.t('bench.progressTest', { n: n.toLocaleString(loc) })
          : n > totalValid
            ? `Melewati n = ${n.toLocaleString('id-ID')} (melebihi ${totalValid.toLocaleString('id-ID')} data valid)...`
            : `Menguji n = ${n.toLocaleString('id-ID')} pada Kasus Terbaik, Rata-rata, & Terburuk...`;

        onProgress({
          step: i + 1,
          totalSteps,
          currentSize: n,
          percent: Math.round((i / totalSteps) * 100),
          message: msg,
        });
      }

      // Beri jeda 1 tick ke event loop UI SEBELUM timer benchmark dimulai
      await new Promise((resolve) => setTimeout(resolve, 0));

      if (n > totalValid) {
        for (const sc of SCENARIOS) {
          scenariosResult[sc.id].push({
            n,
            scenario: sc.id,
            skipped: true,
            statusKey: 'skipped',
            status: `Dilewati (n > ${totalValid.toLocaleString('id-ID')} data valid)`,
            consistent: true,
            iterations,
            samplesCount,
            iterative: null,
            recursive: null,
            theoreticalMaxComparisons: Math.floor(Math.log2(n)) + 1,
          });
        }
        continue;
      }

      // Slice data valid asli berukuran n, lalu urutkan ascending SEBELUM pengukuran
      const subset = validRecords.slice(0, n);
      const sortedSub = Dataset.sortRecords(subset, key);

      for (const sc of SCENARIOS) {
        const res = measureScenario(sortedSub, key, sc.id, iterations, samplesCount, algorithmMode);
        scenariosResult[sc.id].push(res);
      }
    }

    if (onProgress) {
      const i18n = global.BSA && global.BSA.I18n;
      onProgress({
        step: totalSteps,
        totalSteps,
        currentSize: inputSizes[inputSizes.length - 1],
        percent: 100,
        message: i18n ? i18n.t('bench.progressDone') : 'Benchmark selesai!',
      });
    }

    return {
      key,
      algorithmMode,
      iterations,
      samplesCount,
      totalValidData: totalValid,
      inputSizes: inputSizes.slice(),
      startedAt,
      finishedAt: new Date().toISOString(),
      scenarios: scenariosResult,
    };
  }

  const api = {
    DEFAULT_INPUT_SIZES,
    SCENARIOS,
    buildScenarioTargets,
    measureScenario,
    runFullBenchmark,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Benchmark = api;
})(typeof window !== 'undefined' ? window : globalThis);
