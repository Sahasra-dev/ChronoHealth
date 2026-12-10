
function parseLogDate(dateValue) {
  if (!dateValue) return null

  // Parse ISO dates and other formats recognized by JavaScript
  const date = new Date(dateValue)

  if (!Number.isNaN(date.getTime())) {
    return date
  }

  // Support older dates such as 19/10/2026 or 19/10/2026, 4:15 PM
  const match = String(dateValue).match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  )

  if (!match) return null

  const [
    ,
    day,
    month,
    year,
    rawHour = "0",
    minute = "0",
    seconds = "0",
    meridiem,
  ] = match

  let hour = Number(rawHour)

  if (meridiem?.toUpperCase() === "PM" && hour < 12) {
    hour += 12
  }

  if (meridiem?.toUpperCase() === "AM" && hour === 12) {
    hour = 0
  }

  const parsedDate = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    hour,
    Number(minute),
    Number(seconds)
  )

  // Reject invalid dates
  if (
    parsedDate.getFullYear() !== Number(year) ||
    parsedDate.getMonth() !== Number(month) - 1 ||
    parsedDate.getDate() !== Number(day)
  ) {
    return null
  }

  return parsedDate
}

function getDateGroup(dateValue) {
  const date = parseLogDate(dateValue)

  if (!date) return "Earlier"

  const now = new Date()

  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  )

  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  const entryDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  )

  if (entryDay.getTime() === today.getTime()) {
    return "Today"
  }

  if (entryDay.getTime() === yesterday.getTime()) {
    return "Yesterday"
  }

  return entryDay.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

function formatLogDate(dateValue) {
  const date = parseLogDate(dateValue)

  if (!date) return String(dateValue || "Date unavailable")

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

function Timeline({ recentLogs, handleDeleteSymptom, footer }) {
  // Group entries by their actual calendar date
  const groupedLogs = recentLogs.reduce((groups, log) => {
    const group = getDateGroup(log.date)

    if (!groups[group]) {
      groups[group] = []
    }

    groups[group].push(log)

    return groups
  }, {})

  // Sort entries within each group, newest first
  Object.values(groupedLogs).forEach((logs) => {
    logs.sort((a, b) => {
      const dateA = parseLogDate(a.date)?.getTime() ?? 0
      const dateB = parseLogDate(b.date)?.getTime() ?? 0

      return dateB - dateA
    })
  })

  // Sort groups with Today and Yesterday first
  const groupOrder = Object.keys(groupedLogs).sort((a, b) => {
    const priority = {
      Today: 0,
      Yesterday: 1,
      Earlier: 3,
    }

    const priorityA = priority[a] ?? 2
    const priorityB = priority[b] ?? 2

    if (priorityA !== priorityB) {
      return priorityA - priorityB
    }

    if (priorityA === 2) {
      const dateA = parseLogDate(groupedLogs[a][0]?.date)?.getTime() ?? 0
      const dateB = parseLogDate(groupedLogs[b][0]?.date)?.getTime() ?? 0

      return dateB - dateA
    }

    return 0
  })

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-teal-500" />
            YOUR HEALTH HISTORY
          </div>

          <div className="mt-5 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Symptom Timeline
              </h2>

              <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600 sm:text-base">
                Your health journal, all in one place. Review your
                recorded symptoms and notice how you've been feeling over time.
              </p>
            </div>

            <div className="w-fit rounded-2xl border border-white bg-white/80 px-5 py-3 shadow-sm">
              <p className="text-xs font-medium text-slate-500">
                TOTAL ENTRIES
              </p>

              <p className="mt-1 text-2xl font-bold text-teal-700">
                {recentLogs.length}
              </p>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-teal-200/30 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-cyan-200/30 blur-2xl" />
      </header>

      <section className="mt-7">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Your entries
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Browse your recorded symptoms by date.
            </p>
          </div>

          {recentLogs.length > 0 && (
            <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
              {recentLogs.length}{" "}
              {recentLogs.length === 1 ? "entry" : "entries"}
            </span>
          )}
        </div>

        {recentLogs.length === 0 ? (
          <article className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-3xl text-teal-700">
              ♡
            </div>

            <h3 className="mt-4 text-lg font-bold text-slate-900">
              Your timeline starts here
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              You haven't recorded any symptoms yet. Once you add an entry
              from your Dashboard, it will appear here.
            </p>
          </article>
        ) : (
          <div className="space-y-8">
            {groupOrder.map((group) => (
              <section key={group}>
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    {group === "Today" || group === "Yesterday"
                      ? "◷"
                      : "▦"}
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-900">
                      {group}
                    </h3>

                    <p className="text-xs text-slate-500">
                      {groupedLogs[group].length}{" "}
                      {groupedLogs[group].length === 1
                        ? "entry"
                        : "entries"}
                    </p>
                  </div>
                </div>

                <div className="relative space-y-4 border-l-2 border-teal-100 pl-4 sm:ml-5 sm:pl-6">
                  {groupedLogs[group].map((log, index) => {
                    const intensity = Number(log.intensity)

                    const intensityStyle =
                      intensity >= 7
                        ? "bg-rose-50 text-rose-700"
                        : intensity >= 4
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"

                    return (
                      <article
                        key={log.id ?? `${log.date}-${log.symptom}-${index}`}
                        className="relative rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md sm:p-6"
                      >
                        <div className="absolute -left-[1.65rem] top-7 h-3 w-3 rounded-full border-2 border-white bg-teal-500 shadow-sm sm:-left-[2rem]" />

                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-2xl">
                              ♡
                            </div>

                            <div className="min-w-0">
                              <h4 className="break-words text-lg font-bold text-slate-900">
                                {log.symptom}
                              </h4>

                              <p className="mt-1 text-sm text-slate-500">
                                {formatLogDate(log.date)}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`w-fit shrink-0 rounded-lg px-3 py-2 text-sm font-semibold ${intensityStyle}`}
                          >
                            Intensity: {log.intensity}/10
                          </span>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-xl bg-slate-50 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Mood
                            </p>

                            <p className="mt-2 break-words text-sm font-semibold text-slate-700">
                              {log.mood || "Not recorded"}
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Sleep
                            </p>

                            <p className="mt-2 text-sm font-semibold text-slate-700">
                              {log.sleep !== "" &&
                              log.sleep !== null &&
                              log.sleep !== undefined
                                ? `${log.sleep} hours`
                                : "Not recorded"}
                            </p>
                          </div>
                        </div>

                        {log.notes && (
                          <div className="mt-3 rounded-xl border border-slate-100 bg-white p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Notes
                            </p>

                            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                              {log.notes}
                            </p>
                          </div>
                        )}

                        <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => handleDeleteSymptom(log)}
                            className="rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-100"
                          >
                            Delete entry
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {footer}
    </>
  )
}

export default Timeline
