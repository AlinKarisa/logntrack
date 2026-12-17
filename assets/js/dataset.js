/**
 * dataset.js
 * Modul pembacaan CSV (PapaParse), perhitungan jarak Haversine, preprocessing,
 * validasi kolom asli, dan pengurutan data untuk Binary Search Analyzer.
 */
(function (global) {
  'use strict';

  const EARTH_RADIUS_KM = 6371.0;
  const MAX_VALID_LOCAL_DISTANCE_KM = 100.0;

  const REQUIRED_COLUMNS = [
    'Order_ID',
    'Store_Latitude',
    'Store_Longitude',
    'Drop_Latitude',
    'Drop_Longitude',
    'Delivery_Time',
  ];

  /**
   * Memeriksa apakah sebuah nilai sel CSV dianggap kosong atau NaN.
   * @param {*} val
   * @returns {boolean}
   */
  function isMissingValue(val) {
    if (val === undefined || val === null) return true;
    const str = String(val).trim().toLowerCase();
    return str === '' || str === 'nan' || str === 'null' || str === 'none' || str === 'undefined';
  }

  /**
   * Mengonversi nilai string/number menjadi angka finite atau null jika tidak valid.
   * @param {*} val
   * @returns {number|null}
   */
  function parseNumeric(val) {
    if (isMissingValue(val)) return null;
    const num = Number(String(val).trim());
    return Number.isFinite(num) ? num : null;
  }

  /**
   * Menghitung jarak garis besar (great-circle distance) antara dua koordinat
   * menggunakan rumus Haversine dalam satuan kilometer (dibulatkan 2 desimal).
   *
   * @param {number} lat1
   * @param {number} lon1
   * @param {number} lat2
   * @param {number} lon2
   * @returns {number} Jarak dalam kilometer (km)
   */
  function haversineDistance(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const radLat1 = toRad(lat1);
    const radLat2 = toRad(lat2);

    const sinDLat = Math.sin(dLat / 2);
    const sinDLon = Math.sin(dLon / 2);
    const a = sinDLat * sinDLat + Math.cos(radLat1) * Math.cos(radLat2) * sinDLon * sinDLon;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const rawKm = EARTH_RADIUS_KM * c;

    return Math.round(rawKm * 100) / 100;
  }

  /**
   * Menormalisasi teks kategorikal (trim spasi & ubah nilai kosong/NaN menjadi 'N/A').
   * @param {*} val
   * @returns {{ value: string, wasNormalized: boolean }}
   */
  function cleanText(val) {
    if (isMissingValue(val)) {
      return { value: 'N/A', wasNormalized: true };
    }
    return { value: String(val).trim(), wasNormalized: false };
  }

  /**
   * Melakukan preprocessing terhadap baris mentah hasil parsing CSV.
   *
   * Aturan preprocessing:
   * 1. Validasi keberadaan kolom wajib.
   * 2. Trim seluruh nilai teks; normalisasi kolom non-key yang kosong menjadi 'N/A' / null.
   * 3. Buang baris jika Order_ID kosong, Delivery_Time <= 0 / bukan angka, atau koordinat tidak valid.
   * 4. Buang baris dengan koordinat placeholder (0, 0).
   * 5. Hitung jarak Haversine (km) jika belum ada kolom Distance numerik yang valid;
   *    buang anomali jarak pengiriman lokal > 100 km (mis. akibat tanda negatif koordinat).
   *
   * @param {Array<Object>} rawRows
   * @param {Array<string>} detectedColumns
   * @param {string} [sourceName='amazon_delivery.csv']
   * @returns {{ records: Array<Object>, stats: Object }}
   */
  function preprocessRows(rawRows, detectedColumns, sourceName) {
    const columns = Array.isArray(detectedColumns) && detectedColumns.length > 0
      ? detectedColumns
      : rawRows.length > 0
        ? Object.keys(rawRows[0])
        : [];

    const missingRequired = REQUIRED_COLUMNS.filter((col) => !columns.includes(col));
    if (missingRequired.length > 0) {
      throw new Error(
        `Struktur CSV tidak sesuai. Kolom wajib yang tidak ditemukan: ${missingRequired.join(', ')}`
      );
    }

    const hasDirectDistance = columns.includes('Distance');
    const records = [];

    const reasons = {
      missingOrInvalidKey: 0,
      zeroCoordinates: 0,
      invalidGeoRange: 0,
      anomalousDistance: 0,
    };

    let normalizedNonKeyRows = 0;
    const uniqueDeliveryTimes = new Set();
    const uniqueDistances = new Set();
    let minDeliveryTime = Infinity;
    let maxDeliveryTime = -Infinity;
    let minDistance = Infinity;
    let maxDistance = -Infinity;

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || typeof row !== 'object') {
        reasons.missingOrInvalidKey++;
        continue;
      }

      const orderId = isMissingValue(row.Order_ID) ? '' : String(row.Order_ID).trim();
      const deliveryTime = parseNumeric(row.Delivery_Time);
      const storeLat = parseNumeric(row.Store_Latitude);
      const storeLon = parseNumeric(row.Store_Longitude);
      const dropLat = parseNumeric(row.Drop_Latitude);
      const dropLon = parseNumeric(row.Drop_Longitude);

      if (
        !orderId ||
        deliveryTime === null ||
        deliveryTime <= 0 ||
        storeLat === null ||
        storeLon === null ||
        dropLat === null ||
        dropLon === null
      ) {
        reasons.missingOrInvalidKey++;
        continue;
      }

      if (
        storeLat < -90 || storeLat > 90 ||
        dropLat < -90 || dropLat > 90 ||
        storeLon < -180 || storeLon > 180 ||
        dropLon < -180 || dropLon > 180
      ) {
        reasons.invalidGeoRange++;
        continue;
      }

      if ((storeLat === 0 && storeLon === 0) || (dropLat === 0 && dropLon === 0)) {
        reasons.zeroCoordinates++;
        continue;
      }

      let distance = hasDirectDistance ? parseNumeric(row.Distance) : null;
      if (distance === null) {
        distance = haversineDistance(storeLat, storeLon, dropLat, dropLon);
      } else {
        distance = Math.round(distance * 100) / 100;
      }

      if (distance <= 0 || distance > MAX_VALID_LOCAL_DISTANCE_KM) {
        reasons.anomalousDistance++;
        continue;
      }

      let rowHadNormalizedNonKey = false;
      const agentAge = parseNumeric(row.Agent_Age);
      const agentRating = parseNumeric(row.Agent_Rating);
      if (agentRating === null) rowHadNormalizedNonKey = true;

      const orderDate = cleanText(row.Order_Date);
      const orderTime = cleanText(row.Order_Time);
      const pickupTime = cleanText(row.Pickup_Time);
      const weather = cleanText(row.Weather);
      const traffic = cleanText(row.Traffic);
      const vehicle = cleanText(row.Vehicle);
      const area = cleanText(row.Area);
      const category = cleanText(row.Category);

      if (
        orderTime.wasNormalized ||
        weather.wasNormalized ||
        traffic.wasNormalized ||
        orderDate.wasNormalized
      ) {
        rowHadNormalizedNonKey = true;
      }
      if (rowHadNormalizedNonKey) {
        normalizedNonKeyRows++;
      }

      const cleanRecord = {
        Order_ID: orderId,
        Agent_Age: agentAge,
        Agent_Rating: agentRating,
        Store_Latitude: storeLat,
        Store_Longitude: storeLon,
        Drop_Latitude: dropLat,
        Drop_Longitude: dropLon,
        Order_Date: orderDate.value,
        Order_Time: orderTime.value,
        Pickup_Time: pickupTime.value,
        Weather: weather.value,
        Traffic: traffic.value,
        Vehicle: vehicle.value,
        Area: area.value,
        Delivery_Time: deliveryTime,
        Distance: distance,
        Category: category.value,
      };

      records.push(cleanRecord);

      uniqueDeliveryTimes.add(deliveryTime);
      uniqueDistances.add(distance);
      if (deliveryTime < minDeliveryTime) minDeliveryTime = deliveryTime;
      if (deliveryTime > maxDeliveryTime) maxDeliveryTime = deliveryTime;
      if (distance < minDistance) minDistance = distance;
      if (distance > maxDistance) maxDistance = distance;
    }

    const rawCount = rawRows.length;
    const validCount = records.length;
    const droppedCount = rawCount - validCount;

    const stats = {
      sourceName: sourceName || 'amazon_delivery.csv',
      detectedColumns: columns,
      distanceCalculatedViaHaversine: !hasDirectDistance,
      rawCount,
      validCount,
      droppedCount,
      validPercentage: rawCount > 0 ? Math.round((validCount / rawCount) * 10000) / 100 : 0,
      normalizedNonKeyRows,
      reasons,
      deliveryTimeRange: validCount > 0
        ? { min: minDeliveryTime, max: maxDeliveryTime, uniqueCount: uniqueDeliveryTimes.size }
        : { min: 0, max: 0, uniqueCount: 0 },
      distanceRange: validCount > 0
        ? { min: minDistance, max: maxDistance, uniqueCount: uniqueDistances.size }
        : { min: 0, max: 0, uniqueCount: 0 },
    };

    return { records, stats };
  }

  /**
   * Mengurutkan salinan array secara ascending berdasarkan key ('Delivery_Time' atau 'Distance')
   * dengan tie-breaker deterministik berdasarkan Order_ID.
   *
   * @param {Array<Object>} records
   * @param {'Delivery_Time'|'Distance'} key
   * @returns {Array<Object>}
   */
  function sortRecords(records, key) {
    const copy = records.slice();
    copy.sort((a, b) => {
      if (a[key] !== b[key]) {
        return a[key] - b[key];
      }
      return a.Order_ID < b.Order_ID ? -1 : a.Order_ID > b.Order_ID ? 1 : 0;
    });
    return copy;
  }

  /**
   * Menghitung jumlah elemen duplikat yang cocok di sekitar indeks hasil Binary Search.
   * Fungsi ini HANYA digunakan untuk informasi tambahan pada UI Simulasi Pencarian
   * dan tidak pernah dimasukkan dalam pengukuran waktu Binary Search.
   *
   * @param {Array<Object>} sortedArr
   * @param {number} foundIndex
   * @param {string} key
   * @returns {{ count: number, firstIndex: number, lastIndex: number }}
   */
  function getDuplicateMatchRange(sortedArr, foundIndex, key) {
    if (foundIndex < 0 || foundIndex >= sortedArr.length) {
      return { count: 0, firstIndex: -1, lastIndex: -1 };
    }
    const targetVal = sortedArr[foundIndex][key];
    let firstIndex = foundIndex;
    let lastIndex = foundIndex;

    while (firstIndex > 0 && sortedArr[firstIndex - 1][key] === targetVal) {
      firstIndex--;
    }
    while (lastIndex < sortedArr.length - 1 && sortedArr[lastIndex + 1][key] === targetVal) {
      lastIndex++;
    }

    return {
      count: lastIndex - firstIndex + 1,
      firstIndex,
      lastIndex,
    };
  }

  /**
   * Memuat dan mem-parsing file CSV bawaan via fetch + PapaParse.
   *
   * @param {string} [url='./data/amazon_delivery.csv']
   * @returns {Promise<{ records: Array<Object>, stats: Object }>}
   */
  async function loadCSVFromUrl(url) {
    const targetUrl = url || './data/amazon_delivery.csv';
    const response = await fetch(targetUrl);
    if (!response.ok) {
      throw new Error(`Gagal memuat dataset dari ${targetUrl} (HTTP ${response.status}).`);
    }
    const csvText = await response.text();
    return parseCSVText(csvText, targetUrl.split('/').pop());
  }

  /**
   * Mem-parsing teks CSV menggunakan PapaParse.
   *
   * @param {string} csvText
   * @param {string} sourceName
   * @returns {Promise<{ records: Array<Object>, stats: Object }>}
   */
  function parseCSVText(csvText, sourceName) {
    return new Promise((resolve, reject) => {
      if (typeof Papa === 'undefined') {
        reject(new Error('Library PapaParse belum dimuat.'));
        return;
      }
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          try {
            const fields = (results.meta && results.meta.fields) || [];
            const processed = preprocessRows(results.data, fields, sourceName);
            resolve(processed);
          } catch (err) {
            reject(err);
          }
        },
        error: (err) => reject(err),
      });
    });
  }

  /**
   * Mem-parsing file CSV yang diunggah pengguna lewat input file.
   *
   * @param {File} file
   * @returns {Promise<{ records: Array<Object>, stats: Object }>}
   */
  function parseUploadedFile(file) {
    return new Promise((resolve, reject) => {
      if (typeof Papa === 'undefined') {
        reject(new Error('Library PapaParse belum dimuat.'));
        return;
      }
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          try {
            const fields = (results.meta && results.meta.fields) || [];
            const processed = preprocessRows(results.data, fields, file.name);
            resolve(processed);
          } catch (err) {
            reject(err);
          }
        },
        error: (err) => reject(err),
      });
    });
  }

  const api = {
    REQUIRED_COLUMNS,
    MAX_VALID_LOCAL_DISTANCE_KM,
    haversineDistance,
    preprocessRows,
    sortRecords,
    getDuplicateMatchRange,
    loadCSVFromUrl,
    parseCSVText,
    parseUploadedFile,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.BSA = global.BSA || {};
  global.BSA.Dataset = api;
})(typeof window !== 'undefined' ? window : globalThis);
