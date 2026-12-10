
import { useMemo } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = ["#0D9488", "#14B8A6", "#06B6D4", "#2DD4BF", "#0F766E"];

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

  const parsed = new Date(rawDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getIntensity(log) {
  const value = Number(log.intensity);
  return Number.isFinite(value) ? value : 0;
}

function getSleep(log) {
  if (log.sleep === null || log.sleep === undefined || log.sleep === "") {
    return null;
  }

  const value = Number(log.sleep);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function getSymptom(log) {
  return String(log.symptom || "Unknown").trim() || "Unknown";
}

function getMood(log) {
  return String(log.mood || "Not recorded");
}

function StatCard({ title, value, description }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-teal-200 hover:shadow-md">
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-2 text-3xl font-bold text-teal-700">{value}</p>
      <p className="mt-2 text-sm text-slate-500">{description}</p>
    </article>
  );
}

function ChartCard({ title, subtitle, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm leading-5 text-slate-500">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

export default function Patterns({ recentLogs = [], footer }) {
  const logs = useMemo(() => {
    return [...recentLogs].sort((a, b) => {
      const dateA = getDate(a)?.getTime() ?? 0;
      const dateB = getDate(b)?.getTime() ?? 0;
      return dateA - dateB;
    });
  }, [recentLogs]);

  const stats = useMemo(() => {
    const validIntensityLogs = logs.filter(
      (log) => getIntensity(log) > 0
    );

    const sleepLogs = logs.filter((log) => getSleep(log) !== null);

    const averageIntensity = validIntensityLogs.length
      ? (
          validIntensityLogs.reduce(
            (sum, log) => sum + getIntensity(log),
            0
          ) / validIntensityLogs.length
        ).toFixed(1)
      : "—";

    const averageSleep = sleepLogs.length
      ? (
          sleepLogs.reduce((sum, log) => sum + getSleep(log), 0) /
          sleepLogs.length
        ).toFixed(1)
      : "—";

    return {
      total: logs.length,
      averageIntensity,
      averageSleep,
      differentSymptoms: new Set(logs.map(getSymptom)).size,
    };
  }, [logs]);

  const trendData = useMemo(() => {
    const grouped = {};

    logs.forEach((log) => {
      const date = getDate(log);
      if (!date) return;

      const key = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

      if (!grouped[key]) {
        grouped[key] = { date: key, totalIntensity: 0, count: 0 };
      }

      if (getIntensity(log) > 0) {
        grouped[key].totalIntensity += getIntensity(log);
        grouped[key].count += 1;
      }
    });

    return Object.values(grouped)
      .map((item) => ({
        date: item.date.slice(5),
        intensity: item.count
          ? Number((item.totalIntensity / item.count).toFixed(1))
          : null,
      }))
      .filter((item) => item.intensity !== null)
      .slice(-14);
  }, [logs]);

  const symptomData = useMemo(() => {
    const counts = {};

    logs.forEach((log) => {
      const symptom = getSymptom(log);
      counts[symptom] = (counts[symptom] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [logs]);

  const moodData = useMemo(() => {
    const counts = {};

    logs.forEach((log) => {
      const mood = getMood(log);
      counts[mood] = (counts[mood] || 0) + 1;
    });

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
    }));
  }, [logs]);

  const sleepData = useMemo(() => {
    return logs
      .filter((log) => getSleep(log) !== null && getIntensity(log) > 0)
      .slice(-20)
      .map((log, index) => ({
        entry: `Log ${index + 1}`,
        sleep: getSleep(log),
        intensity: getIntensity(log),
        symptom: getSymptom(log),
      }));
  }, [logs]);

  const insights = useMemo(() => {
    if (!logs.length) {
      return [
        {
          title: "Start tracking",
          description:
            "Log symptoms regularly to explore changes in intensity, sleep, and mood.",
        },
      ];
    }

    const results = [];

    if (symptomData.length) {
      results.push({
        title: "Most frequently logged symptom",
        description: `${symptomData[0].name} appears ${symptomData[0].count} time(s) in your recorded logs.`,
      });
    }

    if (stats.averageIntensity !== "—") {
      const average = Number(stats.averageIntensity);

      results.push({
        title: "Average symptom intensity",
        description:
          average >= 7
            ? `Your recorded average is ${average}/10. If symptoms are persistent or severe, consider discussing them with a healthcare professional.`
            : `Your recorded average is ${average}/10. Keep tracking to see how your symptoms change.`,
      });
    }

    if (stats.averageSleep !== "—") {
      results.push({
        title: "Sleep tracking",
        description: `Your recorded average sleep is ${stats.averageSleep} hours. Continue recording sleep to explore possible patterns.`,
      });
    }

    return results;
  }, [logs, symptomData, stats]);

  const chartAxisStyle = {
    fontSize: 12,
    fill: "#64748B",
  };

  return (
    <div className="min-h-full w-full bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="w-full">
        {/* Teal banner matching Timeline */}
        <header className="relative mb-7 overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              YOUR HEALTH INSIGHTS
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Symptom Patterns
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Explore your recorded symptoms, intensity, mood, and sleep to
              better understand your health history over time.
            </p>
          </div>

          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
        </header>

        {/* Summary statistics */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Logs"
            value={stats.total}
            description="Recorded symptom entries"
          />

          <StatCard
            title="Average Intensity"
            value={
              stats.averageIntensity === "—"
                ? "—"
                : `${stats.averageIntensity}/10`
            }
            description="Across logs with intensity"
          />

          <StatCard
            title="Average Sleep"
            value={
              stats.averageSleep === "—"
                ? "—"
                : `${stats.averageSleep} hrs`
            }
            description="Across logs with sleep recorded"
          />

          <StatCard
            title="Different Symptoms"
            value={stats.differentSymptoms}
            description="Unique symptom types"
          />
        </div>

        {logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-teal-200 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-2xl">
              📊
            </div>

            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No symptom data yet
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Log a symptom first, then return here to explore your patterns.
            </p>
          </div>
        ) : (
          <>
            {/* Charts */}
            <div className="mb-7 grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2">
              <ChartCard
                title="Intensity Over Time"
                subtitle="Average daily intensity across your latest 14 recorded dates"
              >
                {trendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={trendData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                      />
                      <XAxis dataKey="date" tick={chartAxisStyle} />
                      <YAxis domain={[0, 10]} tick={chartAxisStyle} />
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
                        dot={{ r: 4, fill: "#0D9488" }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-sm text-slate-500">
                    Valid dates and intensity values are needed to show this
                    trend.
                  </p>
                )}
              </ChartCard>

              <ChartCard
                title="Most Frequent Symptoms"
                subtitle="The symptoms appearing most often in your logs"
              >
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={symptomData} layout="vertical">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2E8F0"
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={chartAxisStyle}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={100}
                      tick={chartAxisStyle}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#CCFBF1",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Number of logs"
                      fill="#0D9488"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard
                title="Mood Distribution"
                subtitle="Moods recorded alongside your symptoms"
              >
                {moodData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={moodData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={85}
                        label
                      >
                        {moodData.map((entry, index) => (
                          <Cell
                            key={entry.name}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          borderColor: "#CCFBF1",
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-sm text-slate-500">
                    No mood information recorded yet.
                  </p>
                )}
              </ChartCard>

              <ChartCard
                title="Sleep and Intensity"
                subtitle="Compare recorded sleep duration with symptom intensity"
              >
                {sleepData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={sleepData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                      />
                      <XAxis
                        dataKey="sleep"
                        type="number"
                        name="Sleep"
                        unit=" h"
                        tick={chartAxisStyle}
                      />
                      <YAxis domain={[0, 10]} tick={chartAxisStyle} />
                      <Tooltip
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.symptom || "Symptom log"
                        }
                        formatter={(value, name) => [
                          value,
                          name === "intensity"
                            ? "Intensity"
                            : "Sleep (hours)",
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          borderColor: "#CCFBF1",
                        }}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="intensity"
                        name="Intensity"
                        stroke="#0D9488"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: "#0D9488" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-sm text-slate-500">
                    Record both sleep and intensity to compare them here.
                  </p>
                )}
              </ChartCard>
            </div>

            {/* Pattern summary */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700">
                  <span className="h-2 w-2 rounded-full bg-teal-500" />
                  BASED ON YOUR RECORDS
                </div>

                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  Your Pattern Summary
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Observations based on the information you have logged.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {insights.map((insight) => (
                  <article
                    key={insight.title}
                    className="rounded-xl border border-teal-100 bg-teal-50/60 p-4"
                  >
                    <h3 className="font-semibold text-teal-900">
                      {insight.title}
                    </h3>

                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {insight.description}
                    </p>
                  </article>
                ))}
              </div>

              <p className="mt-5 text-xs leading-5 text-slate-400">
                These summaries describe your recorded data only. They do not
                diagnose medical conditions or establish that sleep or mood
                causes a symptom.
              </p>
            </section>
          </>
        )}

        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </div>
  );
}
