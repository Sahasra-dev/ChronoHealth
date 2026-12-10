
import React, { useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function Reports({ recentLogs = [], footer }) {
  const logs = recentLogs || [];

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Convert supported date formats to YYYY-MM-DD.
  const getLogDate = (value) => {
    if (!value) return "";

    const text = String(value).trim();

    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }

    const localMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (localMatch) {
      const [, day, month, year] = localMatch;
      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }

    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const day = String(parsed.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    return "";
  };

  // Filter records by the selected date range.
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const date = getLogDate(log.date);

      if ((startDate || endDate) && !date) return false;
      if (startDate && date < startDate) return false;
      if (endDate && date > endDate) return false;

      return true;
    });
  }, [logs, startDate, endDate]);

  const averageIntensity = filteredLogs.length
    ? (
        filteredLogs.reduce(
          (total, log) => total + (Number(log.intensity) || 0),
          0
        ) / filteredLogs.length
      ).toFixed(1)
    : "0.0";

  const sleepValues = filteredLogs
    .map((log) => Number(log.sleep))
    .filter((sleep) => Number.isFinite(sleep) && sleep > 0);

  const averageSleep = sleepValues.length
    ? (
        sleepValues.reduce((total, sleep) => total + sleep, 0) /
        sleepValues.length
      ).toFixed(1)
    : "N/A";

  const symptomCounts = {};

  filteredLogs.forEach((log) => {
    const symptom = (log.symptom || "Unknown").trim() || "Unknown";
    symptomCounts[symptom] = (symptomCounts[symptom] || 0) + 1;
  });

  const symptomFrequency = Object.entries(symptomCounts).sort(
    (a, b) => b[1] - a[1]
  );

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
  };

  // Download PDF with teal branding.
  const downloadPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const teal = [13, 148, 136];

    doc.setFillColor(...teal);
    doc.rect(0, 0, pageWidth, 36, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text("ChronoHealth", margin, 16);

    doc.setFontSize(11);
    doc.text("Personal Health Report", margin, 25);

    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleDateString()}`,
      pageWidth - margin,
      25,
      { align: "right" }
    );

    let currentY = 45;

    doc.setTextColor(30, 30, 30);
    doc.setFontSize(10);

    const period =
      startDate || endDate
        ? `Period: ${startDate || "Earliest"} to ${endDate || "Latest"}`
        : "Period: All recorded dates";

    doc.text(period, margin, currentY);
    currentY += 8;

    doc.setFontSize(13);
    doc.text("Health Summary", margin, currentY);

    autoTable(doc, {
      startY: currentY + 5,
      margin: { left: margin, right: margin },
      head: [["Metric", "Value"]],
      body: [
        ["Symptom Logs", String(filteredLogs.length)],
        ["Average Intensity", `${averageIntensity} / 10`],
        [
          "Average Sleep",
          averageSleep === "N/A" ? "N/A" : `${averageSleep} hours`,
        ],
        ["Different Symptoms", String(symptomFrequency.length)],
      ],
      theme: "grid",
      headStyles: { fillColor: teal },
      styles: { fontSize: 9, cellPadding: 4 },
    });

    let chartY = doc.lastAutoTable.finalY + 15;

    if (chartY > pageHeight - 45) {
      doc.addPage();
      chartY = 25;
    }

    doc.setFontSize(13);
    doc.setTextColor(30, 30, 30);
    doc.text("Symptom Frequency", margin, chartY);

    if (!symptomFrequency.length) {
      doc.setFontSize(10);
      doc.text("No symptom records in this period.", margin, chartY + 10);
    } else {
      const barX = 65;
      const countX = pageWidth - margin;
      const maxBarWidth = countX - barX - 12;
      const maxCount = Math.max(
        ...symptomFrequency.map(([, count]) => count)
      );

      symptomFrequency.forEach(([symptom, count], index) => {
        let y = chartY + 10 + index * 13;

        if (y + 8 > pageHeight - 17) {
          doc.addPage();
          y = 25;
        }

        const label =
          symptom.length > 25 ? `${symptom.slice(0, 22)}...` : symptom;

        doc.setFontSize(9);
        doc.setTextColor(50, 50, 50);
        doc.text(label, margin, y + 5);

        doc.setFillColor(235, 245, 243);
        doc.roundedRect(barX, y, maxBarWidth, 7, 1.5, 1.5, "F");

        doc.setFillColor(...teal);
        doc.roundedRect(
          barX,
          y,
          Math.max(2, (count / maxCount) * maxBarWidth),
          7,
          1.5,
          1.5,
          "F"
        );

        doc.text(String(count), countX, y + 5, { align: "right" });
      });
    }

    // Symptom history table.
    doc.addPage();
    doc.setFontSize(14);
    doc.setTextColor(30, 30, 30);
    doc.text("Symptom History", margin, 20);

    autoTable(doc, {
      startY: 27,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [["Date", "Symptom", "Intensity", "Mood", "Sleep", "Notes"]],
      body: filteredLogs.length
        ? filteredLogs.map((log) => [
            log.date || "N/A",
            log.symptom || "N/A",
            `${log.intensity ?? "N/A"}/10`,
            log.mood || "N/A",
            log.sleep !== "" &&
            log.sleep !== null &&
            log.sleep !== undefined
              ? `${log.sleep} hours`
              : "N/A",
            log.notes || "-",
          ])
        : [["-", "No symptom logs", "-", "-", "-", "-"]],
      theme: "striped",
      headStyles: { fillColor: teal },
      styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" },
    });

    // Footer on every PDF page.
    const totalPages = doc.internal.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {
      doc.setPage(page);
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(
        "Personal symptom tracking only - not a medical diagnosis.",
        margin,
        pageHeight - 8
      );
    }

    doc.save("ChronoHealth-Report.pdf");
  };

  // Download CSV using the currently filtered records.
  const downloadCSV = () => {
    const headers = [
      "Date",
      "Symptom",
      "Intensity",
      "Mood",
      "Sleep",
      "Notes",
    ];

    const escapeCSV = (value) => {
      let text = String(value ?? "");

      if (/^[\s]*[=+\-@]/.test(text)) {
        text = `'${text}`;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = filteredLogs.map((log) =>
      [
        log.date,
        log.symptom,
        log.intensity,
        log.mood,
        log.sleep,
        log.notes,
      ]
        .map(escapeCSV)
        .join(",")
    );

    const csvContent = [
      headers.map(escapeCSV).join(","),
      ...rows,
    ].join("\r\n");

    const blob = new Blob(["\uFEFF", csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "ChronoHealth-Report.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stats = [
    { label: "Total Symptom Logs", value: filteredLogs.length },
    { label: "Average Intensity", value: `${averageIntensity}/10` },
    {
      label: "Average Sleep",
      value: averageSleep === "N/A" ? "N/A" : `${averageSleep} hrs`,
    },
    { label: "Different Symptoms", value: symptomFrequency.length },
  ];

  const invalidDateRange = startDate && endDate && startDate > endDate;

  return (
    <div className="w-full space-y-7">
      {/* Teal heading banner matching Timeline */}
      <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-teal-500" />
            YOUR HEALTH INSIGHTS
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Reports
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Review your symptom history, understand your tracking patterns, and
            download your personal health reports.
          </p>
        </div>

        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
      </header>

      {/* Date filters and download buttons */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-slate-900">Filter by Date</h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose a date range to update your statistics and reports.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={downloadCSV}
              disabled={!!invalidDateRange}
              className="rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-semibold text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Download CSV
            </button>

            <button
              onClick={downloadPDF}
              disabled={!!invalidDateRange}
              className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 focus:outline-none focus:ring-4 focus:ring-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Download PDF
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="report-start-date"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Start Date
            </label>
            <input
              id="report-start-date"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="report-end-date"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              End Date
            </label>
            <input
              id="report-end-date"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={clearFilters}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Clear Filters
            </button>
          </div>
        </div>

        {invalidDateRange && (
          <p className="mt-3 text-sm text-rose-600">
            Start date must be before or equal to end date.
          </p>
        )}

        {!invalidDateRange && (
          <p className="mt-3 text-sm text-slate-500">
            Showing {filteredLogs.length} of {logs.length} symptom logs.
          </p>
        )}
      </section>

      {/* Summary cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <article
            key={stat.label}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-teal-200 hover:shadow-md"
          >
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className="mt-2 text-2xl font-bold text-teal-700">
              {stat.value}
            </p>
          </article>
        ))}
      </section>

      {/* Symptom frequency chart */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-bold text-slate-900">Symptom Frequency</h2>
        <p className="mt-1 text-sm text-slate-500">
          Number of times each symptom was recorded in the selected period.
        </p>

        {symptomFrequency.length === 0 ? (
          <p className="mt-5 rounded-xl bg-teal-50 p-4 text-sm text-slate-600">
            No symptom records found for this date range.
          </p>
        ) : (
          <div className="mt-6 space-y-5">
            {symptomFrequency.map(([symptom, count]) => {
              const maxCount = Math.max(
                ...symptomFrequency.map((item) => item[1])
              );

              return (
                <div key={symptom}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold text-slate-700">
                      {symptom}
                    </span>
                    <span className="text-slate-500">
                      {count} {count === 1 ? "entry" : "entries"}
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-teal-50">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-300"
                      style={{ width: `${(count / maxCount) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Symptom history table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 className="font-bold text-slate-900">Symptom History</h2>
          <p className="mt-1 text-sm text-slate-500">
            {filteredLogs.length} recorded{" "}
            {filteredLogs.length === 1 ? "entry" : "entries"}
          </p>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No symptom logs found for this date range. Try changing the dates
            or clearing the filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-teal-50/70 text-slate-600">
                <tr>
                  {[
                    "Date",
                    "Symptom",
                    "Intensity",
                    "Mood",
                    "Sleep",
                    "Notes",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-5 py-3 font-semibold"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log, index) => (
                  <tr
                    key={log.id ?? `${log.date}-${log.symptom}-${index}`}
                    className="transition hover:bg-teal-50/40"
                  >
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {log.date || "N/A"}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {log.symptom || "N/A"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {log.intensity ?? "N/A"}/10
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {log.mood || "N/A"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {log.sleep !== "" &&
                      log.sleep !== null &&
                      log.sleep !== undefined
                        ? `${log.sleep} hrs`
                        : "N/A"}
                    </td>
                    <td className="max-w-xs px-5 py-4 text-slate-600">
                      {log.notes || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs leading-5 text-slate-500">
        This report is for personal symptom tracking and is not a medical
        diagnosis. Keep downloaded reports private because they may contain
        sensitive health information.
      </p>

      {footer}
    </div>
  );
}
