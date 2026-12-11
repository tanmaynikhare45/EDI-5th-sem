// backend/src/services/medicalComparisonService.js

// Exact deterministic conversions only (same physical quantity)
const UNIT_CONVERSIONS = {
  hemoglobin: {
    baseUnit: 'g/dL',
    factors: {
      'g/dl': 1,
      'gm/dl': 1,
      'g/l': 0.1,
    },
  },
  glucose_fasting: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 18.0182,
    },
  },
  glucose_pp: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 18.0182,
    },
  },
  glucose_random: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 18.0182,
    },
  },
  total_cholesterol: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 38.67,
    },
  },
  ldl_cholesterol: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 38.67,
    },
  },
  hdl_cholesterol: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 38.67,
    },
  },
  triglycerides: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'mmol/l': 88.57,
    },
  },
  creatinine: {
    baseUnit: 'mg/dL',
    factors: {
      'mg/dl': 1,
      'umol/l': 1 / 88.4,
    },
  },
};

function normalizeUnitKey(unit) {
  return String(unit || '').trim().toLowerCase();
}

function convertToCompatibleUnit(canonicalKey, value, unitA, unitB) {
  const normA = normalizeUnitKey(unitA);
  const normB = normalizeUnitKey(unitB);

  if (!normA && !normB) {
    return { compatible: true, targetUnit: '', valueA: value.a, valueB: value.b, converted: false };
  }
  if (!normA || !normB) {
    return {
      compatible: false,
      reason: `Missing unit on one measurement ("${unitA || 'none'}" vs "${unitB || 'none'}")`,
    };
  }
  if (normA === normB) {
    return { compatible: true, targetUnit: unitB || unitA, valueA: value.a, valueB: value.b, converted: false };
  }

  const rule = UNIT_CONVERSIONS[canonicalKey];
  if (rule && rule.factors[normA] && rule.factors[normB]) {
    const baseA = value.a * rule.factors[normA];
    const baseB = value.b * rule.factors[normB];
    const normValueA = Number(baseA.toFixed(2));
    const normValueB = Number(baseB.toFixed(2));
    return {
      compatible: true,
      targetUnit: rule.baseUnit,
      valueA: normValueA,
      valueB: normValueB,
      converted: true,
      normalizationNote: `Normalized "${value.a} ${unitA}" and "${value.b} ${unitB}" to ${rule.baseUnit}`,
    };
  }

  return {
    compatible: false,
    reason: `Incompatible units ("${unitA}" vs "${unitB}") — cannot be safely normalized onto a single clinical scale.`,
  };
}

function evaluateTransparentFlags(prevVal, latestVal, percentChange, latestMeasurement) {
  const flags = [];

  if (latestMeasurement.status === 'high') {
    flags.push({
      code: 'above_reference_range',
      severity: 'attention',
      message: `Above extracted reference range (${latestMeasurement.referenceRange || 'upper limit'})`,
    });
  } else if (latestMeasurement.status === 'low') {
    flags.push({
      code: 'below_reference_range',
      severity: 'attention',
      message: `Below extracted reference range (${latestMeasurement.referenceRange || 'lower limit'})`,
    });
  }

  if (percentChange !== null && Math.abs(percentChange) >= 15) {
    flags.push({
      code: 'notable_shift',
      severity: 'info',
      message: `${Math.abs(percentChange).toFixed(1)}% ${percentChange > 0 ? 'increase' : 'decrease'} between compared reports (rule threshold: >=15%)`,
    });
  }

  if (latestMeasurement.needsVerification && !latestMeasurement.verified) {
    flags.push({
      code: 'unverified_measurement',
      severity: 'warning',
      message: 'Measurement is pending manual verification',
    });
  }

  return flags;
}

function compareTwoReports(baseRecord, targetRecord) {
  // Ensure chronological order if dates differ (base = earlier, target = later)
  const baseTime = new Date(baseRecord.reportDate || baseRecord.createdAt).getTime();
  const targetTime = new Date(targetRecord.reportDate || targetRecord.createdAt).getTime();
  const [earlier, later] = baseTime <= targetTime ? [baseRecord, targetRecord] : [targetRecord, baseRecord];

  const earlierMap = new Map();
  for (const m of earlier.measurements || []) {
    earlierMap.set(m.canonicalKey || m.label.toLowerCase(), m);
  }

  const laterMap = new Map();
  for (const m of later.measurements || []) {
    laterMap.set(m.canonicalKey || m.label.toLowerCase(), m);
  }

  const comparisons = [];
  const incompatible = [];
  const missingFromEarlier = [];
  const missingFromLater = [];

  for (const prevM of earlier.measurements || []) {
    const key = prevM.canonicalKey || prevM.label.toLowerCase();
    if (!laterMap.has(key)) {
      missingFromLater.push({
        canonicalKey: key,
        label: prevM.label,
        value: prevM.value,
        unit: prevM.unit,
        presentIn: earlier.title,
        presentDate: earlier.reportDate,
        missingFrom: later.title,
        missingDate: later.reportDate,
        reason: `Recorded in "${earlier.title}" (${earlier.reportDate}) as ${prevM.value} ${prevM.unit || ''}, but absent from "${later.title}" (${later.reportDate}).`,
      });
    }
  }

  for (const latestM of later.measurements || []) {
    const key = latestM.canonicalKey || latestM.label.toLowerCase();
    const prevM = earlierMap.get(key);
    if (!prevM) {
      missingFromEarlier.push({
        canonicalKey: key,
        label: latestM.label,
        value: latestM.value,
        unit: latestM.unit,
        presentIn: later.title,
        presentDate: later.reportDate,
        missingFrom: earlier.title,
        missingDate: earlier.reportDate,
        reason: `Recorded in "${later.title}" (${later.reportDate}) as ${latestM.value} ${latestM.unit || ''}, but absent from "${earlier.title}" (${earlier.reportDate}).`,
      });
      continue;
    }

    const compat = convertToCompatibleUnit(
      key,
      { a: Number(prevM.value), b: Number(latestM.value) },
      prevM.unit,
      latestM.unit
    );

    if (!compat.compatible) {
      incompatible.push({
        canonicalKey: key,
        label: latestM.label,
        previousValue: prevM.value,
        previousUnit: prevM.unit,
        latestValue: latestM.value,
        latestUnit: latestM.unit,
        reason: compat.reason,
      });
      continue;
    }

    const absoluteChange = Number((compat.valueB - compat.valueA).toFixed(2));
    const percentChange =
      compat.valueA !== 0 ? Number(((absoluteChange / compat.valueA) * 100).toFixed(1)) : null;

    let direction = 'unchanged';
    if (absoluteChange > 0) direction = 'increased';
    else if (absoluteChange < 0) direction = 'decreased';

    const flags = evaluateTransparentFlags(compat.valueA, compat.valueB, percentChange, latestM);

    comparisons.push({
      canonicalKey: key,
      label: latestM.label,
      unit: compat.targetUnit,
      unitConverted: compat.converted,
      normalizationNote: compat.normalizationNote || '',
      previousValue: compat.valueA,
      previousRaw: `${prevM.value} ${prevM.unit}`.trim(),
      latestValue: compat.valueB,
      latestRaw: `${latestM.value} ${latestM.unit}`.trim(),
      absoluteChange,
      percentChange,
      direction,
      status: latestM.status || 'unknown',
      referenceRange: latestM.referenceRange || prevM.referenceRange || '',
      flags,
    });
  }

  return {
    earlierReport: {
      _id: earlier._id,
      title: earlier.title,
      reportDate: earlier.reportDate,
      labName: earlier.labName,
      sourceFile: earlier.sourceFile || {},
    },
    laterReport: {
      _id: later._id,
      title: later.title,
      reportDate: later.reportDate,
      labName: later.labName,
      sourceFile: later.sourceFile || {},
    },
    comparableCount: comparisons.length,
    incompatibleCount: incompatible.length,
    missingCount: missingFromEarlier.length + missingFromLater.length,
    comparisons,
    incompatible,
    missingFromEarlier,
    missingFromLater,
    disclaimer:
      'Comparison rules flag numerical shifts >=15% or values outside extracted reference ranges for physician review. These flags are not a medical diagnosis.',
  };
}

function buildTimelineData(records) {
  const chronological = [...(records || [])].sort(
    (a, b) => new Date(a.reportDate || a.createdAt) - new Date(b.reportDate || b.createdAt)
  );

  const seriesMap = new Map();

  for (const rec of chronological) {
    for (const m of rec.measurements || []) {
      const key = m.canonicalKey || m.label.toLowerCase();
      const unitNorm = normalizeUnitKey(m.unit);
      // Group series by canonicalKey + unitNorm (or convertible to baseUnit) so charts never mix incompatible units
      const rule = UNIT_CONVERSIONS[key];
      let seriesUnit = m.unit || '';
      let plotValue = Number(m.value);
      let seriesId = `${key}::${unitNorm || 'unitless'}`;

      if (rule && rule.factors[unitNorm]) {
        seriesUnit = rule.baseUnit;
        plotValue = Number((plotValue * rule.factors[unitNorm]).toFixed(2));
        seriesId = `${key}::${rule.baseUnit.toLowerCase()}`;
      }

      if (!seriesMap.has(seriesId)) {
        seriesMap.set(seriesId, {
          seriesId,
          canonicalKey: key,
          label: m.label,
          unit: seriesUnit,
          points: [],
        });
      }

      seriesMap.get(seriesId).points.push({
        recordId: rec._id,
        reportTitle: rec.title,
        reportDate: rec.reportDate,
        value: plotValue,
        rawValue: m.value,
        rawUnit: m.unit,
        status: m.status,
        referenceRange: m.referenceRange,
        verified: Boolean(m.verified || !m.needsVerification),
      });
    }
  }

  return {
    timeline: chronological.map((r) => ({
      _id: r._id,
      title: r.title,
      reportType: r.reportType,
      reportDate: r.reportDate,
      labName: r.labName,
      needsVerification: r.needsVerification,
      measurementCount: (r.measurements || []).length,
      flaggedCount: (r.measurements || []).filter((m) => m.status === 'high' || m.status === 'low').length,
      measurements: r.measurements || [],
      sourceFile: r.sourceFile || {},
    })),
    biomarkerSeries: Array.from(seriesMap.values()),
  };
}

module.exports = {
  compareTwoReports,
  buildTimelineData,
};
