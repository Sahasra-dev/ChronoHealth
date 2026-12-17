import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import Sidebar from "./components/Sidebar.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Timeline from "./pages/Timeline.jsx";
import Patterns from "./pages/Patterns.jsx";
import MLForecast from "./pages/MLForecast.jsx";
import Reports from "./pages/Reports.jsx";
import LogSymptoms from "./pages/LogSymptoms.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";

const defaultProfile = {
  name: "",
  age: "",
  email: "",
  sex: "",
  height: "",
  weight: "",
  conditions: "",
  medications: "",
  allergies: "",
  familyHistory: "",
  usualSleep: "",
  activityLevel: "",
  caffeine: "",
  stressLevel: "",
  dietaryNotes: "",
  healthGoals: "",
  monitoredSymptoms: "",
  possibleTriggers: "",
  trackingFrequency: "Daily",
  reminder: true,
  trackMood: true,
  trackSleep: true,
};

const initialFormData = {
  symptom: "",
  intensity: 5,
  mood: "Okay",
  sleep: 8,
  notes: "",
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-50";

const labelClass = "mb-2 block text-sm font-medium text-slate-700";

function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  min,
  max,
  step,
  required = false,
  disabled = false,
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        type={type}
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        required={required}
        disabled={disabled}
        className={`${inputClass} ${
          disabled ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""
        }`}
      />
    </div>
  );
}

function TextAreaField({ label, value, onChange, placeholder = "" }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <textarea
        rows={3}
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder}
        className={inputClass}
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = "Choose an option",
  required = false,
  disabled = false,
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <select
        value={value ?? ""}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`${inputClass} ${
          disabled ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""
        }`}
      >
        <option value="" disabled={required}>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function SectionHeading({ eyebrow, title, description }) {
  return (
    <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 p-6 sm:p-8">
      <p className="text-xs font-semibold tracking-wider text-teal-700">
        {eyebrow}
      </p>
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h2>
      <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
        {description}
      </p>
    </header>
  );
}

function App() {
  // Demo authentication navigation.
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authPage, setAuthPage] = useState("Login");

  const [activePage, setActivePage] = useState("Dashboard");
  const [showForm, setShowForm] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [formData, setFormData] = useState({ ...initialFormData });

  const [recentLogs, setRecentLogs] = useState([]);

  const [profile, setProfile] = useState({ ...defaultProfile });
  const [savedProfile, setSavedProfile] = useState({ ...defaultProfile });
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(true);

  // Restore the real Supabase session when the app opens.
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setUser(session?.user ?? null);
      setAuthPage(session?.user ? "app" : "Login");
      setAuthLoading(false);
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error) {
        console.error("Session loading error:", error);
      }

      const currentUser = data.session?.user ?? null;

      setUser(currentUser);
      setAuthPage(currentUser ? "app" : "Login");
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load this user's symptom logs and profile from Supabase.
  useEffect(() => {
    if (!user) {
      setRecentLogs([]);
      setProfile({ ...defaultProfile });
      setSavedProfile({ ...defaultProfile });
      setHasSavedProfile(false);
      setIsEditingProfile(true);
      return;
    }

    let cancelled = false;

    const loadUserData = async () => {
      const [logsResult, profileResult] = await Promise.all([
        supabase
          .from("symptom_logs")
          .select("*")
          .eq("user_id", user.id)
          .order("logged_at", { ascending: false }),

        supabase
          .from("user_profiles")
          .select("profile_data")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      if (cancelled) return;

      if (logsResult.error) {
        console.error("Could not load symptom logs:", logsResult.error);
        window.alert("Could not load your symptom logs. Please refresh.");
      } else {
        const formattedLogs = (logsResult.data || []).map((log) => ({
          ...log,
          date: log.logged_at || log.created_at,
          sleep: log.sleep ?? "",
        }));

        setRecentLogs(formattedLogs);
      }

      if (profileResult.error) {
        console.error("Could not load health profile:", profileResult.error);
        window.alert("Could not load your health profile.");
        return;
      }

      const metadataName = user.user_metadata?.full_name || "";

      if (profileResult.data?.profile_data) {
        const loadedProfile = {
          ...defaultProfile,
          ...profileResult.data.profile_data,
          name: profileResult.data.profile_data.name || metadataName,
          email: user.email || "",
        };

        setProfile(loadedProfile);
        setSavedProfile(loadedProfile);
        setHasSavedProfile(true);
        setIsEditingProfile(false);
      } else {
        const newProfile = {
          ...defaultProfile,
          name: metadataName,
          email: user.email || "",
        };

        setProfile(newProfile);
        setSavedProfile(newProfile);
        setHasSavedProfile(false);
        setIsEditingProfile(true);
      }
    };

    loadUserData();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Demo only: this does not verify credentials or create a real account.
  const handleSignup = () => {
    setAuthPage("Login");
  };

  const handleLogin = (authenticatedUser) => {
    setUser(authenticatedUser);
    setAuthPage("app");
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
      window.alert("Could not log out. Please try again.");
      return;
    }

    setUser(null);
    setAuthPage("Login");
    setShowForm(false);
    setActivePage("Dashboard");
  };
  const saveLogs = (logs) => {
    try {
      localStorage.setItem("chronohealth-logs", JSON.stringify(logs));
    } catch {
      window.alert("Could not save symptom logs in this browser.");
    }
  };

  const updateProfile = (field, value) => {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }));
    setProfileMessage("");
  };

  const openSymptomForm = () => {
    setActivePage("Dashboard");
    setShowForm(true);
  };

  const handleAddLog = async (newLog) => {
    if (!user) {
      window.alert("Please sign in before saving a symptom.");
      return false;
    }

    const logData = {
      user_id: user.id,
      symptom: newLog.symptom,
      intensity: Number(newLog.intensity),
      mood: newLog.mood || null,
      sleep:
        newLog.sleep === "" || newLog.sleep == null
          ? null
          : Number(newLog.sleep),
      notes: newLog.notes || null,
      logged_at: newLog.date || new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("symptom_logs")
      .insert(logData)
      .select()
      .single();

    if (error) {
      console.error("Symptom save error:", error);
      window.alert(`Could not save symptom: ${error.message}`);
      return false;
    }

    const formattedLog = {
      ...data,
      date: data.logged_at || data.created_at,
      sleep: data.sleep ?? "",
    };

    setRecentLogs((previous) => [formattedLog, ...previous]);
    setShowForm(false);
    setActivePage("Dashboard");

    return true;
  };

  const handleSaveSymptom = async (event) => {
    event.preventDefault();

    const newLog = {
      ...formData,
      date: new Date().toISOString(),
    };

    const saved = await handleAddLog(newLog);

    if (saved) {
      setFormData({ ...initialFormData });
      setShowForm(false);
      setActivePage("Dashboard");
    }
  };

  const handleDeleteSymptom = async (logToDelete) => {
    if (!user) return;

    const { error } = await supabase
      .from("symptom_logs")
      .delete()
      .eq("id", logToDelete.id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Symptom deletion error:", error);
      window.alert(`Could not delete symptom: ${error.message}`);
      return;
    }

    setRecentLogs((previous) =>
      previous.filter((log) => log.id !== logToDelete.id),
    );
  };
  const handleSaveProfile = async (event) => {
    event.preventDefault();

    if (!user) {
      setProfileMessage("Please sign in before saving your profile.");
      return;
    }

    const profileToSave = {
      ...profile,
      name: hasSavedProfile ? savedProfile.name : profile.name,
      sex: hasSavedProfile ? savedProfile.sex : profile.sex,
      email: user.email || profile.email,
    };

    const { error } = await supabase.from("user_profiles").upsert(
      {
        user_id: user.id,
        profile_data: profileToSave,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    if (error) {
      console.error("Profile save error:", error);
      setProfileMessage(`Could not save your profile: ${error.message}`);
      return;
    }

    setProfile(profileToSave);
    setSavedProfile(profileToSave);
    setHasSavedProfile(true);
    setIsEditingProfile(false);
    setProfileMessage("Your health profile has been saved successfully.");
  };

  const handleEditProfile = () => {
    setProfile({ ...savedProfile });
    setProfileMessage("");
    setIsEditingProfile(true);
  };

  const handleCancelProfileEdit = () => {
    setProfile({ ...savedProfile });
    setProfileMessage("");
    setIsEditingProfile(false);
  };

  const handleResetProfile = async () => {
    const confirmed = window.confirm(
      "Reset all profile information? Your symptom logs will not be deleted.",
    );

    if (!confirmed || !user) return;

    const { error } = await supabase
      .from("user_profiles")
      .delete()
      .eq("user_id", user.id);

    if (error) {
      console.error("Profile reset error:", error);
      setProfileMessage(`Could not reset your profile: ${error.message}`);
      return;
    }

    const resetProfile = {
      ...defaultProfile,
      name: user.user_metadata?.full_name || "",
      email: user.email || "",
    };

    setProfile(resetProfile);
    setSavedProfile(resetProfile);
    setHasSavedProfile(false);
    setIsEditingProfile(true);
    setProfileMessage("Your profile has been reset.");
  };

  const averageIntensity =
    recentLogs.length > 0
      ? (
          recentLogs.reduce(
            (total, log) => total + Number(log.intensity || 0),
            0,
          ) / recentLogs.length
        ).toFixed(1)
      : "0.0";

  const sleepLogs = recentLogs.filter(
    (log) =>
      log.sleep !== "" &&
      log.sleep !== null &&
      log.sleep !== undefined &&
      Number.isFinite(Number(log.sleep)),
  );

  const averageSleep =
    sleepLogs.length > 0
      ? (
          sleepLogs.reduce((total, log) => total + Number(log.sleep), 0) /
          sleepLogs.length
        ).toFixed(1)
      : "0.0";

  const stats = [
    {
      label: "Total symptom logs",
      value: recentLogs.length,
      detail: "Entries recorded",
      icon: "📋",
    },
    {
      label: "Average intensity",
      value: `${averageIntensity}/10`,
      detail: "Across your logs",
      icon: "💚",
    },
    {
      label: "Average sleep",
      value: `${averageSleep} hours`,
      detail: "Across entries with sleep recorded",
      icon: "🌙",
    },
  ];

  const footer = (
    <footer className="mt-10 border-t border-slate-200 pt-5 text-sm text-slate-400">
      ChronoHealth · Your health journey, tracked with care.
    </footer>
  );

  const handleNavigate = (page) => {
    setActivePage(page);
    setShowForm(false);
    setProfileMessage("");
  };

  const profileSections = [
    {
      title: "👤 Personal details",
      description: "Basic information about you.",
      fields: [
        ["Full name", "name"],
        ["Age", "age"],
        ["Email address", "email"],
        ["Sex", "sex"],
        ["Height (cm)", "height"],
        ["Weight (kg)", "weight"],
      ],
    },
    {
      title: "🩺 Medical background",
      description: "Optional notes for your personal reference.",
      fields: [
        ["Existing medical conditions", "conditions"],
        ["Medications or supplements", "medications"],
        ["Known allergies", "allergies"],
        ["Family health history", "familyHistory"],
      ],
    },
    {
      title: "🌿 Lifestyle",
      description: "Your usual habits and routines.",
      fields: [
        ["Usual sleep duration (hours)", "usualSleep"],
        ["Activity level", "activityLevel"],
        ["Caffeine consumption", "caffeine"],
        ["Usual stress level", "stressLevel"],
        ["Dietary notes or restrictions", "dietaryNotes"],
      ],
    },
    {
      title: "📊 Health tracking preferences",
      description: "Customize your personal tracking routine.",
      fields: [
        ["Health goals", "healthGoals"],
        ["Symptoms to monitor", "monitoredSymptoms"],
        ["Possible triggers you've noticed", "possibleTriggers"],
        ["Preferred tracking frequency", "trackingFrequency"],
        ["Daily reminder preference", "reminder"],
        ["Include mood tracking", "trackMood"],
        ["Include sleep tracking", "trackSleep"],
      ],
    },
  ];

  const renderProfileValue = (key) => {
    const value = profile[key];

    if (typeof value === "boolean") {
      return value ? "Enabled" : "Disabled";
    }

    return String(value ?? "").trim() || "Not provided";
  };

  // Show authentication pages before rendering the main app.
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-600" />
          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading ChronoHealth...
          </p>
        </div>
      </div>
    );
  }
  if (authPage === "Login") {
    return <Login onLogin={handleLogin} onNavigate={setAuthPage} />;
  }

  if (authPage === "Signup") {
    return <Signup onSignup={handleSignup} onNavigate={setAuthPage} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 md:flex">
      <Sidebar activePage={activePage} onNavigate={handleNavigate} />

      <main className="min-w-0 flex-1 p-4 sm:p-7 lg:p-10">
        <div className="mb-6 flex justify-end">
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Log out
          </button>
        </div>

        {activePage === "Log Symptoms" ? (
          <LogSymptoms onAddLog={handleAddLog} footer={footer} />
        ) : showForm ? (
          <section className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-teal-700">
                  CHRONOHEALTH JOURNAL
                </p>
                <h2 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
                  Log your symptoms
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Record how you're feeling today.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleSaveSymptom}
              className="mt-7 grid gap-5 sm:grid-cols-2"
            >
              <TextField
                label="Symptom"
                value={formData.symptom}
                onChange={(event) =>
                  setFormData({ ...formData, symptom: event.target.value })
                }
                placeholder="e.g. Headache"
                required
              />

              <div>
                <label className={labelClass}>
                  Intensity: {formData.intensity}/10
                </label>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={formData.intensity}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      intensity: Number(event.target.value),
                    })
                  }
                  className="mt-3 w-full accent-teal-600"
                />
                <div className="mt-1 flex justify-between text-xs text-slate-400">
                  <span>1 · Low</span>
                  <span>10 · High</span>
                </div>
              </div>

              <SelectField
                label="Mood"
                value={formData.mood}
                onChange={(event) =>
                  setFormData({ ...formData, mood: event.target.value })
                }
                options={["Great", "Good", "Okay", "Low", "Anxious"]}
              />

              <TextField
                label="Sleep (hours)"
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={formData.sleep}
                onChange={(event) =>
                  setFormData({ ...formData, sleep: event.target.value })
                }
              />

              <div className="sm:col-span-2">
                <TextAreaField
                  label="Notes"
                  value={formData.notes}
                  onChange={(event) =>
                    setFormData({ ...formData, notes: event.target.value })
                  }
                  placeholder="Anything else you'd like to remember?"
                />
              </div>

              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-6 py-3 font-semibold text-white transition hover:bg-teal-700 focus:outline-none focus:ring-4 focus:ring-teal-100"
                >
                  Save symptom
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        ) : activePage === "Dashboard" ? (
          <Dashboard
            profile={profile}
            stats={stats}
            recentLogs={recentLogs}
            openSymptomForm={openSymptomForm}
            handleDeleteSymptom={handleDeleteSymptom}
            onNavigate={handleNavigate}
            footer={footer}
          />
        ) : activePage === "Timeline" ? (
          <Timeline
            recentLogs={recentLogs}
            handleDeleteSymptom={handleDeleteSymptom}
            footer={footer}
          />
        ) : activePage === "Patterns" ? (
          <Patterns recentLogs={recentLogs} footer={footer} />
        ) : activePage === "AI Forecast" ? (
          <MLForecast
            recentLogs={recentLogs}
            profile={profile}
            onNavigate={handleNavigate}
            footer={footer}
          />
        ) : activePage === "Reports" ? (
          <Reports recentLogs={recentLogs} footer={footer} />
        ) : (
          <>
            <SectionHeading
              eyebrow="YOUR HEALTH PROFILE"
              title={
                hasSavedProfile && !isEditingProfile
                  ? "Your Personal Health Profile"
                  : hasSavedProfile
                    ? "Edit Your Health Profile"
                    : "Create Your Health Profile"
              }
              description={
                hasSavedProfile && !isEditingProfile
                  ? "View your saved personal details, medical background, lifestyle, and tracking preferences."
                  : "Add your details to personalize your health journal."
              }
            />

            {hasSavedProfile && !isEditingProfile ? (
              <>
                {profileSections.map((section) => (
                  <section
                    key={section.title}
                    className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
                  >
                    <h3 className="text-lg font-bold text-slate-900">
                      {section.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      {section.description}
                    </p>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      {section.fields.map(([label, key]) => (
                        <div
                          key={key}
                          className="min-w-0 rounded-xl bg-slate-50 p-4"
                        >
                          <p className="text-sm font-medium text-slate-500">
                            {label}
                          </p>
                          <p className="mt-2 break-words whitespace-pre-wrap font-semibold text-slate-800">
                            {renderProfileValue(key)}
                          </p>
                        </div>
                      ))}
                    </div>

                    {section.title === "👤 Personal details" &&
                      Number(profile.height) > 0 &&
                      Number(profile.weight) > 0 && (
                        <div className="mt-4 rounded-xl bg-teal-50 p-4">
                          <p className="text-sm font-medium text-teal-900">
                            BMI estimate
                          </p>
                          <p className="mt-1 text-2xl font-bold text-teal-800">
                            {(
                              Number(profile.weight) /
                              (Number(profile.height) / 100) ** 2
                            ).toFixed(1)}
                          </p>
                          <p className="mt-1 text-xs text-teal-800">
                            BMI is a screening measure, not a diagnosis.
                          </p>
                        </div>
                      )}
                  </section>
                ))}

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleEditProfile}
                    className="rounded-xl bg-teal-600 px-6 py-3 font-semibold text-white transition hover:bg-teal-700"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProfile}
                    className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Reset Profile
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveProfile} className="mt-7 space-y-6">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                  <h3 className="text-lg font-bold text-slate-900">
                    👤 Personal details
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Basic information about you.
                  </p>

                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <TextField
                      label="Full name"
                      value={profile.name}
                      disabled={hasSavedProfile}
                      onChange={(event) =>
                        updateProfile("name", event.target.value)
                      }
                      placeholder="Your name"
                    />
                    <TextField
                      label="Age"
                      type="number"
                      min="1"
                      max="120"
                      value={profile.age}
                      onChange={(event) =>
                        updateProfile("age", event.target.value)
                      }
                      placeholder="Age in years"
                    />
                    <TextField
                      label="Email address"
                      type="email"
                      value={profile.email}
                      onChange={(event) =>
                        updateProfile("email", event.target.value)
                      }
                      placeholder="you@example.com"
                    />
                    <SelectField
                      label="Sex"
                      value={profile.sex}
                      disabled={hasSavedProfile}
                      onChange={(event) =>
                        updateProfile("sex", event.target.value)
                      }
                      placeholder="Prefer not to say"
                      options={[
                        "Female",
                        "Male",
                        "Intersex",
                        "Other",
                        "Prefer not to say",
                      ]}
                    />
                    <TextField
                      label="Height (cm)"
                      type="number"
                      min="30"
                      max="300"
                      value={profile.height}
                      onChange={(event) =>
                        updateProfile("height", event.target.value)
                      }
                      placeholder="e.g. 165"
                    />
                    <TextField
                      label="Weight (kg)"
                      type="number"
                      min="1"
                      max="500"
                      step="0.1"
                      value={profile.weight}
                      onChange={(event) =>
                        updateProfile("weight", event.target.value)
                      }
                      placeholder="e.g. 60"
                    />
                  </div>

                  {Number(profile.height) > 0 && Number(profile.weight) > 0 && (
                    <div className="mt-5 rounded-xl bg-teal-50 p-4">
                      <p className="text-sm font-medium text-teal-900">
                        BMI estimate
                      </p>
                      <p className="mt-1 text-2xl font-bold text-teal-800">
                        {(
                          Number(profile.weight) /
                          (Number(profile.height) / 100) ** 2
                        ).toFixed(1)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-teal-800">
                        BMI is a screening measure, not a diagnosis.
                      </p>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                  <h3 className="text-lg font-bold text-slate-900">
                    🩺 Medical background
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Optional notes for your personal reference.
                  </p>
                  <div className="mt-5 space-y-5">
                    <TextAreaField
                      label="Existing medical conditions"
                      value={profile.conditions}
                      onChange={(event) =>
                        updateProfile("conditions", event.target.value)
                      }
                      placeholder="Conditions you want to note"
                    />
                    <TextAreaField
                      label="Medications or supplements"
                      value={profile.medications}
                      onChange={(event) =>
                        updateProfile("medications", event.target.value)
                      }
                      placeholder="Optional medication notes"
                    />
                    <TextAreaField
                      label="Known allergies"
                      value={profile.allergies}
                      onChange={(event) =>
                        updateProfile("allergies", event.target.value)
                      }
                      placeholder="Optional allergy notes"
                    />
                    <TextAreaField
                      label="Family health history"
                      value={profile.familyHistory}
                      onChange={(event) =>
                        updateProfile("familyHistory", event.target.value)
                      }
                      placeholder="Relevant family health history"
                    />
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                  <h3 className="text-lg font-bold text-slate-900">
                    🌿 Lifestyle
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Your usual habits and routines.
                  </p>
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <TextField
                      label="Usual sleep duration (hours)"
                      type="number"
                      min="0"
                      max="24"
                      step="0.5"
                      value={profile.usualSleep}
                      onChange={(event) =>
                        updateProfile("usualSleep", event.target.value)
                      }
                      placeholder="Hours per night"
                    />
                    <SelectField
                      label="Activity level"
                      value={profile.activityLevel}
                      onChange={(event) =>
                        updateProfile("activityLevel", event.target.value)
                      }
                      options={[
                        "Sedentary",
                        "Light",
                        "Moderate",
                        "Active",
                        "Very active",
                      ]}
                    />
                    <SelectField
                      label="Caffeine consumption"
                      value={profile.caffeine}
                      onChange={(event) =>
                        updateProfile("caffeine", event.target.value)
                      }
                      options={[
                        "Never",
                        "Rarely",
                        "Occasionally",
                        "Daily",
                        "Multiple times a day",
                      ]}
                    />
                    <SelectField
                      label="Usual stress level"
                      value={profile.stressLevel}
                      onChange={(event) =>
                        updateProfile("stressLevel", event.target.value)
                      }
                      options={[
                        "Low",
                        "Moderate",
                        "High",
                        "Varies",
                        "Prefer not to say",
                      ]}
                    />
                    <div className="sm:col-span-2">
                      <TextAreaField
                        label="Dietary notes or restrictions"
                        value={profile.dietaryNotes}
                        onChange={(event) =>
                          updateProfile("dietaryNotes", event.target.value)
                        }
                        placeholder="Optional dietary notes"
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                  <h3 className="text-lg font-bold text-slate-900">
                    📊 Health tracking preferences
                  </h3>
                  <div className="mt-5 space-y-5">
                    <TextAreaField
                      label="Health goals"
                      value={profile.healthGoals}
                      onChange={(event) =>
                        updateProfile("healthGoals", event.target.value)
                      }
                      placeholder="What would you like to track?"
                    />
                    <TextAreaField
                      label="Symptoms to monitor"
                      value={profile.monitoredSymptoms}
                      onChange={(event) =>
                        updateProfile("monitoredSymptoms", event.target.value)
                      }
                      placeholder="e.g. headache, fatigue"
                    />
                    <TextAreaField
                      label="Possible triggers you've noticed"
                      value={profile.possibleTriggers}
                      onChange={(event) =>
                        updateProfile("possibleTriggers", event.target.value)
                      }
                      placeholder="Things you suspect may be associated with symptoms"
                    />
                    <SelectField
                      label="Preferred tracking frequency"
                      value={profile.trackingFrequency}
                      onChange={(event) =>
                        updateProfile("trackingFrequency", event.target.value)
                      }
                      options={[
                        "Daily",
                        "Twice a day",
                        "As needed",
                        "Weekly review",
                      ]}
                    />

                    {[
                      {
                        key: "reminder",
                        title: "Daily reminder preference",
                        description:
                          "Save your preference for regular check-ins. Notifications are not implemented in this demo.",
                      },
                      {
                        key: "trackMood",
                        title: "Include mood tracking",
                        description:
                          "Choose to focus on mood in your tracking routine.",
                      },
                      {
                        key: "trackSleep",
                        title: "Include sleep tracking",
                        description:
                          "Choose to focus on sleep in your tracking routine.",
                      },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(profile[item.key])}
                          onChange={(event) =>
                            updateProfile(item.key, event.target.checked)
                          }
                          className="mt-1 h-4 w-4 accent-teal-600"
                        />
                        <span>
                          <span className="block font-medium text-slate-800">
                            {item.title}
                          </span>
                          <span className="mt-1 block text-sm leading-5 text-slate-500">
                            {item.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </section>

                {profileMessage && (
                  <p
                    role="status"
                    className="rounded-xl bg-teal-50 p-4 text-sm font-medium text-teal-800"
                  >
                    {profileMessage}
                  </p>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-600 px-6 py-3 font-semibold text-white transition hover:bg-teal-700"
                  >
                    {hasSavedProfile ? "Save Changes" : "Create Profile"}
                  </button>
                  {hasSavedProfile ? (
                    <button
                      type="button"
                      onClick={handleCancelProfileEdit}
                      className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetProfile}
                      className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Reset profile
                    </button>
                  )}
                </div>
              </form>
            )}

            <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <h3 className="font-semibold text-amber-950">
                Privacy and health information
              </h3>
              <p className="mt-2 text-sm leading-6 text-amber-900">
                Your health profile and symptom logs are stored in your Supabase
                account and are restricted by user-specific database access
                policies. Avoid sharing your login credentials or using shared
                devices without signing out. ChronoHealth provides tracking
                summaries, not medical diagnoses.
              </p>
            </section>

            {footer}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
