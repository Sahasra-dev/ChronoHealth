
import { useMemo } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  predictHealthForecast,
  trainPersonalTransferModel,
} from "../ml/symptomPredictor.js";

function getDate(log) {
  const rawDate = log.date || log.createdAt || log.timestamp;
  if (!rawDate) return null;

  if (typeof rawDate === "string") {
    const match = rawDate.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

    if (match) {
      const parsed = new Date(
        Number(match[3]),
        Number(match[2]) - 1,
        Number(match[1])
      );
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  const date = new Date(rawDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date) {
  if (!date) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function StatCard({ icon, title, value, subtitle, iconStyle }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-200 hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-3 break-words text-3xl font-bold text-slate-900">
            {value}
          </p>
        </div>

        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${iconStyle}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-3 text-sm text-slate-500">{subtitle}</p>
    </article>
  );
}

export default function Dashboard({
  recentLogs = [],
  profile = {},
  onNavigate,
  footer,
}) {
  const logs = useMemo(() => {
    return [...recentLogs].sort((a, b) => {
      return (getDate(b)?.getTime() ?? 0) - (getDate(a)?.getTime() ?? 0);
    });
  }, [recentLogs]);

  const averageIntensity = useMemo(() => {
    const validLogs = logs.filter((log) => {
      const value = Number(log.intensity);
      return Number.isFinite(value) && value > 0;
    });

    if (!validLogs.length) return "—";

    const average =
      validLogs.reduce((sum, log) => sum + Number(log.intensity), 0) /
      validLogs.length;

    return average.toFixed(1);
  }, [logs]);

  const averageSleep = useMemo(() => {
    const validLogs = logs.filter(
      (log) =>
        log.sleep !== "" &&
        log.sleep !== null &&
        log.sleep !== undefined &&
        Number.isFinite(Number(log.sleep))
    );

    if (!validLogs.length) return "—";

    const average =
      validLogs.reduce((sum, log) => sum + Number(log.sleep), 0) /
      validLogs.length;

    return average.toFixed(1);
  }, [logs]);

  const trendData = useMemo(() => {
    const grouped = {};

    logs.forEach((log) => {
      const date = getDate(log);
      const intensity = Number(log.intensity);

      if (!date || !Number.isFinite(intensity) || intensity <= 0) return;

      const key = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

      if (!grouped[key]) {
        grouped[key] = { date, total: 0, count: 0 };
      }

      grouped[key].total += intensity;
      grouped[key].count += 1;
    });

    return Object.entries(grouped)
      .map(([key, item]) => ({
        date: formatDate(item.date),
        sortDate: key,
        intensity: Number((item.total / item.count).toFixed(1)),
      }))
      .sort((a, b) => a.sortDate.localeCompare(b.sortDate))
      .slice(-7);
  }, [logs]);

  const recentSymptoms = logs.slice(0, 5);

  const mostCommonSymptom = useMemo(() => {
    const counts = {};

    logs.forEach((log) => {
      const symptom = String(log.symptom || "").trim();
      if (!symptom) return;

      counts[symptom] = (counts[symptom] || 0) + 1;
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0]?.[0] || "—";
  }, [logs]);

  const mlPreview = useMemo(() => {
    const model = trainPersonalTransferModel(logs, profile, 120);
    const forecast = predictHealthForecast(model, logs, {}, profile);
    return { model, forecast };
  }, [logs, profile]);

  const greeting = (() => {
    const hour = new Date().getHours();

    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  })();

  const axisStyle = { fontSize: 12, fill: "#64748B" };

  return (
    <div className="min-h-full w-full bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="w-full">
        {/* Soft teal welcome banner */}
        <header className="relative mb-7 overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold tracking-wide text-teal-700 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                YOUR PERSONAL HEALTH SPACE
              </div>

              <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                {greeting}!
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Welcome to ChronoHealth. Keep track of your symptoms, notice
                changes over time, and build a clearer picture of your
                wellbeing.
              </p>
            </div>

            <div className="flex h-20 w-20 shrink-0 items-center justify-center self-start rounded-3xl border border-teal-100 bg-white/80 text-4xl text-teal-700 shadow-sm md:h-24 md:w-24 md:self-center">
              ♡
            </div>
          </div>

          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
        </header>

        {/* Summary cards */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon="📋"
            title="Total Symptom Logs"
            value={logs.length}
            subtitle="Entries recorded so far"
            iconStyle="bg-teal-50"
          />

          <StatCard
            icon="📊"
            title="Average Intensity"
            value={averageIntensity === "—" ? "—" : `${averageIntensity}/10`}
            subtitle="Average recorded intensity"
            iconStyle="bg-cyan-50"
          />

          <StatCard
            icon="🌙"
            title="Average Sleep"
            value={averageSleep === "—" ? "—" : `${averageSleep} hrs`}
            subtitle="Average logged sleep duration"
            iconStyle="bg-teal-50"
          />

          <StatCard
            icon="💚"
            title="Most Logged Symptom"
            value={mostCommonSymptom}
            subtitle="Based on your recorded entries"
            iconStyle="bg-emerald-50"
          />
        </div>

        {/* Main content */}
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-3">
          {/* Intensity chart */}
          <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-900">
                Symptom Intensity Trends
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Average daily intensity across your latest seven recorded dates.
              </p>
            </div>

            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={290}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={axisStyle} />
                  <YAxis domain={[0, 10]} tick={axisStyle} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: "#CCFBF1",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="intensity"
                    name="Average intensity"
                    stroke="#0D9488"
                    strokeWidth={3}
                    dot={{ fill: "#0D9488", r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-72 flex-col items-center justify-center text-center">
                <span className="text-4xl">📈</span>
                <p className="mt-4 font-semibold text-slate-700">
                  Your trends will appear here
                </p>
                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                  Record symptoms with dates and intensity values to see your
                  chart.
                </p>
              </div>
            )}
          </section>

          {/* Quick insights */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Quick Insights</h2>
            <p className="mt-1 text-sm text-slate-500">
              A snapshot of your recorded data
            </p>

            <div className="mt-6 space-y-5">
              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-xl">
                  📝
                </div>
                <div>
                  <p className="font-semibold text-slate-800">
                    Symptom tracking
                  </p>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {logs.length
                      ? `You have recorded ${logs.length} symptom ${
                          logs.length === 1 ? "entry" : "entries"
                        }.`
                      : "Your first symptom log will start your health timeline."}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-xl">
                  📊
                </div>
                <div>
                  <p className="font-semibold text-slate-800">
                    Intensity overview
                  </p>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {averageIntensity === "—"
                      ? "Record an intensity from 1 to 10 to calculate your average."
                      : `Your average recorded intensity is ${averageIntensity}/10.`}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-xl">
                  🌙
                </div>
                <div>
                  <p className="font-semibold text-slate-800">Sleep overview</p>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {averageSleep === "—"
                      ? "Record your sleep duration to view your average."
                      : `Your logged average sleep is ${averageSleep} hours.`}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-teal-900">
                    ChronoAI Flare-Up Forecast
                  </p>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-teal-700 shadow-sm">
                    {mlPreview.forecast.flareProbabilityPct}% risk
                  </span>
                </div>
                <p className="mt-1 text-sm leading-5 text-teal-800">
                  Predicted intensity:{" "}
                  <strong>{mlPreview.forecast.predictedIntensity}/10</strong> (
                  {mlPreview.model.mode === "personalized"
                    ? `personalized on ${mlPreview.model.personalSampleCount} logs`
                    : "pretrained ML baseline"}
                  ).
                </p>
                {typeof onNavigate === "function" && (
                  <button
                    type="button"
                    onClick={() => onNavigate("AI Forecast")}
                    className="mt-3 text-xs font-semibold text-teal-700 underline-offset-2 hover:underline"
                  >
                    Open What-If Simulator &rarr;
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Recent logs */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recent Symptom Logs
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Your five most recently recorded entries
              </p>
            </div>

            <span className="w-fit rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
              {logs.length} total {logs.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {recentSymptoms.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left">
                <thead>
                  <tr className="border-b border-teal-100 bg-teal-50/60 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-3 font-semibold">Symptom</th>
                    <th className="px-3 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold">Intensity</th>
                    <th className="px-3 py-3 font-semibold">Mood</th>
                    <th className="px-3 py-3 font-semibold">Sleep</th>
                  </tr>
                </thead>

                <tbody>
                  {recentSymptoms.map((log, index) => {
                    const intensity = Number(log.intensity);
                    const date = getDate(log);

                    return (
                      <tr
                        key={log.id ?? `${String(log.symptom || "Unknown")}-${index}`}
                        className="border-b border-slate-50 transition last:border-0 hover:bg-teal-50/40"
                      >
                        <td className="px-3 py-4">
                          <span className="font-medium text-slate-800">
                            {log.symptom || "Unknown"}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500">
                          {date
                            ? date.toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </td>

                        <td className="px-3 py-4">
                          <span className="inline-flex rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800">
                            {Number.isFinite(intensity) && intensity > 0
                              ? `${intensity}/10`
                              : "—"}
                          </span>
                        </td>

                        <td className="px-3 py-4 text-sm text-slate-600">
                          {log.mood || "—"}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-600">
                          {log.sleep !== "" &&
                          log.sleep !== null &&
                          log.sleep !== undefined &&
                          Number.isFinite(Number(log.sleep))
                            ? `${log.sleep} hrs`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center">
              <span className="text-4xl">🩺</span>
              <h3 className="mt-3 font-semibold text-slate-800">
                No symptom logs yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Once you record a symptom, your recent entries will appear here.
              </p>
            </div>
          )}
        </section>

        <p className="mt-6 text-xs leading-5 text-slate-400">
          ChronoHealth summarizes your recorded information for tracking
          purposes. Dashboard insights are not a diagnosis or a substitute for
          medical advice.
        </p>

        {footer && <div className="mt-6">{footer}</div>}
      </div>
    </div>
  );
}
