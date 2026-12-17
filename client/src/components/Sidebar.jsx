
import { useState } from "react"

const navigationItems = [
  "Dashboard",
  "Log Symptoms",
  "Timeline",
  "Patterns",
  "AI Forecast",
  "Reports",
  "Profile",
]

function Sidebar({ activePage, onNavigate }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleSelect = (item) => {
    onNavigate(item)
    setMobileMenuOpen(false)
  }

  return (
    <>
      <div className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950 px-4 py-3 text-white md:hidden">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">
            Chrono<span className="text-teal-400">Health</span>
          </h1>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            {mobileMenuOpen ? "Close" : activePage}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav className="mt-3 flex flex-col gap-1.5 border-t border-slate-800 pt-3">
            {navigationItems.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleSelect(item)}
                className={`rounded-xl px-4 py-2.5 text-left text-sm font-medium transition-colors ${
                  activePage === item
                    ? "bg-teal-600 text-white"
                    : "text-slate-200 hover:bg-slate-800"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        )}
      </div>

      <aside className="hidden md:flex md:min-h-screen md:w-64 md:shrink-0 md:flex-col bg-slate-950 px-6 py-7 text-white">
        <div className="mb-10">
          <h1 className="text-2xl font-bold tracking-tight">
            Chrono<span className="text-teal-400">Health</span>
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Your personal health journal
          </p>
        </div>

        <nav className="flex flex-col gap-2">
          {navigationItems.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => handleSelect(item)}
              className={`rounded-xl px-4 py-3 text-left font-medium transition-colors ${
                activePage === item
                  ? "bg-teal-600 text-white"
                  : "text-slate-200 hover:bg-slate-800"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-10 rounded-xl border border-slate-700 p-4">
          <h2 className="font-semibold">Small steps matter.</h2>

          <p className="mt-3 text-sm leading-6 text-slate-400">
            Consistent tracking can help you discuss your health history
            with your doctor.
          </p>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
