
import { useState } from "react";

const initialForm = {
  symptom: "",
  intensity: 5,
  mood: "Okay",
  sleep: "",
  notes: "",
};

export default function LogSymptoms({ onAddLog, footer }) {
  const [form, setForm] = useState(initialForm);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    setSaved(false);
    setError("");
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!form.symptom.trim()) {
      setError("Please enter the symptom you want to record.");
      return;
    }

    if (
      form.sleep !== "" &&
      (!Number.isFinite(Number(form.sleep)) ||
        Number(form.sleep) < 0 ||
        Number(form.sleep) > 24)
    ) {
      setError("Sleep must be between 0 and 24 hours.");
      return;
    }

    const newLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      symptom: form.symptom.trim(),
      intensity: Number(form.intensity),
      mood: form.mood,
      sleep: form.sleep === "" ? "" : Number(form.sleep),
      notes: form.notes.trim(),
      date: new Date().toISOString(),
    };

    if (typeof onAddLog !== "function") {
      setError("Symptom logging is not connected yet. Please check App.jsx.");
      return;
    }

    onAddLog(newLog);
    setForm(initialForm);
    setSaved(true);
    setError("");
  }

  return (
    <div className="min-h-full bg-gray-50 p-4 sm:p-6 lg:p-8">
      {/* Use the full width available from the shared app layout */}
      <div className="w-full">
        {/* Timeline-style teal heading banner */}
        <header className="relative mb-7 overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              PERSONAL HEALTH JOURNAL
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Log a Symptom
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Record how you feel today. Keeping a consistent health journal
              can help you review changes and discuss your symptoms with a
              healthcare professional.
            </p>
          </div>

          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
        </header>

        {/* Main form and sidebar */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7 lg:col-span-2">
            <div className="mb-7 flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-2xl">
                📝
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Symptom Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Fill in the details below.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label
                  htmlFor="symptom"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Symptom name <span className="text-rose-500">*</span>
                </label>

                <input
                  id="symptom"
                  type="text"
                  value={form.symptom}
                  onChange={(event) =>
                    updateField("symptom", event.target.value)
                  }
                  placeholder="e.g. Headache, fatigue, back pain"
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                />
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <label
                    htmlFor="intensity"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Symptom intensity
                  </label>

                  <span className="rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold text-teal-700">
                    {form.intensity}/10
                  </span>
                </div>

                <input
                  id="intensity"
                  type="range"
                  min="1"
                  max="10"
                  step="1"
                  value={form.intensity}
                  onChange={(event) =>
                    updateField("intensity", Number(event.target.value))
                  }
                  className="w-full cursor-pointer accent-teal-600"
                />

                <div className="mt-2 flex justify-between text-xs text-slate-400">
                  <span>1 · Mild</span>
                  <span>5 · Moderate</span>
                  <span>10 · Severe</span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="mood"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  How are you feeling?
                </label>

                <select
                  id="mood"
                  value={form.mood}
                  onChange={(event) => updateField("mood", event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                >
                  <option value="Great">Great</option>
                  <option value="Good">Good</option>
                  <option value="Okay">Okay</option>
                  <option value="Low">Low</option>
                  <option value="Anxious">Anxious</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="sleep"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Sleep duration (hours)
                </label>

                <input
                  id="sleep"
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  value={form.sleep}
                  onChange={(event) => updateField("sleep", event.target.value)}
                  placeholder="e.g. 7.5"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                />

                <p className="mt-2 text-xs text-slate-400">
                  Enter the number of hours you slept. This field is optional.
                </p>
              </div>

              <div>
                <label
                  htmlFor="notes"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Additional notes
                </label>

                <textarea
                  id="notes"
                  rows="4"
                  maxLength={1000}
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                  placeholder="When did it start? What were you doing? Add any details you want to remember..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                />

                <p className="mt-1 text-right text-xs text-slate-400">
                  {form.notes.length}/1000 characters
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
                >
                  {error}
                </div>
              )}

              {saved && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700"
                >
                  ✓ Symptom logged successfully!
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-teal-700 focus:outline-none focus:ring-4 focus:ring-teal-200"
                >
                  <span>＋</span>
                  Save Symptom
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForm(initialForm);
                    setSaved(false);
                    setError("");
                  }}
                  className="rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Clear Form
                </button>
              </div>
            </form>
          </section>

          <aside className="space-y-5">
            <div className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-600 p-6 text-white shadow-sm">
              <div className="text-3xl">💚</div>
              <h2 className="mt-4 text-lg font-bold">Every entry matters</h2>
              <p className="mt-2 text-sm leading-6 text-teal-50">
                Small, consistent records can help you notice changes in your
                health over time.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h2 className="font-bold text-slate-900">Logging tips</h2>

              <ul className="mt-4 space-y-4 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="text-teal-600">✓</span>
                  Describe the symptom clearly.
                </li>
                <li className="flex gap-3">
                  <span className="text-teal-600">✓</span>
                  Rate the intensity as accurately as you can.
                </li>
                <li className="flex gap-3">
                  <span className="text-teal-600">✓</span>
                  Record sleep and mood when relevant.
                </li>
                <li className="flex gap-3">
                  <span className="text-teal-600">✓</span>
                  Add notes about timing or possible triggers.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
              <h2 className="font-semibold text-amber-900">Remember</h2>
              <p className="mt-2 text-sm leading-6 text-amber-800">
                This journal is for tracking, not diagnosis. Seek appropriate
                medical care for concerning symptoms.
              </p>
            </div>
          </aside>
        </div>

        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </div>
  );
}
