/**
 * charts.js
 * Modul visualisasi grafik menggunakan Chart.js berbasis data pengujian aktual.
 * Palet Sunlit Swiss-Logistics: Charcoal (#141414) untuk Iteratif, Logistics Orange (#F96302) untuk Rekursif.
 */
(function (global) {
  'use strict';

  const instances = {};

  const PALETTE = {
    iterLine: '#141414',
    iterFill: 'rgba(20, 20, 20, 0.08)',
    recLine: '#f96302',
    recFill: 'rgba(249, 99, 2, 0.10)',
    theoryLine: '#78716c',
    bestColor: '#047857',
    avgColor: '#141414',
    worstColor: '#f96302',
    grid: 'rgba(20, 20, 20, 0.07)',
    tick: '#524d47',
    titleText: '#141414',
    legend: '#141414',
    tooltipBg: '#141414',
    tooltipBorder: '#44403c',
  };

  function destroyChart(id) {
    if (instances[id]) {
      instances[id].destroy();
      delete instances[id];
    }
  }

  function destroyAll() {
    Object.keys(instances).forEach((id) => destroyChart(id));
  }

  function baseOptions(xTitle, yTitle, yFormatter, beginAtZero) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: PALETTE.legend,
            usePointStyle: true,
            boxWidth: 8,
            padding: 16,
            font: { family: "'DM Sans', system-ui, sans-serif", size: 12, weight: '600' },
          },
        },
        tooltip: {
          backgroundColor: PALETTE.tooltipBg,
          borderColor: PALETTE.tooltipBorder,
          borderWidth: 1,
          titleColor: '#ffffff',
          bodyColor: '#e7e5e4',
          padding: 12,
          cornerRadius: 8,
          callbacks: yFormatter ? { label: yFormatter } : {},
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: xTitle,
            color: PALETTE.titleText,
            font: { family: "'DM Sans', system-ui, sans-serif", size: 12, weight: '700' },
          },
          ticks: { color: PALETTE.tick, font: { size: 11 } },
          grid: { color: PALETTE.grid },
        },
        y: {
          beginAtZero: Boolean(beginAtZero),
          grace: '15%',
          title: {
            display: true,
            text: yTitle,
            color: PALETTE.titleText,
            font: { family: "'DM Sans', system-ui, sans-serif", size: 12, weight: '700' },
          },
          ticks: {
            color: PALETTE.tick,
            font: { size: 11 },
            maxTicksLimit: 7,
          },
          grid: { color: PALETTE.grid },
        },
      },
    };
  }

  function tr(key, params, fallback) {
    const i18n = global.BSA && global.BSA.I18n;
    return i18n ? i18n.t(key, params) : fallback;
  }

  function loc() {
    const i18n = global.BSA && global.BSA.I18n;
    return i18n ? i18n.getLocale() : 'id-ID';
  }

  function formatMs(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '-';
    return `${Number(val).toFixed(4)} ms`;
  }

  function scenarioTitle(scenarioId) {
    if (scenarioId === 'best') return tr('bench.tabBest', null, 'Kasus Terbaik');
    if (scenarioId === 'average') return tr('bench.tabAvg', null, 'Kasus Rata-rata');
    return tr('bench.tabWorst', null, 'Kasus Terburuk');
  }

  function renderRuntimeChart(canvasId, benchmarkResults, scenarioId, metricType) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined' || !benchmarkResults) return;

    destroyChart(canvasId);

    const metric = metricType === 'mean' ? 'meanMs' : 'medianMs';
    const K = benchmarkResults.iterations || 500;
    const rows = (benchmarkResults.scenarios[scenarioId] || []).filter((r) => !r.skipped);
    const locale = loc();
    const labels = rows.map((r) => `n = ${r.n.toLocaleString(locale)}`);
    const hasIter = rows.some((r) => r.iterative);
    const hasRec = rows.some((r) => r.recursive);
    const chartType = rows.length === 1 ? 'bar' : 'line';
    const datasets = [];

    if (hasIter) {
      datasets.push({
        label: `${tr('charts.iter', null, 'Iteratif')} (${scenarioTitle(scenarioId)})`,
        data: rows.map((r) => (r.iterative ? Number((r.iterative[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.iterLine,
        backgroundColor: chartType === 'bar' ? 'rgba(20, 20, 20, 0.85)' : PALETTE.iterFill,
        borderWidth: 2.5,
        pointRadius: 4.5,
        pointHoverRadius: 7,
        tension: 0.2,
        fill: chartType === 'line',
      });
    }
    if (hasRec) {
      datasets.push({
        label: `${tr('charts.rec', null, 'Rekursif')} (${scenarioTitle(scenarioId)})`,
        data: rows.map((r) => (r.recursive ? Number((r.recursive[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.recLine,
        backgroundColor: chartType === 'bar' ? 'rgba(249, 99, 2, 0.88)' : PALETTE.recFill,
        borderWidth: 2.5,
        pointRadius: 4.5,
        pointHoverRadius: 7,
        tension: 0.2,
        fill: chartType === 'line',
      });
    }

    const metricWord = metricType === 'mean'
      ? tr('charts.metricMean', null, 'Rata-rata')
      : tr('charts.metricMedian', null, 'Median');
    const perUnit = tr('charts.perTest', null, 'ms/uji');

    const opts = baseOptions(
      tr('charts.xAxisSizes', { count: rows.length }, `Ukuran Input (n) (${rows.length} titik)`),
      tr('charts.yAxisTime', { k: K.toLocaleString(locale), metric: metricWord }, `Total Waktu untuk K = ${K.toLocaleString(locale)} (${metricWord} ms)`),
      (ctx) => {
        const totalMs = ctx.parsed.y;
        const perCall = totalMs / K;
        return `${ctx.dataset.label}: ${formatMs(totalMs)} (${perCall.toFixed(6)} ${perUnit})`;
      },
      chartType === 'bar'
    );

    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: chartType,
      data: { labels, datasets },
      options: opts,
    });
  }

  function renderComparisonChart(canvasId, benchmarkResults, scenarioId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined' || !benchmarkResults) return;

    destroyChart(canvasId);

    const rows = (benchmarkResults.scenarios[scenarioId] || []).filter((r) => !r.skipped);
    const locale = loc();
    const labels = rows.map((r) => `n = ${r.n.toLocaleString(locale)}`);
    const hasIter = rows.some((r) => r.iterative);
    const hasRec = rows.some((r) => r.recursive);
    const theoComp = rows.map((r) => r.theoreticalMaxComparisons);
    const chartType = rows.length === 1 ? 'bar' : 'line';
    const datasets = [];

    if (hasIter) {
      datasets.push({
        label: tr('charts.iterActual', null, 'Iteratif (Aktual)'),
        data: rows.map((r) => (r.iterative ? r.iterative.comparisons : null)),
        borderColor: PALETTE.iterLine,
        backgroundColor: chartType === 'bar' ? 'rgba(20, 20, 20, 0.85)' : PALETTE.iterLine,
        borderWidth: 2.5,
        pointRadius: 5,
        pointStyle: 'circle',
        tension: 0.15,
      });
    }
    if (hasRec) {
      datasets.push({
        label: tr('charts.recActual', null, 'Rekursif (Aktual)'),
        data: rows.map((r) => (r.recursive ? r.recursive.comparisons : null)),
        borderColor: PALETTE.recLine,
        backgroundColor: chartType === 'bar' ? 'rgba(249, 99, 2, 0.88)' : PALETTE.recLine,
        borderWidth: 2.2,
        borderDash: [4, 4],
        pointRadius: 4.5,
        pointStyle: 'rectRot',
        tension: 0.15,
      });
    }
    datasets.push({
      label: tr('charts.theoryBound', null, 'Batas Teoritis ⌊log₂(n)⌋ + 1'),
      data: theoComp,
      borderColor: PALETTE.theoryLine,
      backgroundColor: chartType === 'bar' ? 'rgba(120, 113, 108, 0.4)' : 'transparent',
      borderWidth: 1.8,
      borderDash: [6, 4],
      pointRadius: 3,
      tension: 0.15,
    });

    const opUnit = tr('charts.opUnit', null, 'operasi');
    const opts = baseOptions(
      tr('charts.xAxisSizes', { count: rows.length }, `Ukuran Input (n) (${rows.length} titik)`),
      tr('charts.yAxisComp', null, 'Jumlah Operasi Perbandingan'),
      (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} ${opUnit}`,
      true
    );

    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: chartType,
      data: { labels, datasets },
      options: opts,
    });
  }

  function renderScenarioChart(canvasId, benchmarkResults, metricType) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined' || !benchmarkResults) return;

    destroyChart(canvasId);

    const metric = metricType === 'mean' ? 'meanMs' : 'medianMs';
    const K = benchmarkResults.iterations || 500;
    const bestRows = (benchmarkResults.scenarios.best || []).filter((r) => !r.skipped);
    const avgRows = (benchmarkResults.scenarios.average || []).filter((r) => !r.skipped);
    const worstRows = (benchmarkResults.scenarios.worst || []).filter((r) => !r.skipped);

    const locale = loc();
    const labels = worstRows.map((r) => `n = ${r.n.toLocaleString(locale)}`);
    const hasIter = worstRows.some((r) => r.iterative);
    const hasRec = worstRows.some((r) => r.recursive);
    const chartType = worstRows.length === 1 ? 'bar' : 'line';
    const datasets = [];

    const lblBest = tr('bench.tabBest', null, 'Kasus Terbaik');
    const lblAvg = tr('bench.tabAvg', null, 'Kasus Rata-rata');
    const lblWorst = tr('bench.tabWorst', null, 'Kasus Terburuk');
    const lblIter = tr('charts.iter', null, 'Iteratif');
    const lblRec = tr('charts.rec', null, 'Rekursif');

    if (hasIter) {
      datasets.push({
        label: `${lblBest} (${lblIter})`,
        data: bestRows.map((r) => (r.iterative ? Number((r.iterative[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.bestColor,
        backgroundColor: 'rgba(4, 120, 87, 0.78)',
        borderWidth: 2,
        pointRadius: 3.5,
        tension: 0.2,
      });
    }
    if (hasRec) {
      datasets.push({
        label: `${lblBest} (${lblRec})`,
        data: bestRows.map((r) => (r.recursive ? Number((r.recursive[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.bestColor,
        backgroundColor: 'rgba(4, 120, 87, 0.42)',
        borderWidth: 2,
        borderDash: [5, 4],
        pointRadius: 3.5,
        tension: 0.2,
      });
    }
    if (hasIter) {
      datasets.push({
        label: `${lblAvg} (${lblIter})`,
        data: avgRows.map((r) => (r.iterative ? Number((r.iterative[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.avgColor,
        backgroundColor: 'rgba(20, 20, 20, 0.82)',
        borderWidth: 2,
        pointRadius: 3.5,
        tension: 0.2,
      });
    }
    if (hasRec) {
      datasets.push({
        label: `${lblAvg} (${lblRec})`,
        data: avgRows.map((r) => (r.recursive ? Number((r.recursive[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.avgColor,
        backgroundColor: 'rgba(20, 20, 20, 0.45)',
        borderWidth: 2,
        borderDash: [5, 4],
        pointRadius: 3.5,
        tension: 0.2,
      });
    }
    if (hasIter) {
      datasets.push({
        label: `${lblWorst} (${lblIter})`,
        data: worstRows.map((r) => (r.iterative ? Number((r.iterative[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.worstColor,
        backgroundColor: 'rgba(249, 99, 2, 0.88)',
        borderWidth: 2.5,
        pointRadius: 4,
        tension: 0.2,
      });
    }
    if (hasRec) {
      datasets.push({
        label: `${lblWorst} (${lblRec})`,
        data: worstRows.map((r) => (r.recursive ? Number((r.recursive[metric] * K).toFixed(5)) : null)),
        borderColor: PALETTE.worstColor,
        backgroundColor: 'rgba(249, 99, 2, 0.48)',
        borderWidth: 2.5,
        borderDash: [5, 4],
        pointRadius: 4,
        tension: 0.2,
      });
    }

    const metricWord = metricType === 'mean'
      ? tr('charts.metricMean', null, 'Rata-rata')
      : tr('charts.metricMedian', null, 'Median');
    const perUnit = tr('charts.perTest', null, 'ms/uji');

    const opts = baseOptions(
      tr('charts.xAxisSizes', { count: worstRows.length }, `Ukuran Input (n) (${worstRows.length} titik)`),
      tr('charts.yAxisTime', { k: K.toLocaleString(locale), metric: metricWord }, `Total Waktu untuk K = ${K.toLocaleString(locale)} (${metricWord} ms)`),
      (ctx) => {
        const totalMs = ctx.parsed.y;
        return `${ctx.dataset.label}: ${formatMs(totalMs)} (${(totalMs / K).toFixed(6)} ${perUnit})`;
      },
      chartType === 'bar'
    );

    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: chartType,
      data: { labels, datasets },
      options: opts,
    });
  }

  function renderAll(benchmarkResults, scenarioId, metricType) {
    renderRuntimeChart('runtimeChart', benchmarkResults, scenarioId, metricType);
    renderComparisonChart('comparisonChart', benchmarkResults, scenarioId);
    renderScenarioChart('scenarioChart', benchmarkResults, metricType);
  }

  function getChartImageDataUrl(canvasId) {
    const chart = instances[canvasId];
    if (!chart) return null;
    // Hentikan animasi yang mungkin masih berjalan lalu gambar sinkron sebelum ekspor PNG
    chart.stop();
    chart.update('none');
    return chart.toBase64Image('image/png', 1);
  }

  const api = {
    renderRuntimeChart,
    renderComparisonChart,
    renderScenarioChart,
    renderAll,
    destroyChart,
    destroyAll,
    getChartImageDataUrl,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Charts = api;
})(typeof window !== 'undefined' ? window : globalThis);
