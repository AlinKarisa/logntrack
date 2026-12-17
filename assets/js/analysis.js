/**
 * analysis.js
 * Modul analisis kompleksitas teoritis & eksperimental, kesimpulan otomatis
 * berbasis hasil benchmark aktual, export CSV, dan generator laporan akademik lengkap.
 */
(function (global) {
  'use strict';

  const THEORETICAL_COMPLEXITY = {
    iterative: {
      name: 'Binary Search Iteratif',
      bestCase: 'O(1)',
      averageCase: 'O(log n)',
      worstCase: 'O(log n)',
      auxiliarySpace: 'O(1)',
      spaceReason: 'Hanya memakai variabel lokal konstan (left, right, mid) dalam satu stack frame.',
    },
    recursive: {
      name: 'Binary Search Rekursif',
      bestCase: 'O(1)',
      averageCase: 'O(log n)',
      worstCase: 'O(log n)',
      auxiliarySpace: 'O(log n)',
      spaceReason: 'Setiap pemanggilan rekursif menambah frame baru pada call stack hingga kedalaman ⌊log₂(n)⌋ + 1.',
    },
  };

  function fmtMs(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '-';
    return Number(val).toFixed(6);
  }

  function getActiveLang(explicitLang) {
    if (explicitLang === 'en' || explicitLang === 'id') return explicitLang;
    if (global.BSA && global.BSA.I18n) return global.BSA.I18n.getLang();
    return 'id';
  }

  function keyLabelLang(key, lang) {
    if (lang === 'en') {
      return key === 'Distance' ? 'Delivery Distance (km)' : 'Delivery Time (minutes)';
    }
    return key === 'Distance' ? 'Jarak Pengiriman (km)' : 'Waktu Pengiriman (menit)';
  }

  function escapeCsvCell(val) {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Menganalisis hasil benchmark aktual dan menghasilkan ringkasan statistik
   * serta kesimpulan eksperimental berbasis data (bukan asumsi teori semata).
   *
   * @param {Object} benchmarkResults
   * @param {'median'|'mean'} [metricType='median']
   * @returns {Object|null}
   */
  function analyzeBenchmark(benchmarkResults, metricType, explicitLang) {
    if (!benchmarkResults || !benchmarkResults.scenarios) return null;

    const lang = getActiveLang(explicitLang);
    const isEn = lang === 'en';
    const loc = isEn ? 'en-US' : 'id-ID';
    const metric = metricType === 'mean' ? 'meanMs' : 'medianMs';
    const scenarioIds = ['best', 'average', 'worst'];
    const summaryByScenario = {};

    let totalIterWins = 0;
    let totalRecWins = 0;
    let totalTies = 0;
    let totalValidTests = 0;
    let allConsistent = true;
    let maxN = 0;

    for (const sc of scenarioIds) {
      const rows = (benchmarkResults.scenarios[sc] || []).filter((r) => !r.skipped);
      if (!rows.length) {
        summaryByScenario[sc] = null;
        continue;
      }

      let iterTimeSum = 0;
      let recTimeSum = 0;
      let iterWins = 0;
      let recWins = 0;
      let ties = 0;

      for (const r of rows) {
        totalValidTests++;
        if (r.n > maxN) maxN = r.n;
        if (!r.consistent) allConsistent = false;

        const it = r.iterative ? r.iterative[metric] : null;
        const rc = r.recursive ? r.recursive[metric] : null;
        if (it !== null) iterTimeSum += it;
        if (rc !== null) recTimeSum += rc;

        if (it !== null && rc !== null) {
          const diffRatio = Math.abs(it - rc) / Math.max(it, rc, 1e-9);
          if (diffRatio < 0.02) {
            ties++;
            totalTies++;
          } else if (it < rc) {
            iterWins++;
            totalIterWins++;
          } else {
            recWins++;
            totalRecWins++;
          }
        }
      }

      const avgIterMs = rows.some((r) => r.iterative) ? iterTimeSum / rows.length : null;
      const avgRecMs = rows.some((r) => r.recursive) ? recTimeSum / rows.length : null;
      const lastRow = rows[rows.length - 1];
      const firstRow = rows[0];

      let fasterAlgo = isEn ? 'Single Mode' : 'Mode Tunggal';
      let diffPercent = 0;
      if (avgIterMs !== null && avgRecMs !== null) {
        fasterAlgo =
          Math.abs(avgIterMs - avgRecMs) / Math.max(avgIterMs, avgRecMs, 1e-9) < 0.02
            ? isEn ? 'Tied' : 'Setara'
            : avgIterMs < avgRecMs
              ? isEn ? 'Iterative' : 'Iteratif'
              : isEn ? 'Recursive' : 'Rekursif';
        diffPercent =
          avgIterMs > 0 && avgRecMs > 0
            ? Math.abs(((avgRecMs - avgIterMs) / Math.max(avgIterMs, avgRecMs)) * 100)
            : 0;
      }

      summaryByScenario[sc] = {
        testedCount: rows.length,
        avgIterMs,
        avgRecMs,
        iterWins,
        recWins,
        ties,
        fasterAlgo,
        diffPercent: Math.round(diffPercent * 100) / 100,
        minN: firstRow.n,
        maxN: lastRow.n,
        maxNIterMs: lastRow.iterative ? lastRow.iterative[metric] : null,
        maxNRecMs: lastRow.recursive ? lastRow.recursive[metric] : null,
        maxNComparisons: lastRow.iterative
          ? lastRow.iterative.comparisons
          : lastRow.recursive
            ? lastRow.recursive.comparisons
            : 0,
        maxNTheoretical: lastRow.theoreticalMaxComparisons,
      };
    }

    const worstSummary = summaryByScenario.worst;
    const avgSummary = summaryByScenario.average;
    const bestSummary = summaryByScenario.best;

    const mode = benchmarkResults.algorithmMode || 'both';
    let overallWinner = isEn ? 'Tied' : 'Setara';
    if (mode === 'iterative') {
      overallWinner = isEn ? 'Iterative Only Tested' : 'Hanya Iteratif Diuji';
    } else if (mode === 'recursive') {
      overallWinner = isEn ? 'Recursive Only Tested' : 'Hanya Rekursif Diuji';
    } else if (totalIterWins > totalRecWins) {
      overallWinner = isEn ? 'Iterative Binary Search' : 'Binary Search Iteratif';
    } else if (totalRecWins > totalIterWins) {
      overallWinner = isEn ? 'Recursive Binary Search' : 'Binary Search Rekursif';
    }

    const conclusionParagraphs = [];
    const keyName = keyLabelLang(benchmarkResults.key, lang);

    if (worstSummary) {
      conclusionParagraphs.push(
        isEn
          ? `In actual testing using key ${keyName} up to input size n = ${worstSummary.maxN.toLocaleString(loc)} (${benchmarkResults.iterations} repetitions x ${benchmarkResults.samplesCount} batches per point), both algorithms produced indices and comparison counts that are ${allConsistent ? '100% consistent' : 'different'}. In the Worst Case (n = ${worstSummary.maxN.toLocaleString(loc)}), both required ${worstSummary.maxNComparisons} comparisons, matching the theoretical upper bound ⌊log₂(${worstSummary.maxN.toLocaleString(loc)})⌋ + 1 = ${worstSummary.maxNTheoretical}.`
          : `Pada pengujian aktual menggunakan kunci ${keyName} hingga ukuran input n = ${worstSummary.maxN.toLocaleString(loc)} (${benchmarkResults.iterations} pengulangan x ${benchmarkResults.samplesCount} kelompok uji per titik), kedua algoritma menghasilkan indeks dan jumlah perbandingan yang ${allConsistent ? '100% konsisten' : 'memiliki perbedaan'}. Pada Kasus Terburuk (n = ${worstSummary.maxN.toLocaleString(loc)}), keduanya memerlukan tepat ${worstSummary.maxNComparisons} perbandingan, sesuai batas teoritis ⌊log₂(${worstSummary.maxN.toLocaleString(loc)})⌋ + 1 = ${worstSummary.maxNTheoretical}.`
      );
    }

    if (mode === 'both') {
      if (totalIterWins > totalRecWins) {
        const worstDiff = worstSummary ? `${worstSummary.diffPercent}%` : '';
        conclusionParagraphs.push(
          isEn
            ? `Based on measured execution time (${metricType === 'mean' ? 'mean' : 'median'}), Iterative Binary Search was faster on ${totalIterWins} of ${totalValidTests} test points (Recursive won on ${totalRecWins}, tied on ${totalTies})${worstDiff ? `, with an average difference of about ${worstDiff} in the Worst Case` : ''}. This aligns with recursive function-call overhead and O(log n) call-stack allocation compared to an O(1) while loop.`
            : `Berdasarkan pengukuran waktu eksekusi (${metricType === 'mean' ? 'rata-rata' : 'median'}), Binary Search Iteratif lebih cepat pada ${totalIterWins} dari ${totalValidTests} titik uji (Rekursif unggul pada ${totalRecWins} titik, setara pada ${totalTies} titik)${worstDiff ? `, dengan selisih rata-rata sekitar ${worstDiff} pada Kasus Terburuk` : ''}. Hal ini sejalan dengan beban pemanggilan fungsi dan alokasi tumpukan panggilan O(log n) pada versi rekursif dibandingkan perulangan while O(1) pada versi iteratif.`
        );
      } else if (totalRecWins > totalIterWins) {
        conclusionParagraphs.push(
          isEn
            ? `Based on measured execution time (${metricType === 'mean' ? 'mean' : 'median'}), Recursive Binary Search was faster on ${totalRecWins} of ${totalValidTests} test points (Iterative won on ${totalIterWins}, tied on ${totalTies}). Modern JavaScript JIT compiler optimizations can cause this, though the iterative version remains more memory-efficient (O(1) vs O(log n)).`
            : `Berdasarkan pengukuran waktu eksekusi (${metricType === 'mean' ? 'rata-rata' : 'median'}), Binary Search Rekursif tercatat lebih cepat pada ${totalRecWins} dari ${totalValidTests} titik uji (Iteratif unggul pada ${totalIterWins} titik, setara pada ${totalTies} titik). Kondisi ini dapat terjadi pada mesin JavaScript modern karena optimasi kompilator JIT, meskipun dari sisi ruang memori tambahan versi iteratif tetap lebih hemat (O(1) dibanding O(log n)).`
        );
      } else {
        conclusionParagraphs.push(
          isEn
            ? `Based on measured execution time (${metricType === 'mean' ? 'mean' : 'median'}), both algorithms showed nearly identical timing performance (Iterative ${totalIterWins}, Recursive ${totalRecWins}, tied ${totalTies}). Since both share O(log n) time complexity, O(1) vs O(log n) auxiliary space becomes the main architectural differentiator.`
            : `Berdasarkan pengukuran waktu eksekusi (${metricType === 'mean' ? 'rata-rata' : 'median'}), kedua algoritma menunjukkan performa waktu yang sangat berdekatan (Iteratif unggul pada ${totalIterWins} titik, Rekursif pada ${totalRecWins} titik, setara pada ${totalTies} titik). Karena keduanya memiliki kelas kompleksitas waktu yang sama yaitu O(log n), efisiensi ruang memori (O(1) pada Iteratif dibanding O(log n) pada Rekursif) menjadi pembeda utama.`
        );
      }
    }

    if (bestSummary && avgSummary && worstSummary) {
      conclusionParagraphs.push(
        isEn
          ? `Cross-scenario comparison shows Best Case stays constant at ${bestSummary.maxNComparisons} comparison (O(1)) across all input sizes, Average Case grows sub-linearly (also influenced by duplicate key density in the real dataset), and Worst Case scales logarithmically following ⌊log₂(n)⌋ + 1.`
          : `Perbandingan antar skenario menunjukkan bahwa Kasus Terbaik tetap konstan pada ${bestSummary.maxNComparisons} perbandingan (O(1)) untuk seluruh ukuran input, Kasus Rata-rata tumbuh sangat lambat (turut dipengaruhi tingkat duplikasi nilai kunci pada dataset asli), sedangkan Kasus Terburuk tumbuh secara logaritmik mengikuti ⌊log₂(n)⌋ + 1.`
      );
    }

    const worstRowsValid = (benchmarkResults.scenarios.worst || []).filter((r) => !r.skipped);
    const matchesLogNExact =
      worstRowsValid.length > 0 &&
      worstRowsValid.every((r) => {
        const itOk = !r.iterative || r.iterative.comparisons <= r.theoreticalMaxComparisons;
        const rcOk = !r.recursive || r.recursive.comparisons <= r.theoreticalMaxComparisons;
        const parityOk =
          !r.iterative || !r.recursive || r.iterative.comparisons === r.recursive.comparisons;
        return itOk && rcOk && parityOk;
      });

    const theoryAlignmentText = worstSummary
      ? matchesLogNExact
        ? isEn
          ? `ALIGNED WITH O(log n) THEORY: Across all ${worstRowsValid.length} Worst Case input sizes (up to n = ${worstSummary.maxN.toLocaleString(loc)}), actual comparison counts of both algorithms satisfied ⌊log₂(n)⌋ + 1 (maximum ${worstSummary.maxNComparisons} comparisons at n = ${worstSummary.maxN.toLocaleString(loc)}). Operation growth is logarithmic, not linear.`
          : `SESUAI TEORI O(log n): Pada seluruh ${worstRowsValid.length} ukuran input Kasus Terburuk (hingga n = ${worstSummary.maxN.toLocaleString(loc)}), jumlah operasi perbandingan aktual kedua algoritma selalu memenuhi batas teoritis ⌊log₂(n)⌋ + 1 (maksimum ${worstSummary.maxNComparisons} perbandingan pada n = ${worstSummary.maxN.toLocaleString(loc)}). Pertumbuhan operasi bersifat logaritmik, bukan linear.`
        : isEn
          ? `Deviation from ⌊log₂(n)⌋ + 1 detected; please verify data sorting consistency.`
          : `Terdapat penyimpangan terhadap batas teoritis ⌊log₂(n)⌋ + 1; periksa konsistensi pengurutan data.`
      : isEn
        ? 'Insufficient data to verify theory.'
        : 'Belum cukup data untuk verifikasi teori.';

    return {
      metricType: metricType === 'mean' ? 'mean' : 'median',
      key: benchmarkResults.key,
      maxN,
      totalValidTests,
      totalIterWins,
      totalRecWins,
      totalTies,
      allConsistent,
      matchesLogNExact,
      theoryAlignmentText,
      overallWinner,
      summaryByScenario,
      conclusionParagraphs,
    };
  }

  /**
   * Membangun string CSV dari hasil benchmark lengkap (Best, Average, Worst Case).
   * @param {Object} benchmarkResults
   * @returns {string}
   */
  function buildBenchmarkCSV(benchmarkResults, explicitLang) {
    if (!benchmarkResults || !benchmarkResults.scenarios) return '';
    const isEn = getActiveLang(explicitLang) === 'en';

    const headers = isEn
      ? [
          'Search_Key',
          'Scenario',
          'Input_Size_n',
          'Iterative_Median_ms',
          'Iterative_Mean_ms',
          'Recursive_Median_ms',
          'Recursive_Mean_ms',
          'Iterative_Comparisons',
          'Recursive_Comparisons',
          'Recursive_Stack_Depth',
          'Theoretical_Log2N_Plus_1',
          'Iterations_Per_Point',
          'Status',
        ]
      : [
          'Key_Pencarian',
          'Skenario',
          'Ukuran_Input_n',
          'Iteratif_Median_ms',
          'Iteratif_Mean_ms',
          'Rekursif_Median_ms',
          'Rekursif_Mean_ms',
          'Perbandingan_Iteratif',
          'Perbandingan_Rekursif',
          'Kedalaman_Stack_Rekursif',
          'Batas_Teoritis_Log2N_Plus_1',
          'Iterasi_Per_Titik',
          'Status',
        ];

    const lines = [headers.join(',')];
    const scenarioLabels = isEn
      ? { best: 'Best Case', average: 'Average Case', worst: 'Worst Case' }
      : { best: 'Kasus Terbaik', average: 'Kasus Rata-rata', worst: 'Kasus Terburuk' };

    for (const sc of ['best', 'average', 'worst']) {
      const rows = benchmarkResults.scenarios[sc] || [];
      for (const r of rows) {
        const line = [
          benchmarkResults.key,
          scenarioLabels[sc],
          r.n,
          r.skipped || !r.iterative ? '' : fmtMs(r.iterative.medianMs),
          r.skipped || !r.iterative ? '' : fmtMs(r.iterative.meanMs),
          r.skipped || !r.recursive ? '' : fmtMs(r.recursive.medianMs),
          r.skipped || !r.recursive ? '' : fmtMs(r.recursive.meanMs),
          r.skipped || !r.iterative ? '' : r.iterative.comparisons,
          r.skipped || !r.recursive ? '' : r.recursive.comparisons,
          r.skipped || !r.recursive ? '' : r.recursive.maxDepth,
          r.theoreticalMaxComparisons,
          r.iterations,
          r.status,
        ].map(escapeCsvCell);
        lines.push(line.join(','));
      }
    }

    return lines.join('\n');
  }

  /**
   * Memicu unduhan file CSV hasil benchmark di browser.
   */
  function downloadBenchmarkCSV(benchmarkResults) {
    const csv = buildBenchmarkCSV(benchmarkResults);
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    link.href = url;
    link.download = `benchmark-binary-search-${benchmarkResults.key.toLowerCase()}-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Membangun dokumen HTML lengkap (9 bagian wajib) untuk dicetak atau disimpan sebagai PDF.
   */
  function openPrintableReport(datasetStats, benchmarkResults, metricType, chartImages, explicitLang) {
    const lang = getActiveLang(explicitLang);
    const isEn = lang === 'en';
    const loc = isEn ? 'en-US' : 'id-ID';
    const analysis = analyzeBenchmark(benchmarkResults, metricType, lang);
    const metric = metricType === 'mean' ? 'meanMs' : 'medianMs';
    const K = (benchmarkResults && benchmarkResults.iterations) || 500;
    const metricWord = isEn
      ? metricType === 'mean' ? 'Mean' : 'Median'
      : metricType === 'mean' ? 'Rata-rata' : 'Median';
    const metricLabel = `${metricWord} (K=${K.toLocaleString(loc)}, ms)`;

    const renderScenarioTable = (scId, title) => {
      const rows = (benchmarkResults && benchmarkResults.scenarios[scId]) || [];
      const trs = rows
        .map((r) => {
          if (r.skipped) {
            return `<tr>
              <td>${r.n.toLocaleString(loc)}</td>
              <td colspan="4" style="text-align:center;color:#666059;">${r.status}</td>
              <td>${r.theoreticalMaxComparisons}</td>
              <td>${isEn ? 'Skipped' : 'Dilewati'}</td>
            </tr>`;
          }
          return `<tr>
            <td class="mono"><strong>${r.n.toLocaleString(loc)}</strong></td>
            <td class="mono">${r.iterative ? (r.iterative[metric] * K).toFixed(4) : '-'}</td>
            <td class="mono" style="color:#c2410c;font-weight:600;">${r.recursive ? (r.recursive[metric] * K).toFixed(4) : '-'}</td>
            <td class="mono">${r.iterative ? r.iterative.comparisons : '-'}</td>
            <td class="mono">${r.recursive ? r.recursive.comparisons : '-'}</td>
            <td class="mono">${r.theoreticalMaxComparisons}</td>
            <td>${r.status}</td>
          </tr>`;
        })
        .join('');

      return `
        <h4>${title}</h4>
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Input Size (n)' : 'Ukuran Input (n)'}</th>
              <th>${isEn ? 'Iterative' : 'Iteratif'} ${metricLabel}</th>
              <th>${isEn ? 'Recursive' : 'Rekursif'} ${metricLabel}</th>
              <th>${isEn ? 'Iterative Comparisons' : 'Perbandingan Iteratif'}</th>
              <th>${isEn ? 'Recursive Comparisons' : 'Perbandingan Rekursif'}</th>
              <th>⌊log₂(n)⌋ + 1</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${trs}</tbody>
        </table>
      `;
    };

    const imgs = chartImages || {};
    const bodyHtml = isEn
      ? `
  <h1>Algorithm Complexity Analysis Report: Iterative vs Recursive Binary Search</h1>
  <div class="meta">
    Application: <strong>Binary Search Analyzer</strong> |
    Dataset: <strong>${datasetStats ? datasetStats.sourceName : '-'}</strong> |
    Test Key: <strong>${benchmarkResults ? benchmarkResults.key : '-'}</strong> |
    Report Date: <strong>${new Date().toLocaleString(loc)}</strong>
  </div>

  <h2>1. Dataset Description</h2>
  <p>This study uses the <strong>Amazon Delivery Dataset</strong> (Kaggle: <code>sujalsuthar/amazon-delivery-dataset</code>) from the original CSV file <code>${datasetStats ? datasetStats.sourceName : 'amazon_delivery.csv'}</code>. The raw dataset contains <strong>${datasetStats ? datasetStats.rawCount.toLocaleString(loc) : '-'} rows</strong> and <strong>${datasetStats ? datasetStats.detectedColumns.length : '-'} columns</strong> (${datasetStats ? datasetStats.detectedColumns.join(', ') : '-'}).</p>
  <p>Because no direct distance column exists in the CSV, delivery distance (<code>Distance</code>) is computed mathematically from store coordinates (<code>Store_Latitude</code>, <code>Store_Longitude</code>) and drop coordinates (<code>Drop_Latitude</code>, <code>Drop_Longitude</code>) using the <strong>Haversine</strong> formula in kilometers.</p>

  <h2>2. Preprocessing Method</h2>
  <ul>
    <li>Raw records before preprocessing: <strong>${datasetStats ? datasetStats.rawCount.toLocaleString(loc) : '-'} rows</strong>.</li>
    <li>Removed rows with missing/invalid keys: <strong>${datasetStats ? datasetStats.reasons.missingOrInvalidKey.toLocaleString(loc) : 0} rows</strong>.</li>
    <li>Removed rows with placeholder (0, 0) coordinates: <strong>${datasetStats ? datasetStats.reasons.zeroCoordinates.toLocaleString(loc) : 0} rows</strong>.</li>
    <li>Removed local delivery distance anomalies &gt; 100 km: <strong>${datasetStats ? datasetStats.reasons.anomalousDistance.toLocaleString(loc) : 0} rows</strong>.</li>
    <li>Whitespace trimming and <code>N/A</code> normalization on non-key fields (<code>Agent_Rating</code>, <code>Order_Time</code>, <code>Weather</code>, <code>Traffic</code>): <strong>${datasetStats ? datasetStats.normalizedNonKeyRows.toLocaleString(loc) : 0} rows</strong>.</li>
    <li>Valid records after preprocessing: <strong>${datasetStats ? datasetStats.validCount.toLocaleString(loc) : '-'} rows</strong> (${datasetStats ? datasetStats.validPercentage : 0}%).</li>
  </ul>

  <h2>3. Algorithm Description</h2>
  <div class="grid-2">
    <div class="box">
      <strong>A. Iterative Binary Search</strong>
      <p>Uses a <code>while (left &lt;= right)</code> loop updating <code>left</code>, <code>right</code>, and <code>mid = Math.floor((left + right) / 2)</code> until the target is found or <code>left &gt; right</code> (returning <code>-1</code>).</p>
    </div>
    <div class="box">
      <strong>B. Recursive Binary Search</strong>
      <p>Uses recursive function calls with parameters <code>(arr, target, left, right, key)</code> and base case <code>if (left &gt; right) return -1</code>, narrowing to the left or right half each step.</p>
    </div>
  </div>

  <h2>4. Theoretical Complexity Analysis</h2>
  <table>
    <thead>
      <tr><th>Algorithm</th><th>Best Case</th><th>Average Case</th><th>Worst Case</th><th>Auxiliary Space</th></tr>
    </thead>
    <tbody>
      <tr><td>Iterative Binary Search</td><td>O(1)</td><td>O(log n)</td><td>O(log n)</td><td>O(1)</td></tr>
      <tr><td>Recursive Binary Search</td><td>O(1)</td><td>O(log n)</td><td>O(log n)</td><td>O(log n) (call stack)</td></tr>
    </tbody>
  </table>

  <h2>5. Testing Methodology</h2>
  <p>Benchmarks were executed using key <strong>${benchmarkResults ? benchmarkResults.key : '-'}</strong>. For each input size <em>n</em>, records were sliced and sorted ascending <strong>before</strong> starting <code>performance.now()</code> so sorting time is excluded. Each point ran <strong>${benchmarkResults ? benchmarkResults.iterations : '-'} repetitions</strong> x <strong>${benchmarkResults ? benchmarkResults.samplesCount : '-'} batches</strong> across Best, Average, and Worst cases.</p>

  <h2>6. Benchmark Results Table</h2>
  ${benchmarkResults ? renderScenarioTable('best', 'A. Best Case') + renderScenarioTable('average', 'B. Average Case') + renderScenarioTable('worst', 'C. Worst Case') : '<p>No benchmark results yet.</p>'}

  <h2>7. Comparison Charts</h2>
  ${imgs.runtime ? `<h4>Execution Time Comparison (ms)</h4><img class="chart-img" src="${imgs.runtime}" alt="Runtime Chart" />` : ''}
  ${imgs.comparison ? `<h4>Comparison Count vs Input Size</h4><img class="chart-img" src="${imgs.comparison}" alt="Comparison Chart" />` : ''}
  ${imgs.scenario ? `<h4>Cross-Scenario Comparison (Best, Average, Worst)</h4><img class="chart-img" src="${imgs.scenario}" alt="Scenario Chart" />` : ''}

  <h2>8. Experimental Analysis</h2>
  ${analysis ? analysis.conclusionParagraphs.map((p) => `<p>${p}</p>`).join('') : '<p>Run a benchmark first to view experimental analysis.</p>'}

  <h2>9. Conclusion</h2>
  <p>${analysis ? `Based on actual measurements for key <strong>${analysis.key}</strong>: <strong>${analysis.overallWinner}</strong> (${analysis.theoryAlignmentText}). With O(1) auxiliary space compared to O(log n) call stack overhead, the iterative approach is generally preferred for large-scale production datasets.` : 'Run a benchmark to generate an automated conclusion.'}</p>
`
      : `
  <h1>Laporan Analisis Kompleksitas Algoritma: Binary Search Iteratif vs Rekursif</h1>
  <div class="meta">
    Aplikasi: <strong>Binary Search Analyzer</strong> |
    Dataset: <strong>${datasetStats ? datasetStats.sourceName : '-'}</strong> |
    Key Pengujian: <strong>${benchmarkResults ? benchmarkResults.key : '-'}</strong> |
    Tanggal Laporan: <strong>${new Date().toLocaleString(loc)}</strong>
  </div>

  <h2>1. Deskripsi Dataset</h2>
  <p>Penelitian ini menggunakan <strong>Amazon Delivery Dataset</strong> (Kaggle: <code>sujalsuthar/amazon-delivery-dataset</code>) dari file CSV asli <code>${datasetStats ? datasetStats.sourceName : 'amazon_delivery.csv'}</code>. Dataset mentah terdiri dari <strong>${datasetStats ? datasetStats.rawCount.toLocaleString(loc) : '-'} baris</strong> dan <strong>${datasetStats ? datasetStats.detectedColumns.length : '-'} kolom</strong> (${datasetStats ? datasetStats.detectedColumns.join(', ') : '-'}).</p>
  <p>Karena dataset tidak memiliki kolom jarak langsung, jarak pengiriman (<code>Distance</code>) dihitung secara matematis dari koordinat toko (<code>Store_Latitude</code>, <code>Store_Longitude</code>) dan koordinat tujuan (<code>Drop_Latitude</code>, <code>Drop_Longitude</code>) menggunakan rumus <strong>Haversine</strong> dalam satuan kilometer.</p>

  <h2>2. Metode Preprocessing</h2>
  <ul>
    <li>Total data mentah sebelum preprocessing: <strong>${datasetStats ? datasetStats.rawCount.toLocaleString(loc) : '-'} baris</strong>.</li>
    <li>Penghapusan baris dengan key kosong/tidak valid: <strong>${datasetStats ? datasetStats.reasons.missingOrInvalidKey.toLocaleString(loc) : 0} baris</strong>.</li>
    <li>Penghapusan baris dengan koordinat placeholder (0, 0): <strong>${datasetStats ? datasetStats.reasons.zeroCoordinates.toLocaleString(loc) : 0} baris</strong>.</li>
    <li>Penghapusan anomali jarak pengiriman lokal &gt; 100 km (koordinat negatif/terbalik): <strong>${datasetStats ? datasetStats.reasons.anomalousDistance.toLocaleString(loc) : 0} baris</strong>.</li>
    <li>Normalisasi spasi berlebih dan pengisian nilai <code>N/A</code> pada atribut deskriptif non-key (<code>Agent_Rating</code>, <code>Order_Time</code>, <code>Weather</code>, <code>Traffic</code>): <strong>${datasetStats ? datasetStats.normalizedNonKeyRows.toLocaleString(loc) : 0} baris</strong>.</li>
    <li>Total data valid sesudah preprocessing: <strong>${datasetStats ? datasetStats.validCount.toLocaleString(loc) : '-'} baris</strong> (${datasetStats ? datasetStats.validPercentage : 0}%).</li>
    <li>Rentang <code>Delivery_Time</code>: ${datasetStats ? `${datasetStats.deliveryTimeRange.min} sampai ${datasetStats.deliveryTimeRange.max} menit (${datasetStats.deliveryTimeRange.uniqueCount} nilai unik)` : '-'}; Rentang <code>Distance</code>: ${datasetStats ? `${datasetStats.distanceRange.min} sampai ${datasetStats.distanceRange.max} km (${datasetStats.distanceRange.uniqueCount} nilai unik)` : '-'}.</li>
  </ul>

  <h2>3. Penjelasan Algoritma</h2>
  <div class="grid-2">
    <div class="box">
      <strong>A. Binary Search Iteratif</strong>
      <p>Menggunakan perulangan <code>while (left &lt;= right)</code> dengan variabel <code>left</code>, <code>right</code>, dan <code>mid = Math.floor((left + right) / 2)</code>. Pada setiap iterasi, ruang pencarian dibagi dua hingga target ditemukan atau <code>left &gt; right</code> (mengembalikan <code>-1</code>).</p>
    </div>
    <div class="box">
      <strong>B. Binary Search Rekursif</strong>
      <p>Menggunakan pemanggilan fungsi secara rekursif dengan parameter <code>(arr, target, left, right, key)</code> dan <em>base case</em> <code>if (left &gt; right) return -1</code>. Setiap langkah mempersempit batas pencarian ke setengah kiri atau setengah kanan.</p>
    </div>
  </div>
  <p>Kedua algoritma diimplementasikan tanpa fungsi pencarian bawaan JavaScript dan menggunakan aturan penanganan duplikasi yang identik (mengembalikan indeks <code>mid</code> pertama yang cocok) sehingga konsisten serta mempertahankan Best Case O(1).</p>

  <h2>4. Analisis Kompleksitas Teoritis</h2>
  <table>
    <thead>
      <tr>
        <th>Algoritma</th>
        <th>Best Case</th>
        <th>Average Case</th>
        <th>Worst Case</th>
        <th>Auxiliary Space</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Binary Search Iteratif</td>
        <td>O(1)</td>
        <td>O(log n)</td>
        <td>O(log n)</td>
        <td>O(1)</td>
      </tr>
      <tr>
        <td>Binary Search Rekursif</td>
        <td>O(1)</td>
        <td>O(log n)</td>
        <td>O(log n)</td>
        <td>O(log n) (call stack)</td>
      </tr>
    </tbody>
  </table>
  <p>Kedua algoritma memiliki kompleksitas waktu <strong>O(log n)</strong> karena pada setiap langkah perbandingan, ukuran ruang pencarian berkurang menjadi separuhnya ($n \\to n/2 \\to n/4 \\to \\dots \\to 1$), yang memenuhi relasi rekurensi $T(n) = T(n/2) + O(1)$ sehingga $T(n) = O(\\log n)$.</p>

  <h2>5. Metode Pengujian</h2>
  <p>Benchmark dijalankan menggunakan key <strong>${benchmarkResults ? benchmarkResults.key : '-'}</strong>. Untuk setiap ukuran input $n$, data di-slice dari data valid dan diurutkan <em>ascending</em> <strong>sebelum</strong> pengukuran dimulai sehingga waktu sorting tidak masuk ke dalam running time Binary Search. Pengukuran dilakukan menggunakan <code>performance.now()</code> sebanyak <strong>${benchmarkResults ? benchmarkResults.iterations : '-'} iterasi</strong> x <strong>${benchmarkResults ? benchmarkResults.samplesCount : '-'} batch</strong> (dengan <em>JIT warm-up</em> dan eksekusi <em>interleaved</em>) pada tiga skenario: Kasus Terbaik, Kasus Rata-rata, dan Kasus Terburuk.</p>

  <h2>6. Tabel Hasil Pengujian</h2>
  ${benchmarkResults ? renderScenarioTable('best', 'A. Kasus Terbaik') + renderScenarioTable('average', 'B. Kasus Rata-rata') + renderScenarioTable('worst', 'C. Kasus Terburuk') : '<p>Belum ada hasil pengujian.</p>'}

  <h2>7. Grafik Perbandingan</h2>
  ${imgs.runtime ? `<h4>Grafik Perbandingan Running Time (ms)</h4><img class="chart-img" src="${imgs.runtime}" alt="Grafik Running Time" />` : ''}
  ${imgs.comparison ? `<h4>Grafik Jumlah Perbandingan vs Ukuran Input</h4><img class="chart-img" src="${imgs.comparison}" alt="Grafik Jumlah Perbandingan" />` : ''}
  ${imgs.scenario ? `<h4>Grafik Perbandingan Lintas Skenario (Terbaik, Rata-rata, Terburuk)</h4><img class="chart-img" src="${imgs.scenario}" alt="Grafik Skenario" />` : ''}

  <h2>8. Analisis Hasil Eksperimen</h2>
  ${analysis ? analysis.conclusionParagraphs.map((p) => `<p>${p}</p>`).join('') : '<p>Jalankan benchmark terlebih dahulu untuk melihat analisis eksperimen aktual.</p>'}
  <p><strong>Faktor yang memengaruhi perbedaan running time aktual vs teori:</strong> overhead pemanggilan fungsi dan alokasi <em>call stack</em> pada rekursi, optimasi <em>Just-In-Time (JIT) compiler</em> pada mesin JavaScript browser, lokalitas cache CPU saat mengakses elemen array besar, serta jumlah nilai duplikat pada key pencarian.</p>

  <h2>9. Kesimpulan</h2>
  <p>${analysis ? `Berdasarkan data pengujian aktual pada key <strong>${analysis.key}</strong>, pemenang efisiensi waktu eksekusi secara keseluruhan adalah <strong>${analysis.overallWinner}</strong> (Iteratif unggul pada ${analysis.totalIterWins} titik, Rekursif pada ${analysis.totalRecWins} titik, setara pada ${analysis.totalTies} titik dari total ${analysis.totalValidTests} pengujian valid). Dari sisi kompleksitas ruang tambahan, <strong>Binary Search Iteratif</strong> lebih efisien dengan <strong>O(1)</strong> dibandingkan Rekursif <strong>O(log n)</strong>, sehingga untuk skala produksi maupun dataset besar pendekatan iteratif umumnya lebih direkomendasikan.` : 'Jalankan benchmark untuk menghasilkan kesimpulan otomatis.'}</p>
`;

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${isEn ? 'Complexity Analysis Report: Binary Search Analyzer' : 'Laporan Analisis Kompleksitas: Binary Search Analyzer'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700;800&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; color: #141414; background: #ffffff; line-height: 1.6; max-width: 960px; margin: 0 auto; padding: 32px; }
    code, .mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; font-size: 0.92em; }
    h1 { font-size: 24px; font-weight: 800; color: #141414; letter-spacing: -0.02em; margin-bottom: 6px; border-bottom: 3px solid #f96302; padding-bottom: 10px; }
    h2 { font-size: 17px; font-weight: 800; margin-top: 28px; color: #141414; border-bottom: 1px solid #e5e0d8; padding-bottom: 5px; }
    h4 { font-size: 14px; font-weight: 700; margin: 16px 0 6px; color: #c2410c; }
    .meta { color: #524d47; font-size: 13px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 12px; }
    th, td { border: 1px solid #e5e0d8; padding: 7px 9px; text-align: left; }
    th { background: #efece7; color: #141414; font-weight: 700; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .box { border: 1px solid #e5e0d8; border-radius: 10px; padding: 12px 14px; background: #f6f4f1; }
    .chart-img { display: block; width: 100%; max-height: 320px; object-fit: contain; border: 1px solid #e5e0d8; border-radius: 10px; margin: 8px 0 16px; background: #ffffff; padding: 8px; page-break-inside: avoid; }
    .print-btn { padding: 9px 18px; background: #141414; color: #ffffff; border: none; border-radius: 999px; cursor: pointer; font-weight: 700; font-family: inherit; }
    .print-btn:hover { background: #f96302; }
    @media print {
      body { padding: 12px; }
      .no-print { display: none; }
      h2 { page-break-after: avoid; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px; text-align:right;">
    <button class="print-btn" onclick="window.print()">${isEn ? 'Print / Save PDF' : 'Cetak / Simpan PDF'}</button>
  </div>
  ${bodyHtml}
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1024,height=768');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      alert(isEn ? 'Popup blocked by browser. Allow popups to print the report.' : 'Popup diblokir oleh browser. Izinkan popup untuk mencetak laporan.');
    }
  }

  const api = {
    THEORETICAL_COMPLEXITY,
    analyzeBenchmark,
    buildBenchmarkCSV,
    downloadBenchmarkCSV,
    openPrintableReport,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Analysis = api;
})(typeof window !== 'undefined' ? window : globalThis);
