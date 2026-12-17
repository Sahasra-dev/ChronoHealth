import pretrainedModel from "./pretrainedModel.js";

const MOOD_TO_SCORE = {
  Anxious: 1,
  Low: 2,
  Okay: 3,
  Good: 4,
  Great: 5,
};

const STRESS_TO_SCORE = {
  Low: 1,
  Moderate: 2,
  Varies: 2,
  "Prefer not to say": 2,
  High: 3,
};

const CAFFEINE_TO_SCORE = {
  Never: 0,
  None: 0,
  Rarely: 0,
  Occasionally: 1,
  Sometimes: 1,
  Moderate: 1,
  Daily: 1.5,
  High: 2,
  "Multiple cups daily": 2,
};

const ACTIVITY_TO_SCORE = {
  Sedentary: 1,
  Low: 1,
  Light: 1.5,
  Moderate: 2,
  Active: 2.5,
  High: 3,
  Very: 3,
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "just",
  "after", "before", "about", "into", "very", "feel", "felt", "today",
  "hour", "hours", "been", "when", "then", "also", "some", "more", "had",
]);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function sigmoid(z) {
  if (z >= 35) return 1 - 1e-15;
  if (z <= -35) return 1e-15;
  return 1 / (1 + Math.exp(-z));
}

export function parseLogDate(rawValue) {
  if (!rawValue) return null;
  if (rawValue instanceof Date) {
    return Number.isNaN(rawValue.getTime()) ? null : rawValue;
  }

  const text = String(rawValue).trim();
  const dmyMatch = text.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmyMatch) {
    const [, dd, mm, yyyy, hh = "12", mi = "0", ss = "0"] = dmyMatch;
    const parsed = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss)
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function encodeProfileContext(profile = {}) {
  const usualSleepNum = Number(profile.usualSleep);
  const usualSleep =
    Number.isFinite(usualSleepNum) && usualSleepNum > 0
      ? clamp(usualSleepNum, 4, 11)
      : 7.5;

  const stressScore = STRESS_TO_SCORE[profile.stressLevel] ?? 2;
  const caffeineScore = CAFFEINE_TO_SCORE[profile.caffeine] ?? 1;
  const activityScore = ACTIVITY_TO_SCORE[profile.activityLevel] ?? 2;

  return { usualSleep, stressScore, caffeineScore, activityScore };
}

function sortLogsChronologically(logs = []) {
  return [...logs]
    .map((log, index) => ({
      log,
      ts: parseLogDate(log.date || log.logged_at || log.created_at)?.getTime() ?? index,
    }))
    .sort((a, b) => a.ts - b.ts)
    .map((entry) => entry.log);
}

/**
 * Extract the 10 standardized features aligned with pretrainedModel.json
 * for a single target point given preceding logs and lifestyle context.
 */
function buildFeatureVector(historyLogs, currentInput, profile = {}) {
  const ctx = encodeProfileContext(profile);

  const sleepRaw = currentInput.sleep;
  const sleepParsed =
    sleepRaw !== "" && sleepRaw !== null && sleepRaw !== undefined
      ? Number(sleepRaw)
      : NaN;
  const sleepHours =
    Number.isFinite(sleepParsed) && sleepParsed >= 0
      ? clamp(sleepParsed, 0, 14)
      : ctx.usualSleep;

  const sleepDeficit = Math.max(0, ctx.usualSleep - sleepHours);
  const moodScore = MOOD_TO_SCORE[currentInput.mood] ?? 3;

  const validIntensities = historyLogs
    .map((l) => Number(l.intensity))
    .filter((v) => Number.isFinite(v) && v > 0);

  const recentSlice = validIntensities.slice(-3);
  const recentAvg = recentSlice.length
    ? recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length
    : 4.8;

  const prevSlice = validIntensities.slice(-6, -3);
  const prevAvg = prevSlice.length
    ? prevSlice.reduce((a, b) => a + b, 0) / prevSlice.length
    : recentAvg;
  const momentum = clamp(recentAvg - prevAvg, -4, 4);

  const stressScore =
    currentInput.stressLevel !== undefined
      ? STRESS_TO_SCORE[currentInput.stressLevel] ?? ctx.stressScore
      : ctx.stressScore;

  const refDate = parseLogDate(currentInput.date) || new Date();
  const hour =
    currentInput.timeBucket !== undefined
      ? currentInput.timeBucket === "Evening" || currentInput.timeBucket === "Night"
        ? 20
        : 10
      : refDate.getHours();
  const isEveningOrNight = hour >= 17 || hour < 5 ? 1 : 0;
  const dayOfWeek = refDate.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6 ? 1 : 0;

  return [
    sleepHours,
    sleepDeficit,
    moodScore,
    recentAvg,
    momentum,
    stressScore,
    ctx.caffeineScore,
    ctx.activityScore,
    isEveningOrNight,
    isWeekend,
  ];
}

function standardizeVector(rawVec) {
  const { means, stds } = pretrainedModel.scaler;
  return rawVec.map((val, idx) => (val - means[idx]) / (stds[idx] || 1));
}

function dot(weights, features) {
  let total = 0;
  for (let i = 0; i < weights.length; i += 1) {
    total += weights[i] * features[i];
  }
  return total;
}

/**
 * Fine-tune the pretrained Ridge Regressor & Logistic Classifier on the user's
 * personal symptom history using L2-proximal transfer learning:
 *   Loss(w) = DataLoss(w) + (lambda / 2) * ||w - w_prior||^2
 */
export function trainPersonalTransferModel(recentLogs = [], profile = {}, epochs = 140) {
  const ordered = sortLogsChronologically(recentLogs).filter((log) => {
    const val = Number(log.intensity);
    return Number.isFinite(val) && val >= 1 && val <= 10;
  });

  const priorReg = pretrainedModel.intensity_regressor;
  const priorCls = pretrainedModel.flare_classifier;

  const samples = ordered.map((log, idx) => {
    const history = ordered.slice(0, idx);
    const rawVec = buildFeatureVector(history, log, profile);
    const x = standardizeVector(rawVec);
    const yIntensity = Number(log.intensity);
    const yFlare = yIntensity >= priorCls.threshold_intensity ? 1 : 0;
    return { x, yIntensity, yFlare };
  });

  if (samples.length < 3) {
    return {
      mode: "pretrained",
      personalSampleCount: samples.length,
      epochsRun: 0,
      regBias: priorReg.bias,
      regWeights: [...priorReg.weights],
      clsBias: priorCls.bias,
      clsWeights: [...priorCls.weights],
      personalMae: null,
      baselineMae: samples.length
        ? Number(
            (
              samples.reduce(
                (acc, s) =>
                  acc + Math.abs(clamp(priorReg.bias + dot(priorReg.weights, s.x), 1, 10) - s.yIntensity),
                0
              ) / samples.length
            ).toFixed(2)
          )
        : null,
      lossReductionPct: 0,
    };
  }

  let regBias = priorReg.bias;
  const regWeights = [...priorReg.weights];
  let clsBias = priorCls.bias;
  const clsWeights = [...priorCls.weights];

  // Proximal strength shrinks gently as the user collects more logs
  const transferLambda = clamp(2.4 / Math.sqrt(samples.length), 0.35, 1.35);
  const regLr = 0.08;
  const clsLr = 0.12;
  const n = samples.length;
  const dim = regWeights.length;

  const computeRegMse = (b, w) =>
    samples.reduce((acc, s) => {
      const err = b + dot(w, s.x) - s.yIntensity;
      return acc + err * err;
    }, 0) / n;

  const initialLoss = computeRegMse(regBias, regWeights);
  const baselineMae =
    samples.reduce(
      (acc, s) =>
        acc + Math.abs(clamp(priorReg.bias + dot(priorReg.weights, s.x), 1, 10) - s.yIntensity),
      0
    ) / n;

  for (let ep = 0; ep < epochs; ep += 1) {
    let gradRegB = 0;
    const gradRegW = new Array(dim).fill(0);
    let gradClsB = 0;
    const gradClsW = new Array(dim).fill(0);

    for (let i = 0; i < n; i += 1) {
      const { x, yIntensity, yFlare } = samples[i];
      const regErr = regBias + dot(regWeights, x) - yIntensity;
      gradRegB += regErr;
      for (let j = 0; j < dim; j += 1) {
        gradRegW[j] += regErr * x[j];
      }

      const clsProb = sigmoid(clsBias + dot(clsWeights, x));
      const clsErr = clsProb - yFlare;
      gradClsB += clsErr;
      for (let j = 0; j < dim; j += 1) {
        gradClsW[j] += clsErr * x[j];
      }
    }

    regBias -= regLr * (gradRegB / n + transferLambda * 0.25 * (regBias - priorReg.bias));
    clsBias -= clsLr * (gradClsB / n + transferLambda * 0.25 * (clsBias - priorCls.bias));

    for (let j = 0; j < dim; j += 1) {
      regWeights[j] -=
        regLr * (gradRegW[j] / n + transferLambda * (regWeights[j] - priorReg.weights[j]));
      clsWeights[j] -=
        clsLr * (gradClsW[j] / n + transferLambda * (clsWeights[j] - priorCls.weights[j]));
    }
  }

  const finalLoss = computeRegMse(regBias, regWeights);
  const personalMae =
    samples.reduce(
      (acc, s) => acc + Math.abs(clamp(regBias + dot(regWeights, s.x), 1, 10) - s.yIntensity),
      0
    ) / n;

  const lossReductionPct =
    initialLoss > 1e-6
      ? Number(clamp(((initialLoss - finalLoss) / initialLoss) * 100, 0, 99).toFixed(1))
      : 0;

  return {
    mode: "personalized",
    personalSampleCount: n,
    epochsRun: epochs,
    regBias,
    regWeights,
    clsBias,
    clsWeights,
    personalMae: Number(personalMae.toFixed(2)),
    baselineMae: Number(baselineMae.toFixed(2)),
    lossReductionPct,
  };
}

/**
 * Predict next-episode symptom intensity, flare-up probability, and per-feature
 * additive contributions (explainable ML).
 */
export function predictHealthForecast(model, recentLogs = [], scenario = {}, profile = {}) {
  const ordered = sortLogsChronologically(recentLogs);
  const latestLog = ordered[ordered.length - 1] || {};

  const mergedInput = {
    sleep: scenario.sleep ?? latestLog.sleep ?? encodeProfileContext(profile).usualSleep,
    mood: scenario.mood ?? latestLog.mood ?? "Okay",
    stressLevel: scenario.stressLevel ?? profile.stressLevel ?? "Moderate",
    timeBucket: scenario.timeBucket,
    date: scenario.date || new Date().toISOString(),
  };

  const rawVec = buildFeatureVector(ordered, mergedInput, profile);
  const scaledVec = standardizeVector(rawVec);

  const predictedIntensity = clamp(
    model.regBias + dot(model.regWeights, scaledVec),
    1,
    10
  );
  const flareProbability = sigmoid(model.clsBias + dot(model.clsWeights, scaledVec));

  let riskLevel = "Low";
  if (flareProbability >= 0.6 || predictedIntensity >= 6.8) {
    riskLevel = "High";
  } else if (flareProbability >= 0.35 || predictedIntensity >= 5.0) {
    riskLevel = "Moderate";
  }

  const contributions = pretrainedModel.feature_names
    .map((name, idx) => {
      const impact = model.regWeights[idx] * scaledVec[idx];
      return {
        feature: name,
        label: pretrainedModel.feature_labels[name] || name,
        rawValue: Number(rawVec[idx].toFixed(2)),
        impact: Number(impact.toFixed(2)),
      };
    })
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    predictedIntensity: Number(predictedIntensity.toFixed(1)),
    flareProbabilityPct: Math.round(flareProbability * 100),
    riskLevel,
    contributions,
    inputSnapshot: {
      sleep: Number(rawVec[0].toFixed(1)),
      mood: mergedInput.mood,
      stressLevel: mergedInput.stressLevel,
      recentAvgIntensity: Number(rawVec[3].toFixed(1)),
    },
  };
}

/**
 * Naive Bayes classifier estimating which specific symptom is most likely
 * given current sleep bucket, mood, and time-of-day.
 */
export function predictLikelySymptoms(recentLogs = [], scenario = {}) {
  if (!recentLogs.length) {
    return [];
  }

  const sleepVal = Number(scenario.sleep);
  const targetSleepBucket =
    Number.isFinite(sleepVal) && sleepVal < 6.5 ? "low_sleep" : "adequate_sleep";
  const targetMood = scenario.mood || "Okay";

  const symptomCounts = {};
  const featureCounts = {};

  recentLogs.forEach((log) => {
    const symptom = String(log.symptom || "Symptom").trim() || "Symptom";
    symptomCounts[symptom] = (symptomCounts[symptom] || 0) + 1;

    const logSleep = Number(log.sleep);
    const sBucket =
      Number.isFinite(logSleep) && logSleep < 6.5 ? "low_sleep" : "adequate_sleep";
    const mKey = String(log.mood || "Okay");

    featureCounts[symptom] = featureCounts[symptom] || { sleep: {}, mood: {} };
    featureCounts[symptom].sleep[sBucket] =
      (featureCounts[symptom].sleep[sBucket] || 0) + 1;
    featureCounts[symptom].mood[mKey] =
      (featureCounts[symptom].mood[mKey] || 0) + 1;
  });

  const totalLogs = recentLogs.length;
  const numClasses = Object.keys(symptomCounts).length;

  const logScores = Object.entries(symptomCounts).map(([symptom, count]) => {
    const prior = (count + 1) / (totalLogs + numClasses);
    const sleepLikelihood =
      ((featureCounts[symptom].sleep[targetSleepBucket] || 0) + 1) / (count + 2);
    const moodLikelihood =
      ((featureCounts[symptom].mood[targetMood] || 0) + 1) / (count + 5);

    return {
      symptom,
      score: Math.log(prior) + Math.log(sleepLikelihood) + Math.log(moodLikelihood),
      occurrences: count,
    };
  });

  const maxLog = Math.max(...logScores.map((s) => s.score));
  const exps = logScores.map((s) => ({
    ...s,
    weight: Math.exp(s.score - maxLog),
  }));
  const sumExp = exps.reduce((acc, item) => acc + item.weight, 0) || 1;

  return exps
    .map((item) => ({
      symptom: item.symptom,
      probabilityPct: Math.round((item.weight / sumExp) * 100),
      occurrences: item.occurrences,
    }))
    .sort((a, b) => b.probabilityPct - a.probabilityPct)
    .slice(0, 4);
}

/**
 * Extract trigger keywords from user notes ranked by average intensity lift.
 */
export function extractNoteTriggers(recentLogs = []) {
  const validLogs = recentLogs.filter(
    (l) => String(l.notes || "").trim() && Number.isFinite(Number(l.intensity))
  );
  if (!validLogs.length) return [];

  const globalMean =
    validLogs.reduce((acc, l) => acc + Number(l.intensity), 0) / validLogs.length;

  const tokenStats = {};
  validLogs.forEach((log) => {
    const intensity = Number(log.intensity);
    const words = new Set(
      String(log.notes)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+(?:am|pm|hr|hrs)?$/.test(w))
    );
    words.forEach((word) => {
      if (!tokenStats[word]) {
        tokenStats[word] = { count: 0, sumIntensity: 0 };
      }
      tokenStats[word].count += 1;
      tokenStats[word].sumIntensity += intensity;
    });
  });

  return Object.entries(tokenStats)
    .map(([keyword, st]) => {
      const avg = st.sumIntensity / st.count;
      return {
        keyword,
        count: st.count,
        avgIntensity: Number(avg.toFixed(1)),
        lift: Number((avg - globalMean).toFixed(1)),
      };
    })
    .sort((a, b) => b.lift - a.lift || b.count - a.count)
    .slice(0, 5);
}

/**
 * Detect whether the most recent symptom intensity represents an EWMA spike.
 */
export function detectIntensityAnomaly(recentLogs = []) {
  const ordered = sortLogsChronologically(recentLogs)
    .map((l) => Number(l.intensity))
    .filter((v) => Number.isFinite(v) && v > 0);

  if (ordered.length < 4) {
    return { isSpike: false, zScore: 0, ewma: ordered[ordered.length - 1] ?? null };
  }

  const history = ordered.slice(0, -1);
  const latest = ordered[ordered.length - 1];
  let ewma = history[0];
  const alpha = 0.35;
  for (let i = 1; i < history.length; i += 1) {
    ewma = alpha * history[i] + (1 - alpha) * ewma;
  }

  const mean = history.reduce((a, b) => a + b, 0) / history.length;
  const variance =
    history.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / history.length;
  const std = Math.max(0.75, Math.sqrt(variance));
  const zScore = (latest - ewma) / std;

  return {
    isSpike: zScore >= 1.35 && latest >= 6,
    zScore: Number(zScore.toFixed(2)),
    ewma: Number(ewma.toFixed(1)),
    latest,
  };
}

export function getBaselineMetadata() {
  return {
    modelName: pretrainedModel.model_name,
    version: pretrainedModel.version,
    algorithm: pretrainedModel.algorithm,
    cvMetrics: pretrainedModel.cv_metrics,
  };
}
