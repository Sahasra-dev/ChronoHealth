import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from "recharts";
import {
  detectIntensityAnomaly,
  extractNoteTriggers,
  getBaselineMetadata,
  predictHealthForecast,
  predictLikelySymptoms,
  trainPersonalTransferModel,
} from "../ml/symptomPredictor.js";

const MOOD_OPTIONS = ["Great", "Good", "Okay", "Low", "Anxious"];
const STRESS_OPTIONS = ["Low", "Moderate", "High"];
const TIME_OPTIONS = ["Morning", "Afternoon", "Evening", "Night"];

function riskBadgeClasses(level) {
  if (level === "High") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  if (level === "Moderate") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700";
}

function barColor(impact) {
  return impact >= 0 ? "#E11D48" : "#0D9488";
}

export default function MLForecast({
  recentLogs = [],
  profile = {},
  onNavigate,
  footer,
}) {
  const baselineMeta = useMemo(() => getBaselineMetadata(), []);
  const latestLog = recentLogs[0] || {};
  const defaultSleep = (() => {
    const fromLog = Number(latestLog.sleep);
    if (Number.isFinite(fromLog) && fromLog > 0) return fromLog;
    const fromProfile = Number(profile.usualSleep);
    if (Number.isFinite(fromProfile) && fromProfile > 0) return fromProfile;
    return 7.0;
  })();

  const [simSleep, setSimSleep] = useState(defaultSleep);
  const [simMood, setSimMood] = useState(latestLog.mood || "Okay");
  const [simStress, setSimStress] = useState(
    STRESS_OPTIONS.includes(profile.stressLevel) ? profile.stressLevel : "Moderate"
  );
  const [simTime, setSimTime] = useState("Evening");
  const [trainingEpochs, setTrainingEpochs] = useState(140);

  const trainedModel = useMemo(
    () => trainPersonalTransferModel(recentLogs, profile, trainingEpochs),
    [recentLogs, profile, trainingEpochs]
  );

  const currentForecast = useMemo(
    () => predictHealthForecast(trainedModel, recentLogs, {}, profile),
    [trainedModel, recentLogs, profile]
  );

  const simulatedForecast = useMemo(
    () =>
      predictHealthForecast(
        trainedModel,
        recentLogs,
        {
          sleep: simSleep,
          mood: simMood,
          stressLevel: simStress,
          timeBucket: simTime,
        },
        profile
      ),
    [trainedModel, recentLogs, simSleep, simMood, simStress, simTime, profile]
  );

  const likelySymptoms = useMemo(
    () =>
      predictLikelySymptoms(recentLogs, {
        sleep: simSleep,
        mood: simMood,
      }),
    [recentLogs, simSleep, simMood]
  );

  const noteTriggers = useMemo(
    () => extractNoteTriggers(recentLogs),
    [recentLogs]
  );

  const anomaly = useMemo(
    () => detectIntensityAnomaly(recentLogs),
    [recentLogs]
  );

  const intensityDelta = Number(
    (simulatedForecast.predictedIntensity - currentForecast.predictedIntensity).toFixed(1)
  );
  const riskDelta =
    simulatedForecast.flareProbabilityPct - currentForecast.flareProbabilityPct;

  const topDrivers = simulatedForecast.contributions.slice(0, 7).map((item) => ({
    name: item.label,
    impact: item.impact,
    rawValue: item.rawValue,
  }));

  const handleRetrain = () => {
    setTrainingEpochs((prev) => (prev === 140 ? 220 : 140));
  };

  return (
    <div className="min-h-full w-full bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="w-full space-y-6">
        {/* Header Banner */}
        <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold tracking-wide text-teal-700 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                CHRONOAI · TRANSFER-LEARNING ML ENGINE
              </div>

              <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                AI Symptom &amp; Flare-Up Forecast
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Combines a Python-trained clinical baseline model with live
                on-device transfer learning on your personal logs to predict
                next-episode intensity, flare-up risk, and recovery actions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  trainedModel.mode === "personalized"
                    ? "border-teal-200 bg-white text-teal-800 shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 shadow-sm"
                }`}
              >
                {trainedModel.mode === "personalized"
                  ? `Personalized on ${trainedModel.personalSampleCount} logs`
                  : `Baseline Mode (${trainedModel.personalSampleCount}/3 logs for personalization)`}
              </span>

              <button
                type="button"
                onClick={handleRetrain}
                className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
              >
                Re-train Personal Model
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
        </header>

        {/* Anomaly alert banner if recent EWMA spike detected */}
        {anomaly.isSpike && (
          <div
            role="status"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:px-6"
          >
            <div>
              <p className="text-sm font-bold text-amber-950">
                Early-Warning EWMA Spike Detected
              </p>
              <p className="mt-1 text-sm text-amber-900">
                Your latest logged intensity ({anomaly.latest}/10) is{" "}
                <strong>+{anomaly.zScore}σ</strong> above your rolling baseline (
                {anomaly.ewma}/10). Use the What-If simulator below to test
                protective sleep and stress adjustments.
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("Log Symptoms")}
                className="shrink-0 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
              >
                Log Follow-Up
              </button>
            )}
          </div>
        )}

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Current Flare-Up Risk
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-3xl font-bold text-slate-900">
                {currentForecast.flareProbabilityPct}%
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClasses(
                  currentForecast.riskLevel
                )}`}
              >
                {currentForecast.riskLevel} Risk
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Probability of intensity &ge; 6.8/10
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Predicted Next Intensity
            </p>
            <p className="mt-3 text-3xl font-bold text-teal-700">
              {currentForecast.predictedIntensity}/10
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Based on {currentForecast.inputSnapshot.sleep}h sleep &amp;{" "}
              {currentForecast.inputSnapshot.mood} mood
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Model Accuracy (5-Fold CV)
            </p>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {Math.round(baselineMeta.cvMetrics.flare_accuracy * 100)}%
            </p>
            <p className="mt-2 text-xs text-slate-500">
              ROC-AUC {baselineMeta.cvMetrics.flare_roc_auc} · R&sup2;{" "}
              {baselineMeta.cvMetrics.intensity_r2}
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Personal Fit MAE
            </p>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {trainedModel.personalMae !== null
                ? `${trainedModel.personalMae}`
                : `${baselineMeta.cvMetrics.intensity_mae}`}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {trainedModel.mode === "personalized"
                ? `Loss reduced ${trainedModel.lossReductionPct}% over ${trainedModel.epochsRun} epochs`
                : "Baseline CV MAE (log 3+ entries to personalize)"}
            </p>
          </article>
        </div>

        {/* Main Interactive Simulator + Explainability Chart */}
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
          {/* What-If Simulator */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-5">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                What-If Recovery Simulator
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Adjust tonight&apos;s sleep, mood, or stress to see live ML
                impact on your next symptom forecast.
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="ml-sim-sleep"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Planned Sleep
                  </label>
                  <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">
                    {simSleep.toFixed(1)} hrs
                  </span>
                </div>
                <input
                  id="ml-sim-sleep"
                  type="range"
                  min="3"
                  max="11"
                  step="0.5"
                  value={simSleep}
                  onChange={(e) => setSimSleep(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
                <div className="mt-1 flex justify-between text-xs text-slate-400">
                  <span>3h</span>
                  <span>7h</span>
                  <span>11h</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="ml-sim-mood"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    Mood
                  </label>
                  <select
                    id="ml-sim-mood"
                    value={simMood}
                    onChange={(e) => setSimMood(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-teal-500"
                  >
                    {MOOD_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ml-sim-stress"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    Stress
                  </label>
                  <select
                    id="ml-sim-stress"
                    value={simStress}
                    onChange={(e) => setSimStress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-teal-500"
                  >
                    {STRESS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ml-sim-time"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    Time of Day
                  </label>
                  <select
                    id="ml-sim-time"
                    value={simTime}
                    onChange={(e) => setSimTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-teal-500"
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Simulated Outcome Box */}
              <div className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                    Simulated Forecast
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClasses(
                      simulatedForecast.riskLevel
                    )}`}
                  >
                    {simulatedForecast.riskLevel} ({simulatedForecast.flareProbabilityPct}%)
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-3">
                  <span className="text-2xl font-bold text-slate-900">
                    {simulatedForecast.predictedIntensity}/10
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      intensityDelta <= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {intensityDelta > 0 ? `+${intensityDelta}` : intensityDelta} intensity
                    {" · "}
                    {riskDelta > 0 ? `+${riskDelta}%` : `${riskDelta}%`} flare risk vs current
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Feature Attribution Bar Chart */}
          <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-7">
            <div className="mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Explainable ML Drivers (Intensity Contribution)
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Red bars push predicted intensity higher; teal bars represent
                protective factors lowering symptom severity.
              </p>
            </div>

            <ResponsiveContainer width="100%" height={290}>
              <BarChart
                data={topDrivers}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: "#64748B" }}
                  domain={[-2.5, 2.5]}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={155}
                  tick={{ fontSize: 11, fill: "#334155" }}
                />
                <ReferenceLine x={0} stroke="#94A3B8" />
                <Tooltip
                  formatter={(value) => [
                    `${value > 0 ? `+${value}` : value} pts`,
                    "Intensity Impact",
                  ]}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: "#CCFBF1",
                  }}
                />
                <Bar dataKey="impact" radius={[6, 6, 6, 6]}>
                  {topDrivers.map((entry) => (
                    <Cell key={entry.name} fill={barColor(entry.impact)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
        </div>

        {/* Bottom Row: Likely Next Symptom + Trigger Keywords + Model Card */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Naive Bayes Likely Symptom */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">
              Likely Next Symptom (Naive Bayes)
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Posterior probability conditioned on your simulated sleep &amp; mood.
            </p>

            {likelySymptoms.length > 0 ? (
              <div className="mt-4 space-y-3">
                {likelySymptoms.map((item) => (
                  <div key={item.symptom}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        {item.symptom}
                      </span>
                      <span className="font-semibold text-teal-700">
                        {item.probabilityPct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all"
                        style={{ width: `${item.probabilityPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-sm text-slate-500">
                Log at least 1 symptom to activate personalized symptom-type
                probabilities.
              </p>
            )}
          </section>

          {/* Note Trigger Lift */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">
              Notes Trigger Mining
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Keywords in your journal notes associated with intensity lift.
            </p>

            {noteTriggers.length > 0 ? (
              <ul className="mt-4 space-y-2.5">
                {noteTriggers.map((t) => (
                  <li
                    key={t.keyword}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        &ldquo;{t.keyword}&rdquo;
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        ({t.count}x · avg {t.avgIntensity}/10)
                      </span>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        t.lift >= 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {t.lift >= 0 ? `+${t.lift}` : t.lift} lift
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-sm text-slate-500">
                Add short notes (e.g. meals, caffeine, screen time) when
                logging symptoms to surface trigger correlations.
              </p>
            )}
          </section>

          {/* Model Card & Training Telemetry */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">
              ML Architecture &amp; Privacy
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {baselineMeta.algorithm}
            </p>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Pretrained Cohort</dt>
                <dd className="font-semibold text-slate-800">
                  {baselineMeta.cvMetrics.training_samples} samples
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Baseline RMSE / MAE</dt>
                <dd className="font-semibold text-slate-800">
                  {baselineMeta.cvMetrics.intensity_rmse} /{" "}
                  {baselineMeta.cvMetrics.intensity_mae}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Personal Training Logs</dt>
                <dd className="font-semibold text-slate-800">
                  {trainedModel.personalSampleCount} entries
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Baseline vs Personal MAE</dt>
                <dd className="font-semibold text-teal-700">
                  {trainedModel.baselineMae ?? "—"} &rarr;{" "}
                  {trainedModel.personalMae ?? "—"}
                </dd>
              </div>
            </dl>

            <p className="mt-4 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs leading-5 text-slate-600">
              All personal transfer-learning fine-tuning executes locally inside
              your browser/device. ChronoAI forecasts support personal awareness
              only and do not provide medical diagnoses.
            </p>
          </section>
        </div>

        {footer && <div className="mt-6">{footer}</div>}
      </div>
    </div>
  );
}
