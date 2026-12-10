
import { useState } from "react"

function Profile() {
  const [profile, setProfile] = useState(() => {
    const savedProfile = localStorage.getItem("chronohealth-profile")

    return savedProfile
      ? JSON.parse(savedProfile)
      : {
          name: "",
          age: "",
          email: "",
          gender: "",
        }
  })

  const [saved, setSaved] = useState(false)

  function handleChange(event) {
    const { name, value } = event.target

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }))

    setSaved(false)
  }

  function handleSubmit(event) {
    event.preventDefault()

    localStorage.setItem(
      "chronohealth-profile",
      JSON.stringify(profile)
    )

    setSaved(true)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
      <div>
        <p className="text-sm font-medium text-teal-600">
          YOUR ACCOUNT
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          My Profile
        </h1>
        <p className="mt-2 text-slate-500">
          Manage your personal information.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Full Name
          </label>
          <input
            type="text"
            name="name"
            value={profile.name}
            onChange={handleChange}
            placeholder="Enter your name"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-teal-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Age
          </label>
          <input
            type="number"
            name="age"
            min="1"
            max="120"
            value={profile.age}
            onChange={handleChange}
            placeholder="Enter your age"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-teal-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Email Address
          </label>
          <input
            type="email"
            name="email"
            value={profile.email}
            onChange={handleChange}
            placeholder="Enter your email"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-teal-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Gender
          </label>
          <select
            name="gender"
            value={profile.gender}
            onChange={handleChange}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none focus:border-teal-500"
          >
            <option value="">Prefer not to say</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-teal-600 px-5 py-3 font-semibold text-white transition hover:bg-teal-700"
        >
          Save Profile
        </button>

        {saved && (
          <p className="text-sm font-medium text-teal-700">
            Profile saved successfully!
          </p>
        )}
      </form>
    </div>
  )
}

export default Profile
