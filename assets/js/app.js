/**
 * app.js
 * Pengendali utama halaman tunggal (Single Page Dashboard).
 *
 * CARA MENGUBAH NAMA WEB:
 * Cukup ubah 3 properti pada objek APP_BRAND di bawah ini.
 * Seluruh teks merek di navbar, judul tab browser, dan footer akan otomatis berubah.
 */
(function (global) {
  'use strict';

  /* ========================================================================
     KONFIGURASI NAMA WEB (Ubah bagian ini kapan saja sesuai keinginan Anda)
     ======================================================================== */
  const APP_BRAND = {
    wordmark: 'logntrack',              // Nama singkat di pojok kiri atas navbar
    accentDot: '.',                    // Titik aksen oranye di belakang nama
    fullTitle: 'logntrack by Aldera Team', // Nama lengkap di judul tab browser & footer
  };

  const AppState = {
    validRecords: [],
    sortedRecords: [],
    datasetStats: null,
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

  function applyBrandConfig() {
    document.title = `${APP_BRAND.fullTitle}: Analisis Kompleksitas Algoritma`;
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
    return Number(n).toLocaleString('id-ID');
  }

  function fmtMs(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '-';
    return `${Number(val).toFixed(6)} ms`;
  }

  function keyLabel(key) {
    return key === 'Distance' ? 'Jarak Pengiriman (km)' : 'Waktu Pengiriman (menit)';
  }

  function scenarioLabel(scId) {
    if (scId === 'best') return 'Kasus Terbaik';
    if (scId === 'average') return 'Kasus Rata-rata';
    return 'Kasus Terburuk';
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

    setDatasetStatus('ready', `Siap (${fmtInt(processed.stats.validCount)} valid)`);

    if (isManualUpload) {
      showBanner(
        `<strong>Dataset berhasil dimuat:</strong> <code>${escapeHtml(processed.stats.sourceName)}</code> (${fmtInt(processed.stats.validCount)} data valid dari ${fmtInt(processed.stats.rawCount)} baris mentah).`,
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
    setDatasetStatus('loading', 'Memuat CSV...');
    try {
      const processed = await global.BSA.Dataset.loadCSVFromUrl('./data/amazon_delivery.csv');
      applyProcessedDataset(processed, false);
    } catch (err) {
      setDatasetStatus('error', 'Belum Dimuat');
      showBanner(
        `<strong>Dataset otomatis tidak dapat dimuat</strong> (${escapeHtml(err.message)}). ` +
          `Jika dibuka langsung lewat <code>file://</code>, unggah berkas asli <code>amazon_delivery.csv</code> lewat tombol <strong>Pilih File CSV</strong>.`,
        ''
      );
    }
  }

  async function handleFileUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setDatasetStatus('loading', `Membaca ${file.name}...`);
    try {
      const processed = await global.BSA.Dataset.parseUploadedFile(file);
      applyProcessedDataset(processed, true);
    } catch (err) {
      setDatasetStatus('error', 'Galat CSV');
      showBanner(`<strong>Gagal memproses berkas CSV:</strong> ${escapeHtml(err.message)}`, 'error');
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
      $('kpiMaxSteps').textContent = `${maxSteps} langkah`;
      $('heroTargetInput').placeholder =
        AppState.activeKey === 'Distance'
          ? 'Masukkan jarak target (mis. 4.72)...'
          : 'Masukkan waktu target (mis. 120)...';
    }

    if (AppState.benchmarkResults) {
      const analysis = global.BSA.Analysis.analyzeBenchmark(
        AppState.benchmarkResults,
        AppState.activeMetric
      );
      const worst = analysis.summaryByScenario.worst;
      $('kpiBenchStatus').textContent = 'Selesai';
      $('kpiBenchMeta').textContent = `${fmtInt(AppState.benchmarkRunCount)} kali pengujian`;

      $('overviewSummaryBar').innerHTML = `
        <span>
          <strong>Ringkasan Pengujian Terakhir (${escapeHtml(keyLabel(analysis.key))}):</strong>
          Waktu eksekusi lebih rendah: <strong>${escapeHtml(analysis.overallWinner)}</strong>
          (Kasus Terburuk n=${fmtInt(worst ? worst.maxN : 0)}: Iteratif <code class="mono">${worst ? fmtMs(worst.maxNIterMs) : '-'}</code> vs Rekursif <code class="mono">${worst ? fmtMs(worst.maxNRecMs) : '-'}</code>, ${worst ? worst.maxNComparisons : '-'} perbandingan).
        </span>
        <a href="#hasil" class="btn btn-outline btn-sm">Lihat Hasil Lengkap</a>
      `;
    } else {
      $('kpiBenchStatus').textContent = AppState.isBenchmarkRunning ? 'Berjalan...' : 'Siap';
      $('kpiBenchMeta').textContent = `${fmtInt(AppState.benchmarkRunCount)} kali pengujian`;
      const srcName = stats ? stats.sourceName : 'amazon_delivery.csv';
      $('overviewSummaryBar').innerHTML = `
        <span>Dataset: <strong class="mono">${escapeHtml(srcName)}</strong> &bull; Kunci aktif: <strong>${escapeHtml(keyLabel(AppState.activeKey))}</strong>. Jalankan pengujian untuk melihat perbandingan waktu eksekusi aktual.</span>
        <a href="#pengujian" class="btn btn-outline btn-sm">Buka Panel Pengujian</a>
      `;
    }
  }

  function renderDatasetInfo() {
    const stats = AppState.datasetStats;
    if (!stats) return;

    $('dsFileName').textContent = stats.sourceName;
    $('dsRawCount').textContent = `${fmtInt(stats.rawCount)} baris`;
    $('dsValidCount').textContent = `${fmtInt(stats.validCount)} (${stats.validPercentage}%)`;
    $('dsDroppedCount').textContent = `${fmtInt(stats.droppedCount)}`;
    $('dsHaversineBadge').textContent = stats.distanceCalculatedViaHaversine
      ? 'Jarak: Haversine (km)'
      : 'Jarak: Kolom Langsung';

    $('dsReasonsText').innerHTML =
      `Koordinat (0,0): <strong>${fmtInt(stats.reasons.zeroCoordinates)}</strong> &bull; ` +
      `Anomali jarak &gt;100 km: <strong>${fmtInt(stats.reasons.anomalousDistance)}</strong> &bull; ` +
      `Normalisasi kolom non-kunci: <strong>${fmtInt(stats.normalizedNonKeyRows)}</strong>`;
  }

  function populateCategoryFilter() {
    const select = $('expCategoryFilter');
    const categories = Array.from(
      new Set(AppState.validRecords.map((r) => r.Category).filter((c) => c && c !== 'N/A'))
    ).sort();
    select.innerHTML = '<option value="">Semua Kategori</option>';
    for (const cat of categories) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    }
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
        '<tr><td colspan="10" style="text-align:center;color:var(--ink-secondary);padding:24px;">Tidak ada data yang cocok dengan saringan.</td></tr>';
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
        ? 'Menampilkan 0 dari 0 data'
        : `Menampilkan ${fmtInt(startIdx + 1)} sampai ${fmtInt(endIdx)} dari ${fmtInt(total)} data terurut`;
    $('expPageLabel').textContent = `Hal ${fmtInt(AppState.explorer.page)} / ${fmtInt(totalPages)}`;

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
    $('simRangeHint').textContent = `Rentang: ${range.min} sampai ${range.max} ${isDist ? 'km' : 'menit'}`;
    $('simTargetInput').placeholder = isDist ? 'Contoh: 4.72' : 'Contoh: 120';
    $('simInputSize').max = String(stats.validCount);
    if (!$('simInputSize').value || Number($('simInputSize').value) > stats.validCount) {
      $('simInputSize').value = String(stats.validCount);
    }
    $('simSortedBadge').textContent = `Data Terurut Naik (${fmtInt(AppState.sortedRecords.length)} paket)`;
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
    $('simPlayPauseBtn').textContent = 'Putar';
  }

  function resetSimulationUI() {
    stopSimAnimation();
    AppState.sim.trace = null;
    AppState.sim.currentStepIdx = 0;

    $('simEmptyStage').style.display = 'block';
    $('simActiveStage').style.display = 'none';
    $('simModeBadge').className = 'tag tag-stone';
    $('simModeBadge').textContent = 'Menunggu Simulasi';
    $('simStepCounter').textContent = 'Langkah 0 / 0';
    $('simPrevStepBtn').disabled = true;
    $('simPlayPauseBtn').disabled = true;
    $('simNextStepBtn').disabled = true;
    $('simStepLog').innerHTML =
      '<div style="font-size:12.5px;color:var(--ink-muted);">Belum ada langkah. Pilih target lalu jalankan mode Iteratif atau Rekursif.</div>';
  }

  function startSimulation(mode) {
    if (!AppState.sortedRecords.length) {
      showBanner('Dataset belum dimuat. Unggah berkas CSV terlebih dahulu.', 'error');
      return;
    }

    const rawVal = $('simTargetInput').value.trim();
    if (rawVal === '') {
      $('simTargetInput').focus();
      $('simStepLog').innerHTML =
        '<div style="font-size:12.5px;color:var(--red-700);font-weight:600;">Masukkan nilai target berupa angka terlebih dahulu.</div>';
      return;
    }

    const target = Number(rawVal);
    if (!Number.isFinite(target)) {
      $('simStepLog').innerHTML =
        '<div style="font-size:12.5px;color:var(--red-700);font-weight:600;">Nilai target harus berupa angka yang valid.</div>';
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
    $('simModeBadge').textContent = isRec ? 'Binary Search Rekursif' : 'Binary Search Iteratif';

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
    $('simPlayPauseBtn').textContent = 'Jeda';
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

    $('simStepCounter').textContent = `Langkah ${clamped + 1} / ${trace.steps.length}`;
    $('simPrevStepBtn').disabled = clamped <= 0;
    $('simNextStepBtn').disabled = clamped >= trace.steps.length - 1;

    // 1. Batang Penyusutan Ruang Pencarian
    const leftPct = (step.left / Math.max(1, n)) * 100;
    const widthPct = Math.max(1.5, ((step.right - step.left + 1) / Math.max(1, n)) * 100);
    const midPct = ((step.mid + 0.5) / Math.max(1, n)) * 100;

    $('simHalvingLabel').textContent =
      `Rentang Pencarian Aktif: [${fmtInt(step.left)} .. ${fmtInt(step.right)}] (${fmtInt(step.activeRange)} dari ${fmtInt(n)} paket)`;
    $('simHalvingPct').textContent = `${step.remainingPct}% tersisa`;

    const bar = $('simHalvingBar');
    bar.className = `halving-active ${isRec ? 'recursive' : ''}`;
    bar.style.left = `${leftPct}%`;
    bar.style.width = `${widthPct}%`;
    $('simHalvingMid').style.left = `${Math.min(99.2, midPct)}%`;
    $('simCurrentDecision').textContent = step.decision;

    // 2. Deretan Kartu Paket
    const simArr = AppState.sim.activeArray.length ? AppState.sim.activeArray : AppState.sortedRecords;
    const windowItems = global.BSA.Simulation.buildVisualWindow(
      simArr,
      step,
      trace.key,
      11
    );
    const unit = trace.key === 'Distance' ? 'km' : 'mnt';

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
        if (item.isLeft) tags.push('<span class="ptag ptag-l">KIRI</span>');
        if (item.isMid) {
          tags.push(
            item.isFound
              ? '<span class="ptag ptag-ok">COCOK</span>'
              : `<span class="ptag ${isRec ? 'ptag-m-rec' : 'ptag-m'}">TENGAH</span>`
          );
        }
        if (item.isRight) tags.push('<span class="ptag ptag-r">KANAN</span>');

        const valStr = trace.key === 'Distance' ? item.value.toFixed(2) : item.value;
        return `<div class="${classes.join(' ')}">
          <div class="parcel-tags">${tags.join('')}</div>
          <div class="parcel-val mono">${valStr}</div>
          <div class="parcel-idx mono">#${fmtInt(item.index)} (${unit})</div>
        </div>`;
      })
      .join('');

    // 3. Panel Mekanisme (Status Perulangan vs Tumpukan Panggilan)
    $('regLeft').textContent = fmtInt(step.left);
    $('regMid').textContent = fmtInt(step.mid);
    $('regRight').textContent = fmtInt(step.right);

    if (isRec) {
      $('simMechTitle').textContent = 'Tumpukan Panggilan (Rekursif)';
      $('simMechSpace').className = 'tag tag-orange mono';
      $('simMechSpace').textContent = `Kedalaman: ${step.depth} (O(log n))`;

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
      $('simMechTitle').textContent = 'Status Perulangan (Iteratif)';
      $('simMechSpace').className = 'tag tag-dark mono';
      $('simMechSpace').textContent = '1 Bingkai (O(1))';

      $('simMechBody').innerHTML = `
        <div style="background:var(--bg-page);border:1px solid var(--border-hairline);border-radius:8px;padding:10px 12px;font-size:12px;color:var(--ink-primary);" class="mono">
          <div><strong>Iterasi #${step.stepNumber}</strong>: ${escapeHtml(step.loopCondition)}</div>
          <div style="margin-top:4px;">data[${fmtInt(step.mid)}].${trace.key} = <strong>${step.midVal}</strong> vs target <strong>${trace.target}</strong></div>
        </div>`;
    }

    // 4. Metrik Ringkas
    const isLastStep = clamped === trace.steps.length - 1;
    $('simMetricStatus').innerHTML = isLastStep
      ? trace.found
        ? '<span style="color:var(--green-700);">Ditemukan</span>'
        : '<span style="color:var(--red-700);">Tidak Ditemukan</span>'
      : '<span style="color:var(--amber-700);">Memproses...</span>';
    $('simMetricComp').textContent = `${step.stepNumber} / ${trace.comparisons}x`;
    $('simMetricTime').textContent = fmtMs(trace.executionTimeMs);
    $('simMetricIndex').textContent = trace.found ? `#${fmtInt(trace.foundIndex)}` : '-1';

    // 5. Riwayat Langkah (Tombol Native untuk Aksesibilitas R-39)
    $('simStepLog').innerHTML = trace.steps
      .map(
        (s, idx) =>
          `<button type="button" class="step-log-item ${idx === clamped ? `active ${isRec ? 'rec' : ''}` : ''}" data-step-idx="${idx}">
            <strong class="mono">Langkah ${s.stepNumber}:</strong> ${escapeHtml(s.decision)}
          </button>`
      )
      .join('');
  }

  function renderSimulationFinalPackage(trace) {
    const box = $('simPackageCard');
    if (!trace.found) {
      box.innerHTML = `<span style="color:var(--red-700);">
        <strong>Hasil Akhir:</strong> Target <code class="mono">${escapeHtml(keyLabel(trace.key))} = ${escapeHtml(trace.target)}</code> tidak ditemukan (indeks <code>-1</code>) setelah <strong>${trace.comparisons} perbandingan</strong>.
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

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <strong style="color:var(--green-700);">Paket Ditemukan pada Indeks #${fmtInt(trace.foundIndex)}</strong>
        <span style="color:var(--ink-secondary);">${
          dup.count > 1
            ? `Total ${fmtInt(dup.count)} paket bernilai ${trace.target} (indeks #${fmtInt(dup.firstIndex)} sampai #${fmtInt(dup.lastIndex)})`
            : 'Nilai unik pada dataset'
        }</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:14px;color:var(--ink-primary);">
        <span>ID Pesanan: <strong class="mono">${escapeHtml(pkg.Order_ID)}</strong></span>
        <span>Waktu Kirim: <strong class="mono">${pkg.Delivery_Time} mnt</strong></span>
        <span>Jarak: <strong class="mono">${pkg.Distance.toFixed(2)} km</strong></span>
        <span>Kategori: <strong>${escapeHtml(pkg.Category)}</strong></span>
        <span>Area: <strong>${escapeHtml(pkg.Area)}</strong></span>
        <span>Lalu Lintas / Cuaca: <strong>${escapeHtml(pkg.Traffic)} / ${escapeHtml(pkg.Weather)}</strong></span>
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

  async function handleRunBenchmark() {
    if (AppState.isBenchmarkRunning) return;
    if (!AppState.validRecords.length) {
      showBanner('Dataset belum dimuat. Unggah berkas CSV terlebih dahulu.', 'error');
      return;
    }

    const sortedSizes = parseInputSizesTextbox();
    if (!sortedSizes.length) {
      showBanner('Masukkan minimal 1 angka ukuran input (n), contoh: 500 atau 10, 100, 1000.', 'error');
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
      showBanner(`<strong>Kesalahan saat pengujian:</strong> ${escapeHtml(err.message)}`, 'error');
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
    const metricLabel = AppState.activeMetric === 'mean' ? 'Rata-rata' : 'Median';

    $('thIterTime').textContent = `Waktu Iteratif (${metricLabel}, K=${fmtInt(K)} ms)`;
    $('thRecTime').textContent = `Waktu Rekursif (${metricLabel}, K=${fmtInt(K)} ms)`;
    $('benchTableMeta').textContent =
      `Kunci: ${keyLabel(res.key)} | Pengulangan K = ${fmtInt(K)} x ${res.samplesCount} kelompok | Skenario: ${scenarioLabel(AppState.activeScenario)}`;

    $('benchTableBody').innerHTML = rows
      .map((r) => {
        if (r.skipped) {
          return `<tr>
            <td class="mono">${fmtInt(r.n)}</td>
            <td colspan="4" style="text-align:center;color:var(--ink-muted);">${escapeHtml(r.status)}</td>
            <td class="mono">${r.theoreticalMaxComparisons}</td>
            <td><span class="tag tag-amber">Dilewati</span></td>
          </tr>`;
        }
        return `<tr>
          <td class="mono"><strong>${fmtInt(r.n)}</strong></td>
          <td class="mono" style="font-weight:700;">${r.iterative ? (r.iterative[metric] * K).toFixed(4) : '-'}</td>
          <td class="mono" style="color:var(--orange-700);font-weight:700;">${r.recursive ? (r.recursive[metric] * K).toFixed(4) : '-'}</td>
          <td class="mono">${r.iterative ? r.iterative.comparisons : '-'}</td>
          <td class="mono">${r.recursive ? r.recursive.comparisons : '-'}</td>
          <td class="mono">${r.theoreticalMaxComparisons}</td>
          <td><span class="tag ${r.consistent ? 'tag-green' : 'tag-red'}">${escapeHtml(r.status)}</span></td>
        </tr>`;
      })
      .join('');

    const analysis = global.BSA.Analysis.analyzeBenchmark(res, AppState.activeMetric);
    const worst = analysis.summaryByScenario.worst;

    $('reportConclusionArea').innerHTML = `
      <div class="preprocessing-strip" style="border-radius:10px;border:1px solid var(--border-hairline);margin-bottom:16px;">
        <span>Waktu Eksekusi Lebih Rendah: <strong>${escapeHtml(analysis.overallWinner)}</strong></span>
        <span>Perbandingan (n=${fmtInt(worst ? worst.maxN : 0)}): <strong class="mono">${worst ? `${worst.maxNComparisons} vs ${worst.maxNComparisons}` : '-'}</strong></span>
        <span>Skor Titik Uji: <strong>Iteratif ${analysis.totalIterWins}, Rekursif ${analysis.totalRecWins}, Setara ${analysis.totalTies}</strong></span>
        <span>Kesesuaian Teori O(log n): <strong style="color:${analysis.matchesLogNExact ? 'var(--green-700)' : 'var(--red-700)'};">${analysis.matchesLogNExact ? 'Sesuai' : 'Perlu Cek'}</strong></span>
      </div>
      <div class="verdict-callout">
        <p><strong>Verifikasi Teori O(log n):</strong> ${escapeHtml(analysis.theoryAlignmentText)}</p>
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
    // Ambil gambar langsung dari instance grafik yang sudah terender (tanpa menghancurkan/mengulang animasi)
    const chartImages = {
      runtime: global.BSA.Charts.getChartImageDataUrl('runtimeChart'),
      comparison: global.BSA.Charts.getChartImageDataUrl('comparisonChart'),
      scenario: global.BSA.Charts.getChartImageDataUrl('scenarioChart'),
    };
    global.BSA.Analysis.openPrintableReport(
      AppState.datasetStats,
      AppState.benchmarkResults,
      AppState.activeMetric,
      chartImages
    );
  }

  /* ========================================================================
     Pengikatan Event Interaktif
     ======================================================================== */
  function bindEvents() {
    $('csvFileInput').addEventListener('change', handleFileUpload);

    document.querySelectorAll('label[for="csvFileInput"]').forEach((lbl) => {
      lbl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          $('csvFileInput').click();
        }
      });
    });

    // Bilah Pencarian Cepat di Hero -> Sinkronkan & Jalankan Simulasi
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

    // Eksplorasi Dataset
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

    // Simulasi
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

    // Tekan Enter pada kotak Ukuran Input untuk langsung menjalankan pengujian
    $('benchInputSizes').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleRunBenchmark();
      }
    });

    // Pengujian & Visualisasi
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

    // Ekspor & Laporan
    $('exportCsvBtn').addEventListener('click', () =>
      global.BSA.Analysis.downloadBenchmarkCSV(AppState.benchmarkResults)
    );
    $('printReportBtn').addEventListener('click', handlePrintReport);
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyBrandConfig();
    initScrollSpy();
    bindEvents();
    initDefaultDataset();
  });
})(window);
