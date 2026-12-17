/**
 * app.js
 * Pengendali utama halaman tunggal (Single Page Dashboard) dengan dukungan dwibahasa (ID / EN).
 *
 * CARA MENGUBAH NAMA WEB:
 * Cukup ubah 3 properti pada objek APP_BRAND di bawah ini.
 */
(function (global) {
  'use strict';

  /* ========================================================================
     KONFIGURASI NAMA WEB (Ubah bagian ini kapan saja sesuai keinginan Anda)
     ======================================================================== */
  const APP_BRAND = {
    wordmark: 'logntrack',
    accentDot: '.',
    fullTitle: 'logntrack by Aldera Team',
  };

  const AppState = {
    validRecords: [],
    sortedRecords: [],
    datasetStats: null,
    datasetState: 'loading', // 'loading' | 'ready' | 'error'
    lastUploadManual: false,
    lastErrorMsg: '',
    activeKey: 'Delivery_Time',
    benchmarkResults: null,
    benchmarkRunCount: 0,
    activeScenario: 'worst',
    activeMetric: 'median',
    isBenchmarkRunning: false,
    explorer: {
      searchText: '',
      category: '',
      page: 1,
      pageSize: 10,
      filteredRecords: [],
    },
    sim: {
      activeArray: [],
      trace: null,
      currentStepIdx: 0,
      isPlaying: false,
      timerId: null,
    },
  };

  const $ = (id) => document.getElementById(id);
  const t = (key, params) => global.BSA.I18n.t(key, params);
  const loc = () => global.BSA.I18n.getLocale();

  function applyBrandConfig() {
    document.title = `${APP_BRAND.fullTitle}: ${t('pageTitleSuffix')}`;
    document.querySelectorAll('[data-brand-wordmark]').forEach((el) => {
      el.textContent = APP_BRAND.wordmark;
    });
    document.querySelectorAll('[data-brand-dot]').forEach((el) => {
      el.textContent = APP_BRAND.accentDot;
    });
    document.querySelectorAll('[data-brand-full]').forEach((el) => {
      el.textContent = APP_BRAND.fullTitle;
    });
  }

  function fmtInt(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '-';
    return Number(n).toLocaleString(loc());
  }

  function fmtMs(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '-';
    return `${Number(val).toFixed(6)} ms`;
  }

  function keyLabel(key) {
    return key === 'Distance' ? t('dataset.optDistFull') : t('dataset.optTimeFull');
  }

  function scenarioLabel(scId) {
    if (scId === 'best') return t('bench.tabBest');
    if (scId === 'average') return t('bench.tabAvg');
    return t('bench.tabWorst');
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLocalizedStepDecision(step, trace) {
    const val = trace.key === 'Distance' ? step.midVal.toFixed(2) : step.midVal;
    const isRec = trace.mode === 'recursive';
    if (step.direction === 'found') {
      return t(isRec ? 'sim.decFoundRec' : 'sim.decFoundIter', {
        mid: step.mid,
        key: trace.key,
        val,
        target: trace.target,
      });
    }
    if (step.direction === 'right') {
      return isRec
        ? t('sim.decRightRec', { mid: step.mid, key: trace.key, val, target: trace.target, left: step.nextLeft, right: step.right })
        : t('sim.decRightIter', { mid: step.mid, key: trace.key, val, target: trace.target, next: step.nextLeft });
    }
    return isRec
      ? t('sim.decLeftRec', { mid: step.mid, key: trace.key, val, target: trace.target, left: step.left, right: step.nextRight })
      : t('sim.decLeftIter', { mid: step.mid, key: trace.key, val, target: trace.target, next: step.nextRight });
  }

  function renderComplexityLadderLabels() {
    [1, 2, 3, 4, 6, 10, 16].forEach((n) => {
      const el = $(`ladderStep${n}`);
      if (el) el.textContent = t('comp.stepN', { n });
    });
  }

  function switchLanguage(lang) {
    global.BSA.I18n.setLang(lang);
    global.BSA.I18n.applyDomTranslations();
    applyBrandConfig();
    renderComplexityLadderLabels();

    if (AppState.datasetStats && AppState.datasetState === 'ready') {
      setDatasetStatus('ready', t('status.ready', { count: fmtInt(AppState.datasetStats.validCount) }));
      if (AppState.lastUploadManual) {
        showBanner(
          t('banner.manualLoaded', {
            name: escapeHtml(AppState.datasetStats.sourceName),
            valid: fmtInt(AppState.datasetStats.validCount),
            raw: fmtInt(AppState.datasetStats.rawCount),
          }),
          'success'
        );
      }
    } else if (AppState.datasetState === 'error') {
      setDatasetStatus('error', t('status.notLoaded'));
    } else {
      setDatasetStatus('loading', t('status.loadingCsv'));
    }

    renderOverviewKPIs();
    renderDatasetInfo();
    renderExplorerTable();
    updateSimulationHints();

    if (AppState.sim.trace && AppState.sim.trace.steps.length) {
      const isRec = AppState.sim.trace.mode === 'recursive';
      $('simModeBadge').textContent = t(isRec ? 'sim.modeRec' : 'sim.modeIter');
      $('simPlayPauseBtn').textContent = t(AppState.sim.isPlaying ? 'sim.btnPause' : 'sim.btnPlay');
      renderSimulationStep(AppState.sim.currentStepIdx);
      renderSimulationFinalPackage(AppState.sim.trace);
    } else {
      $('simStepCounter').textContent = t('sim.stepCounter', { cur: 0, total: 0 });
      $('simStepLog').innerHTML =
        `<div style="font-size:12.5px;color:var(--ink-muted);">${escapeHtml(t('sim.logEmpty'))}</div>`;
    }

    renderVisualizationAndResults();
  }

  /* ========================================================================
     Scroll-Spy Navigasi Bagian
     ======================================================================== */
  function initScrollSpy() {
    const links = Array.from(document.querySelectorAll('.nav-link'));
    const sections = links
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);

    const onScroll = () => {
      const scrollPos = window.scrollY + 130;
      let activeId = sections[0] ? sections[0].id : 'ringkasan';
      for (const sec of sections) {
        if (sec.offsetTop <= scrollPos) {
          activeId = sec.id;
        }
      }
      links.forEach((a) => {
        a.classList.toggle('active', a.getAttribute('href') === `#${activeId}`);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ========================================================================
     Status Dataset & Banner Umpan Balik
     ======================================================================== */
  function setDatasetStatus(state, text) {
    AppState.datasetState = state;
    const pill = $('datasetStatusPill');
    pill.classList.remove('ready', 'error');
    if (state === 'ready') pill.classList.add('ready');
    if (state === 'error') pill.classList.add('error');
    $('datasetStatusText').textContent = text;
  }

  function showBanner(html, variant) {
    const b = $('globalBanner');
    b.classList.remove('hidden', 'success', 'error');
    if (variant) b.classList.add(variant);
    $('globalBannerText').innerHTML = html;
  }

  function hideBanner() {
    $('globalBanner').classList.add('hidden');
  }

  function applyProcessedDataset(processed, isManualUpload) {
    AppState.validRecords = processed.records;
    AppState.datasetStats = processed.stats;
    AppState.lastUploadManual = Boolean(isManualUpload);

    setDatasetStatus('ready', t('status.ready', { count: fmtInt(processed.stats.validCount) }));

    if (isManualUpload) {
      showBanner(
        t('banner.manualLoaded', {
          name: escapeHtml(processed.stats.sourceName),
          valid: fmtInt(processed.stats.validCount),
          raw: fmtInt(processed.stats.rawCount),
        }),
        'success'
      );
    } else {
      hideBanner();
    }

    populateCategoryFilter();
    resetSimulationUI();
    resetBenchmarkState();
    setActiveKey(AppState.activeKey);
    renderDatasetInfo();
  }

  function setActiveKey(newKey) {
    AppState.activeKey = newKey === 'Distance' ? 'Distance' : 'Delivery_Time';

    $('heroKeySelect').value = AppState.activeKey;
    $('globalKeySelect').value = AppState.activeKey;
    $('simKeySelect').value = AppState.activeKey;
    $('benchKeySelect').value = AppState.activeKey;

    AppState.sortedRecords = AppState.validRecords.length
      ? global.BSA.Dataset.sortRecords(AppState.validRecords, AppState.activeKey)
      : [];

    renderOverviewKPIs();
    updateSimulationHints();
    AppState.explorer.page = 1;
    applyExplorerFilterAndRender();
  }

  async function initDefaultDataset() {
    setDatasetStatus('loading', t('status.loadingCsv'));
    try {
      const processed = await global.BSA.Dataset.loadCSVFromUrl('./data/amazon_delivery.csv');
      applyProcessedDataset(processed, false);
    } catch (err) {
      AppState.lastErrorMsg = err.message;
      setDatasetStatus('error', t('status.notLoaded'));
      showBanner(t('banner.autoLoadFail', { msg: escapeHtml(err.message) }), '');
    }
  }

  async function handleFileUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setDatasetStatus('loading', t('status.readingFile', { name: file.name }));
    try {
      const processed = await global.BSA.Dataset.parseUploadedFile(file);
      applyProcessedDataset(processed, true);
    } catch (err) {
      setDatasetStatus('error', t('status.csvError'));
      showBanner(t('banner.csvError', { msg: escapeHtml(err.message) }), 'error');
    } finally {
      event.target.value = '';
    }
  }

  /* ========================================================================
     A & B. RINGKASAN HERO & EKSPLORASI DATASET
     ======================================================================== */
  function renderOverviewKPIs() {
    const stats = AppState.datasetStats;
    if (stats) {
      $('kpiRawCount').textContent = fmtInt(stats.rawCount);
      $('kpiValidCount').textContent = fmtInt(stats.validCount);
      const maxSteps = stats.validCount > 0 ? Math.floor(Math.log2(stats.validCount)) + 1 : 0;
      $('kpiMaxSteps').textContent = t('hero.stepsUnit', { n: maxSteps });
      $('heroTargetInput').placeholder =
        AppState.activeKey === 'Distance' ? t('hero.placeholderDist') : t('hero.placeholderTime');
    }

    if (AppState.benchmarkResults) {
      const analysis = global.BSA.Analysis.analyzeBenchmark(
        AppState.benchmarkResults,
        AppState.activeMetric,
        global.BSA.I18n.getLang()
      );
      const worst = analysis.summaryByScenario.worst;
      $('kpiBenchStatus').textContent = t('hero.benchDone');
      $('kpiBenchMeta').textContent = t('hero.benchCountMeta', { count: fmtInt(AppState.benchmarkRunCount) });

      $('overviewSummaryBar').innerHTML = `
        <span>${t('hero.summaryDone', {
          key: escapeHtml(keyLabel(analysis.key)),
          winner: escapeHtml(analysis.overallWinner),
          maxN: fmtInt(worst ? worst.maxN : 0),
          iterMs: worst ? fmtMs(worst.maxNIterMs) : '-',
          recMs: worst ? fmtMs(worst.maxNRecMs) : '-',
          comp: worst ? worst.maxNComparisons : '-',
        })}</span>
        <a href="#hasil" class="btn btn-outline btn-sm">${escapeHtml(t('hero.summaryBtnDone'))}</a>
      `;
    } else {
      $('kpiBenchStatus').textContent = AppState.isBenchmarkRunning ? t('hero.benchRunning') : t('hero.benchReady');
      $('kpiBenchMeta').textContent = t('hero.benchCountMeta', { count: fmtInt(AppState.benchmarkRunCount) });
      const srcName = stats ? stats.sourceName : 'amazon_delivery.csv';
      $('overviewSummaryBar').innerHTML = `
        <span>${t('hero.summaryIdle', {
          file: escapeHtml(srcName),
          key: escapeHtml(keyLabel(AppState.activeKey)),
        })}</span>
        <a href="#pengujian" class="btn btn-outline btn-sm">${escapeHtml(t('hero.summaryBtnIdle'))}</a>
      `;
    }
  }

  function renderDatasetInfo() {
    const stats = AppState.datasetStats;
    if (!stats) return;

    $('dsFileName').textContent = stats.sourceName;
    $('dsRawCount').textContent = t('dataset.rowsUnit', { count: fmtInt(stats.rawCount) });
    $('dsValidCount').textContent = `${fmtInt(stats.validCount)} (${stats.validPercentage}%)`;
    $('dsDroppedCount').textContent = `${fmtInt(stats.droppedCount)}`;
    $('dsHaversineBadge').textContent = stats.distanceCalculatedViaHaversine
      ? t('dataset.haversineBadge')
      : t('dataset.directDistBadge');

    $('dsReasonsText').innerHTML = t('dataset.reasonsText', {
      zero: fmtInt(stats.reasons.zeroCoordinates),
      anom: fmtInt(stats.reasons.anomalousDistance),
      norm: fmtInt(stats.normalizedNonKeyRows),
    });
  }

  function populateCategoryFilter() {
    const select = $('expCategoryFilter');
    const current = select.value;
    const categories = Array.from(
      new Set(AppState.validRecords.map((r) => r.Category).filter((c) => c && c !== 'N/A'))
    ).sort();
    select.innerHTML = `<option value="" data-i18n="dataset.allCats">${escapeHtml(t('dataset.allCats'))}</option>`;
    for (const cat of categories) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    }
    select.value = current;
  }

  function applyExplorerFilterAndRender() {
    const q = AppState.explorer.searchText.trim().toLowerCase();
    const cat = AppState.explorer.category;

    if (!q && !cat) {
      AppState.explorer.filteredRecords = AppState.sortedRecords;
    } else {
      AppState.explorer.filteredRecords = AppState.sortedRecords.filter((r) => {
        if (cat && r.Category !== cat) return false;
        if (!q) return true;
        return (
          r.Order_ID.toLowerCase().includes(q) ||
          r.Category.toLowerCase().includes(q) ||
          r.Area.toLowerCase().includes(q) ||
          r.Weather.toLowerCase().includes(q) ||
          r.Traffic.toLowerCase().includes(q) ||
          r.Vehicle.toLowerCase().includes(q) ||
          String(r.Delivery_Time).includes(q) ||
          String(r.Distance).includes(q)
        );
      });
    }
    renderExplorerTable();
  }

  function renderExplorerTable() {
    const tbody = $('expTableBody');
    const records = AppState.explorer.filteredRecords;
    const total = records.length;
    const pageSize = AppState.explorer.pageSize;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    if (AppState.explorer.page > totalPages) AppState.explorer.page = totalPages;
    if (AppState.explorer.page < 1) AppState.explorer.page = 1;

    const startIdx = (AppState.explorer.page - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, total);

    if (total === 0) {
      tbody.innerHTML =
        `<tr><td colspan="10" style="text-align:center;color:var(--ink-secondary);padding:24px;">${escapeHtml(
          AppState.validRecords.length ? t('dataset.emptyRows') : t('dataset.loadingRows')
        )}</td></tr>`;
    } else {
      const html = [];
      for (let i = startIdx; i < endIdx; i++) {
        const r = records[i];
        html.push(`<tr>
          <td class="mono" style="color:var(--ink-muted);">#${fmtInt(i)}</td>
          <td class="mono">${escapeHtml(r.Order_ID)}</td>
          <td class="mono" style="${AppState.activeKey === 'Delivery_Time' ? 'color:var(--ink-primary);font-weight:700;' : ''}">${r.Delivery_Time}</td>
          <td class="mono" style="${AppState.activeKey === 'Distance' ? 'color:var(--orange-700);font-weight:700;' : ''}">${r.Distance.toFixed(2)}</td>
          <td>${escapeHtml(r.Category)}</td>
          <td>${escapeHtml(r.Area)}</td>
          <td>${escapeHtml(r.Traffic)}</td>
          <td>${escapeHtml(r.Weather)}</td>
          <td>${escapeHtml(r.Vehicle)}</td>
          <td class="mono">${r.Agent_Age ?? 'N/A'} / ${r.Agent_Rating ?? 'N/A'}</td>
        </tr>`);
      }
      tbody.innerHTML = html.join('');
    }

    $('expPaginationInfo').textContent =
      total === 0
        ? t('dataset.pageInfoEmpty')
        : t('dataset.pageInfo', {
            start: fmtInt(startIdx + 1),
            end: fmtInt(endIdx),
            total: fmtInt(total),
          });
    $('expPageLabel').textContent = t('dataset.pageLabel', {
      page: fmtInt(AppState.explorer.page),
      totalPages: fmtInt(totalPages),
    });

    $('expFirstBtn').disabled = AppState.explorer.page <= 1;
    $('expPrevBtn').disabled = AppState.explorer.page <= 1;
    $('expNextBtn').disabled = AppState.explorer.page >= totalPages;
    $('expLastBtn').disabled = AppState.explorer.page >= totalPages;
  }

  /* ========================================================================
     D. SIMULASI BINARY SEARCH
     ======================================================================== */
  function updateSimulationHints() {
    const stats = AppState.datasetStats;
    if (!stats) return;
    const isDist = AppState.activeKey === 'Distance';
    const range = isDist ? stats.distanceRange : stats.deliveryTimeRange;
    const unit = isDist ? 'km' : global.BSA.I18n.getLang() === 'en' ? 'min' : 'menit';
    $('simRangeHint').textContent = t('sim.rangeHint', { min: range.min, max: range.max, unit });
    $('simTargetInput').placeholder = isDist
      ? t('sim.targetPlaceholderDist')
      : t('sim.targetPlaceholderTime');
    $('simInputSize').max = String(stats.validCount);
    if (!$('simInputSize').value || Number($('simInputSize').value) > stats.validCount) {
      $('simInputSize').value = String(stats.validCount);
    }
    $('simSortedBadge').textContent = t('sim.sortedBadge', {
      count: fmtInt(AppState.sortedRecords.length),
    });
  }

  function getSimulationArray() {
    if (!AppState.validRecords.length) return [];
    const maxN = AppState.validRecords.length;
    const rawN = Number($('simInputSize').value);
    const chosenN = Number.isFinite(rawN) && rawN >= 1 ? Math.min(Math.floor(rawN), maxN) : maxN;
    $('simInputSize').value = String(chosenN);
    if (chosenN === maxN) {
      return AppState.sortedRecords;
    }
    return global.BSA.Dataset.sortRecords(AppState.validRecords.slice(0, chosenN), AppState.activeKey);
  }

  function stopSimAnimation() {
    if (AppState.sim.timerId) {
      clearInterval(AppState.sim.timerId);
      AppState.sim.timerId = null;
    }
    AppState.sim.isPlaying = false;
    $('simPlayPauseBtn').textContent = t('sim.btnPlay');
  }

  function resetSimulationUI() {
    stopSimAnimation();
    AppState.sim.trace = null;
    AppState.sim.currentStepIdx = 0;

    $('simEmptyStage').style.display = 'block';
    $('simActiveStage').style.display = 'none';
    $('simModeBadge').className = 'tag tag-stone';
    $('simModeBadge').textContent = t('sim.modeWaiting');
    $('simStepCounter').textContent = t('sim.stepCounter', { cur: 0, total: 0 });
    $('simPrevStepBtn').disabled = true;
    $('simPlayPauseBtn').disabled = true;
    $('simNextStepBtn').disabled = true;
    $('simStepLog').innerHTML =
      `<div style="font-size:12.5px;color:var(--ink-muted);">${escapeHtml(t('sim.logEmpty'))}</div>`;
  }

  function startSimulation(mode) {
    if (!AppState.sortedRecords.length) {
      showBanner(t('banner.noDataset'), 'error');
      return;
    }

    const rawVal = $('simTargetInput').value.trim();
    if (rawVal === '') {
      $('simTargetInput').focus();
      $('simStepLog').innerHTML =
        `<div style="font-size:12.5px;color:var(--red-700);font-weight:600;">${escapeHtml(t('sim.errEmptyTarget'))}</div>`;
      return;
    }

    const target = Number(rawVal);
    if (!Number.isFinite(target)) {
      $('simStepLog').innerHTML =
        `<div style="font-size:12.5px;color:var(--red-700);font-weight:600;">${escapeHtml(t('sim.errInvalidTarget'))}</div>`;
      return;
    }

    stopSimAnimation();
    const simArr = getSimulationArray();
    AppState.sim.activeArray = simArr;
    const trace = global.BSA.Simulation.runSimulation(
      simArr,
      target,
      AppState.activeKey,
      mode
    );

    AppState.sim.trace = trace;
    AppState.sim.currentStepIdx = 0;

    $('simEmptyStage').style.display = 'none';
    $('simActiveStage').style.display = 'flex';

    const isRec = trace.mode === 'recursive';
    $('simModeBadge').className = `tag ${isRec ? 'tag-orange' : 'tag-dark'}`;
    $('simModeBadge').textContent = t(isRec ? 'sim.modeRec' : 'sim.modeIter');

    $('simPlayPauseBtn').className = `btn ${isRec ? 'btn-orange' : 'btn-dark'} btn-sm`;
    $('simPlayPauseBtn').disabled = trace.steps.length <= 1;

    renderSimulationStep(0);
    renderSimulationFinalPackage(trace);

    if (trace.steps.length > 1) {
      toggleSimPlayback();
    }
  }

  function toggleSimPlayback() {
    const trace = AppState.sim.trace;
    if (!trace || trace.steps.length <= 1) return;

    if (AppState.sim.isPlaying) {
      stopSimAnimation();
      return;
    }

    if (AppState.sim.currentStepIdx >= trace.steps.length - 1) {
      AppState.sim.currentStepIdx = 0;
      renderSimulationStep(0);
    }

    AppState.sim.isPlaying = true;
    $('simPlayPauseBtn').textContent = t('sim.btnPause');
    const speedMs = Number($('simSpeedSelect').value) || 550;

    AppState.sim.timerId = setInterval(() => {
      if (AppState.sim.currentStepIdx < trace.steps.length - 1) {
        AppState.sim.currentStepIdx++;
        renderSimulationStep(AppState.sim.currentStepIdx);
      } else {
        stopSimAnimation();
      }
    }, speedMs);
  }

  function renderSimulationStep(stepIdx) {
    const trace = AppState.sim.trace;
    if (!trace || !trace.steps.length) return;

    const clamped = Math.max(0, Math.min(stepIdx, trace.steps.length - 1));
    AppState.sim.currentStepIdx = clamped;
    const step = trace.steps[clamped];
    const isRec = trace.mode === 'recursive';
    const n = trace.n;

    $('simStepCounter').textContent = t('sim.stepCounter', {
      cur: clamped + 1,
      total: trace.steps.length,
    });
    $('simPrevStepBtn').disabled = clamped <= 0;
    $('simNextStepBtn').disabled = clamped >= trace.steps.length - 1;

    // 1. Batang Penyusutan Ruang Pencarian
    const leftPct = (step.left / Math.max(1, n)) * 100;
    const widthPct = Math.max(1.5, ((step.right - step.left + 1) / Math.max(1, n)) * 100);
    const midPct = ((step.mid + 0.5) / Math.max(1, n)) * 100;

    $('simHalvingLabel').textContent = t('sim.halvingRange', {
      left: fmtInt(step.left),
      right: fmtInt(step.right),
      active: fmtInt(step.activeRange),
      total: fmtInt(n),
    });
    $('simHalvingPct').textContent = t('sim.halvingPct', { pct: step.remainingPct });

    const bar = $('simHalvingBar');
    bar.className = `halving-active ${isRec ? 'recursive' : ''}`;
    bar.style.left = `${leftPct}%`;
    bar.style.width = `${widthPct}%`;
    $('simHalvingMid').style.left = `${Math.min(99.2, midPct)}%`;
    $('simCurrentDecision').textContent = getLocalizedStepDecision(step, trace);

    // 2. Deretan Kartu Paket
    const simArr = AppState.sim.activeArray.length ? AppState.sim.activeArray : AppState.sortedRecords;
    const windowItems = global.BSA.Simulation.buildVisualWindow(
      simArr,
      step,
      trace.key,
      11
    );
    const unit = trace.key === 'Distance' ? 'km' : global.BSA.I18n.getLang() === 'en' ? 'min' : 'mnt';

    $('simParcelStrip').innerHTML = windowItems
      .map((item) => {
        if (item.ellipsis) return '<div class="parcel-ellipsis mono">&hellip;</div>';
        const classes = ['parcel-node'];
        if (item.isEliminated) classes.push('eliminated');
        if (item.isLeft) classes.push('is-left');
        if (item.isRight) classes.push('is-right');
        if (item.isMid) classes.push(isRec ? 'is-mid-rec' : 'is-mid-iter');
        if (item.isFound) classes.push('is-found');

        const tags = [];
        if (item.isLeft) tags.push(`<span class="ptag ptag-l">${escapeHtml(t('sim.tagLeft'))}</span>`);
        if (item.isMid) {
          tags.push(
            item.isFound
              ? `<span class="ptag ptag-ok">${escapeHtml(t('sim.tagFound'))}</span>`
              : `<span class="ptag ${isRec ? 'ptag-m-rec' : 'ptag-m'}">${escapeHtml(t('sim.tagMid'))}</span>`
          );
        }
        if (item.isRight) tags.push(`<span class="ptag ptag-r">${escapeHtml(t('sim.tagRight'))}</span>`);

        const valStr = trace.key === 'Distance' ? item.value.toFixed(2) : item.value;
        return `<div class="${classes.join(' ')}">
          <div class="parcel-tags">${tags.join('')}</div>
          <div class="parcel-val mono">${valStr}</div>
          <div class="parcel-idx mono">#${fmtInt(item.index)} (${unit})</div>
        </div>`;
      })
      .join('');

    // 3. Panel Mekanisme
    $('regLeft').textContent = fmtInt(step.left);
    $('regMid').textContent = fmtInt(step.mid);
    $('regRight').textContent = fmtInt(step.right);

    if (isRec) {
      $('simMechTitle').textContent = t('sim.mechTitleRec');
      $('simMechSpace').className = 'tag tag-orange mono';
      $('simMechSpace').textContent = t('sim.mechSpaceRec', { depth: step.depth });

      const frames = step.callStack || [];
      $('simMechBody').innerHTML = `
        <div class="stack-list">
          ${frames
            .map((fr, idx) => {
              const isTop = idx === frames.length - 1;
              return `<div class="stack-frame mono ${isTop ? 'top-frame' : ''}">
                <span>#${fr.depth} ${escapeHtml(fr.call)}</span>
                <span>mid=${fmtInt(fr.mid)}</span>
              </div>`;
            })
            .join('')}
        </div>`;
    } else {
      $('simMechTitle').textContent = t('sim.mechTitleIter');
      $('simMechSpace').className = 'tag tag-dark mono';
      $('simMechSpace').textContent = t('sim.mechSpaceIter');

      $('simMechBody').innerHTML = `
        <div style="background:var(--bg-page);border:1px solid var(--border-hairline);border-radius:8px;padding:10px 12px;font-size:12px;color:var(--ink-primary);" class="mono">
          <div><strong>${escapeHtml(t('sim.iterIteration', { step: step.stepNumber }))}</strong>: ${escapeHtml(step.loopCondition)}</div>
          <div style="margin-top:4px;">data[${fmtInt(step.mid)}].${trace.key} = <strong>${step.midVal}</strong> vs target <strong>${trace.target}</strong></div>
        </div>`;
    }

    // 4. Metrik Ringkas
    const isLastStep = clamped === trace.steps.length - 1;
    $('simMetricStatus').innerHTML = isLastStep
      ? trace.found
        ? `<span style="color:var(--green-700);">${escapeHtml(t('sim.statusFound'))}</span>`
        : `<span style="color:var(--red-700);">${escapeHtml(t('sim.statusNotFound'))}</span>`
      : `<span style="color:var(--amber-700);">${escapeHtml(t('sim.statusProcessing'))}</span>`;
    $('simMetricComp').textContent = `${step.stepNumber} / ${trace.comparisons}x`;
    $('simMetricTime').textContent = fmtMs(trace.executionTimeMs);
    $('simMetricIndex').textContent = trace.found ? `#${fmtInt(trace.foundIndex)}` : '-1';

    // 5. Riwayat Langkah
    $('simStepLog').innerHTML = trace.steps
      .map(
        (s, idx) =>
          `<button type="button" class="step-log-item ${idx === clamped ? `active ${isRec ? 'rec' : ''}` : ''}" data-step-idx="${idx}">
            <strong class="mono">${escapeHtml(t('sim.stepPrefix', { n: s.stepNumber }))}</strong> ${escapeHtml(getLocalizedStepDecision(s, trace))}
          </button>`
      )
      .join('');
  }

  function renderSimulationFinalPackage(trace) {
    const box = $('simPackageCard');
    if (!trace.found) {
      box.innerHTML = `<span style="color:var(--red-700);">
        ${t('sim.pkgNotFound', {
          key: escapeHtml(keyLabel(trace.key)),
          target: escapeHtml(trace.target),
          comp: trace.comparisons,
        })}
      </span>`;
      return;
    }

    const simArr = AppState.sim.activeArray.length ? AppState.sim.activeArray : AppState.sortedRecords;
    const pkg = simArr[trace.foundIndex];
    const dup = global.BSA.Dataset.getDuplicateMatchRange(
      simArr,
      trace.foundIndex,
      trace.key
    );
    const timeUnit = global.BSA.I18n.getLang() === 'en' ? 'min' : 'mnt';

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <strong style="color:var(--green-700);">${escapeHtml(t('sim.pkgFoundTitle', { idx: fmtInt(trace.foundIndex) }))}</strong>
        <span style="color:var(--ink-secondary);">${
          dup.count > 1
            ? escapeHtml(t('sim.pkgDupMulti', {
                count: fmtInt(dup.count),
                target: trace.target,
                first: fmtInt(dup.firstIndex),
                last: fmtInt(dup.lastIndex),
              }))
            : escapeHtml(t('sim.pkgDupUnique'))
        }</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:14px;color:var(--ink-primary);">
        <span>${escapeHtml(t('sim.pkgOrder'))} <strong class="mono">${escapeHtml(pkg.Order_ID)}</strong></span>
        <span>${escapeHtml(t('sim.pkgTime'))} <strong class="mono">${pkg.Delivery_Time} ${timeUnit}</strong></span>
        <span>${escapeHtml(t('sim.pkgDist'))} <strong class="mono">${pkg.Distance.toFixed(2)} km</strong></span>
        <span>${escapeHtml(t('sim.pkgCategory'))} <strong>${escapeHtml(pkg.Category)}</strong></span>
        <span>${escapeHtml(t('sim.pkgArea'))} <strong>${escapeHtml(pkg.Area)}</strong></span>
        <span>${escapeHtml(t('sim.pkgTrafficWeather'))} <strong>${escapeHtml(pkg.Traffic)} / ${escapeHtml(pkg.Weather)}</strong></span>
      </div>`;
  }

  /* ========================================================================
     E & G. PENGUJIAN KINERJA, GRAFIK, TABEL & LAPORAN
     ======================================================================== */
  function parseInputSizesTextbox() {
    const rawText = $('benchInputSizes').value.trim();
    if (!rawText) return [];
    const nums = rawText
      .split(/[\s,;]+/)
      .map((s) => Number(s.replace(/\./g, '')))
      .filter((num) => Number.isFinite(num) && num >= 1)
      .map((num) => Math.floor(num));
    return Array.from(new Set(nums)).sort((a, b) => a - b);
  }

  function localizedRowStatus(r, totalValidData) {
    if (r.skipped) {
      return t('bench.statusSkippedRow', { total: fmtInt(totalValidData) });
    }
    if (r.statusKey === 'valid_consistent') return t('bench.statusValidConsistent');
    if (r.statusKey === 'mismatch') return t('bench.statusMismatch');
    if (r.statusKey === 'valid_iter') return t('bench.statusValidIter');
    if (r.statusKey === 'valid_rec') return t('bench.statusValidRec');
    return r.status;
  }

  async function handleRunBenchmark() {
    if (AppState.isBenchmarkRunning) return;
    if (!AppState.validRecords.length) {
      showBanner(t('banner.noDataset'), 'error');
      return;
    }

    const sortedSizes = parseInputSizesTextbox();
    if (!sortedSizes.length) {
      showBanner(t('banner.noSizes'), 'error');
      $('benchInputSizes').focus();
      return;
    }

    hideBanner();
    const key = $('benchKeySelect').value;
    if (key !== AppState.activeKey) setActiveKey(key);

    const algorithmMode = $('benchAlgoSelect').value || 'both';
    const iterVal = Number($('benchIterInput').value);
    const iterations = Math.max(100, Math.min(2000, Number.isFinite(iterVal) ? iterVal : 500));
    $('benchIterInput').value = iterations;
    AppState.activeMetric = $('benchMetricSelect').value || 'median';

    AppState.isBenchmarkRunning = true;
    $('runBenchmarkBtn').disabled = true;
    $('resetBenchmarkBtn').disabled = true;
    $('benchProgressBox').classList.add('visible');
    renderOverviewKPIs();

    try {
      const results = await global.BSA.Benchmark.runFullBenchmark(AppState.validRecords, {
        key: AppState.activeKey,
        algorithmMode,
        iterations,
        samplesCount: 9,
        inputSizes: sortedSizes,
        onProgress: (p) => {
          $('benchProgressText').textContent = p.message;
          $('benchProgressPct').textContent = `${p.percent}%`;
          $('benchProgressFill').style.width = `${p.percent}%`;
        },
      });

      AppState.benchmarkResults = results;
      AppState.benchmarkRunCount++;

      renderOverviewKPIs();
      renderVisualizationAndResults();
      updateBenchmarkActionButtons();
    } catch (err) {
      showBanner(t('banner.benchError', { msg: escapeHtml(err.message) }), 'error');
    } finally {
      AppState.isBenchmarkRunning = false;
      $('runBenchmarkBtn').disabled = false;
      updateBenchmarkActionButtons();
    }
  }

  function resetBenchmarkState() {
    AppState.benchmarkResults = null;
    global.BSA.Charts.destroyAll();
    $('benchProgressBox').classList.remove('visible');
    $('benchProgressFill').style.width = '0%';
    $('benchProgressPct').textContent = '0%';
    renderOverviewKPIs();
    renderVisualizationAndResults();
    updateBenchmarkActionButtons();
  }

  function setScenarioTab(scenarioId) {
    AppState.activeScenario = scenarioId;
    document.querySelectorAll('#scenarioTabs .tab-btn').forEach((b) => {
      const active = b.dataset.scenario === scenarioId;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    renderVisualizationAndResults();
  }

  function renderVisualizationAndResults() {
    const hasRes = Boolean(AppState.benchmarkResults);
    $('vizEmptyState').style.display = hasRes ? 'none' : 'block';
    $('vizActiveArea').style.display = hasRes ? 'block' : 'none';
    $('resultsEmptyState').style.display = hasRes ? 'none' : 'block';
    $('resultsActiveArea').style.display = hasRes ? 'block' : 'none';

    if (!hasRes) return;

    global.BSA.Charts.renderAll(
      AppState.benchmarkResults,
      AppState.activeScenario,
      AppState.activeMetric
    );

    const res = AppState.benchmarkResults;
    const K = res.iterations || 500;
    const rows = res.scenarios[AppState.activeScenario] || [];
    const metric = AppState.activeMetric === 'mean' ? 'meanMs' : 'medianMs';
    const metricLabel = AppState.activeMetric === 'mean'
      ? t('charts.metricMean')
      : t('charts.metricMedian');

    $('thIterTime').textContent = t('bench.thIterTime', { metric: metricLabel, k: fmtInt(K) });
    $('thRecTime').textContent = t('bench.thRecTime', { metric: metricLabel, k: fmtInt(K) });
    $('benchTableMeta').textContent = t('bench.tableMeta', {
      key: keyLabel(res.key),
      k: fmtInt(K),
      samples: res.samplesCount,
      scenario: scenarioLabel(AppState.activeScenario),
    });

    $('benchTableBody').innerHTML = rows
      .map((r) => {
        if (r.skipped) {
          return `<tr>
            <td class="mono">${fmtInt(r.n)}</td>
            <td colspan="4" style="text-align:center;color:var(--ink-muted);">${escapeHtml(localizedRowStatus(r, res.totalValidData))}</td>
            <td class="mono">${r.theoreticalMaxComparisons}</td>
            <td><span class="tag tag-amber">${escapeHtml(t('bench.statusSkippedTag'))}</span></td>
          </tr>`;
        }
        return `<tr>
          <td class="mono"><strong>${fmtInt(r.n)}</strong></td>
          <td class="mono" style="font-weight:700;">${r.iterative ? (r.iterative[metric] * K).toFixed(4) : '-'}</td>
          <td class="mono" style="color:var(--orange-700);font-weight:700;">${r.recursive ? (r.recursive[metric] * K).toFixed(4) : '-'}</td>
          <td class="mono">${r.iterative ? r.iterative.comparisons : '-'}</td>
          <td class="mono">${r.recursive ? r.recursive.comparisons : '-'}</td>
          <td class="mono">${r.theoreticalMaxComparisons}</td>
          <td><span class="tag ${r.consistent ? 'tag-green' : 'tag-red'}">${escapeHtml(localizedRowStatus(r, res.totalValidData))}</span></td>
        </tr>`;
      })
      .join('');

    const analysis = global.BSA.Analysis.analyzeBenchmark(
      res,
      AppState.activeMetric,
      global.BSA.I18n.getLang()
    );
    const worst = analysis.summaryByScenario.worst;

    $('reportConclusionArea').innerHTML = `
      <div class="preprocessing-strip" style="border-radius:10px;border:1px solid var(--border-hairline);margin-bottom:16px;">
        <span>${escapeHtml(t('results.lblLowerTime'))} <strong>${escapeHtml(analysis.overallWinner)}</strong></span>
        <span>${escapeHtml(t('results.lblCompAtN', { n: fmtInt(worst ? worst.maxN : 0) }))} <strong class="mono">${worst ? `${worst.maxNComparisons} vs ${worst.maxNComparisons}` : '-'}</strong></span>
        <span>${escapeHtml(t('results.lblScore'))} <strong>${escapeHtml(t('results.scoreText', {
          it: analysis.totalIterWins,
          rc: analysis.totalRecWins,
          ties: analysis.totalTies,
        }))}</strong></span>
        <span>${escapeHtml(t('results.lblTheory'))} <strong style="color:${analysis.matchesLogNExact ? 'var(--green-700)' : 'var(--red-700)'};">${escapeHtml(t(analysis.matchesLogNExact ? 'results.theoryOk' : 'results.theoryCheck'))}</strong></span>
      </div>
      <div class="verdict-callout">
        <p><strong>${escapeHtml(t('results.theoryPrefix'))}</strong> ${escapeHtml(analysis.theoryAlignmentText)}</p>
        ${analysis.conclusionParagraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      </div>
    `;
  }

  function updateBenchmarkActionButtons() {
    const hasBench = Boolean(AppState.benchmarkResults);
    $('resetBenchmarkBtn').disabled = !hasBench || AppState.isBenchmarkRunning;
    $('reportResetBtn').disabled = !hasBench || AppState.isBenchmarkRunning;
    $('exportCsvBtn').disabled = !hasBench;
    $('printReportBtn').disabled = !hasBench;
  }

  function handlePrintReport() {
    if (!AppState.benchmarkResults) return;
    const chartImages = {
      runtime: global.BSA.Charts.getChartImageDataUrl('runtimeChart'),
      comparison: global.BSA.Charts.getChartImageDataUrl('comparisonChart'),
      scenario: global.BSA.Charts.getChartImageDataUrl('scenarioChart'),
    };
    global.BSA.Analysis.openPrintableReport(
      AppState.datasetStats,
      AppState.benchmarkResults,
      AppState.activeMetric,
      chartImages,
      global.BSA.I18n.getLang()
    );
  }

  /* ========================================================================
     Pengikatan Event Interaktif
     ======================================================================== */
  function bindEvents() {
    $('csvFileInput').addEventListener('change', handleFileUpload);

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchLanguage(btn.dataset.lang));
    });

    document.querySelectorAll('label[for="csvFileInput"]').forEach((lbl) => {
      lbl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          $('csvFileInput').click();
        }
      });
    });

    $('heroQuickSearchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const chosenKey = $('heroKeySelect').value;
      if (chosenKey !== AppState.activeKey) setActiveKey(chosenKey);
      const val = $('heroTargetInput').value.trim();
      if (val !== '') {
        $('simTargetInput').value = val;
      } else if (AppState.sortedRecords.length) {
        const mid = Math.floor((AppState.sortedRecords.length - 1) / 2);
        $('simTargetInput').value = AppState.sortedRecords[mid][AppState.activeKey];
      }
      document.getElementById('simulasi').scrollIntoView({ behavior: 'smooth' });
      startSimulation('iterative');
    });

    $('heroKeySelect').addEventListener('change', (e) => setActiveKey(e.target.value));
    $('globalKeySelect').addEventListener('change', (e) => setActiveKey(e.target.value));
    $('simKeySelect').addEventListener('change', (e) => setActiveKey(e.target.value));
    $('benchKeySelect').addEventListener('change', (e) => setActiveKey(e.target.value));

    $('expSearchInput').addEventListener('input', (e) => {
      AppState.explorer.searchText = e.target.value;
      AppState.explorer.page = 1;
      applyExplorerFilterAndRender();
    });
    $('expCategoryFilter').addEventListener('change', (e) => {
      AppState.explorer.category = e.target.value;
      AppState.explorer.page = 1;
      applyExplorerFilterAndRender();
    });
    $('expPageSize').addEventListener('change', (e) => {
      AppState.explorer.pageSize = Number(e.target.value) || 10;
      AppState.explorer.page = 1;
      renderExplorerTable();
    });
    $('expFirstBtn').addEventListener('click', () => { AppState.explorer.page = 1; renderExplorerTable(); });
    $('expPrevBtn').addEventListener('click', () => { AppState.explorer.page--; renderExplorerTable(); });
    $('expNextBtn').addEventListener('click', () => { AppState.explorer.page++; renderExplorerTable(); });
    $('expLastBtn').addEventListener('click', () => {
      AppState.explorer.page = Math.max(1, Math.ceil(AppState.explorer.filteredRecords.length / AppState.explorer.pageSize));
      renderExplorerTable();
    });

    $('simRunIterBtn').addEventListener('click', () => startSimulation('iterative'));
    $('simRunRecBtn').addEventListener('click', () => startSimulation('recursive'));
    $('simResetBtn').addEventListener('click', resetSimulationUI);
    $('simPrevStepBtn').addEventListener('click', () => {
      stopSimAnimation();
      renderSimulationStep(AppState.sim.currentStepIdx - 1);
    });
    $('simNextStepBtn').addEventListener('click', () => {
      stopSimAnimation();
      renderSimulationStep(AppState.sim.currentStepIdx + 1);
    });
    $('simPlayPauseBtn').addEventListener('click', toggleSimPlayback);
    $('simStepLog').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-step-idx]');
      if (!btn) return;
      stopSimAnimation();
      renderSimulationStep(Number(btn.dataset.stepIdx));
    });

    $('simChipBest').addEventListener('click', () => {
      const arr = getSimulationArray();
      if (!arr.length) return;
      const mid = Math.floor((arr.length - 1) / 2);
      $('simTargetInput').value = arr[mid][AppState.activeKey];
    });
    $('simChipRandom').addEventListener('click', () => {
      const arr = getSimulationArray();
      if (!arr.length) return;
      const idx = Math.floor(Math.random() * arr.length);
      $('simTargetInput').value = arr[idx][AppState.activeKey];
    });
    $('simChipNotFound').addEventListener('click', () => {
      const arr = getSimulationArray();
      if (!arr.length) return;
      const maxVal = arr[arr.length - 1][AppState.activeKey];
      $('simTargetInput').value = Math.ceil(maxVal + 50);
    });

    $('benchInputSizes').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleRunBenchmark();
      }
    });

    $('runBenchmarkBtn').addEventListener('click', handleRunBenchmark);
    $('resetBenchmarkBtn').addEventListener('click', resetBenchmarkState);
    $('reportResetBtn').addEventListener('click', resetBenchmarkState);
    $('benchMetricSelect').addEventListener('change', (e) => {
      AppState.activeMetric = e.target.value === 'mean' ? 'mean' : 'median';
      renderOverviewKPIs();
      renderVisualizationAndResults();
    });

    document.querySelectorAll('#scenarioTabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => setScenarioTab(btn.dataset.scenario));
    });

    $('exportCsvBtn').addEventListener('click', () =>
      global.BSA.Analysis.downloadBenchmarkCSV(AppState.benchmarkResults)
    );
    $('printReportBtn').addEventListener('click', handlePrintReport);
  }

  document.addEventListener('DOMContentLoaded', () => {
    global.BSA.I18n.applyDomTranslations();
    applyBrandConfig();
    renderComplexityLadderLabels();
    initScrollSpy();
    bindEvents();
    initDefaultDataset();
  });
})(window);
