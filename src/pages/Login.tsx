import React, { useState } from "react";
import { useTheme } from "next-themes";
import { useToast } from "@/hooks/use-toast";
import { useDispatch } from "@/store/hooks";
import { useLoginMutation } from "@/store/services/api/login";
import { useLazyGetSidebarMenusQuery } from "@/store/services/api/Menu";
import { setCredentials, setMenus } from "@/store/slices/authSlice";
import { userFromLoginResponse } from "@/lib/authUser";
import {
  ArrowRight,
  BarChart3,
  Check,
  Clock3,
  Eye,
  EyeOff,
  Gauge,
  LockKeyhole,
  MapPin,
  Route,
  ShieldCheck,
  User,
  Zap,
  Moon,
  Sun,
} from "lucide-react";
import logoGpsHouse from "@/assets/logo-gpshouse.png";

const Login = () => {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [login, { isLoading }] = useLoginMutation();
  const [fetchSidebarMenus] = useLazyGetSidebarMenusQuery();
  const dispatch = useDispatch();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const inputHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      const response = await login({
        userName: formData.email.trim(),
        password: formData.password,
      }).unwrap();

      const accessToken = response?.token ?? response?.accessToken;
      if (!accessToken) {
        throw { data: { message: "Login response did not include an access token." } };
      }

      const username = formData.email.trim();
      dispatch(
        setCredentials({
          token: accessToken,
          refreshToken: response.refreshToken,
          user: userFromLoginResponse(response, username),
          menus: response.menus ?? [],
        }),
      );

      // Backend login does not return menus; load them from /menu/sidebar.
      if (!response.menus?.length) {
        try {
          const menus = await fetchSidebarMenus().unwrap();
          if (menus.length > 0) dispatch(setMenus(menus));
        } catch {
          // MenusBootstrap will retry after auth; keep login successful.
        }
      }
    } catch (error) {
      const apiError = error as {
        data?: { message?: string };
        error?: string;
      };
      toast({
        title: "Login failed",
        description:
          apiError.data?.message || apiError.error || "Please check your credentials and try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div
      className={`min-h-[100svh] overflow-x-hidden transition-all duration-500 ${
        isDark ? "bg-[#03091c] text-white" : "bg-slate-100 text-slate-900"
      }`}
    >
      {/* =========================================================
          BACKGROUND
      ========================================================= */}

      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {/* Purple glow */}
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-violet-600/30 blur-[130px]" />

        {/* Blue glow */}
        <div className="absolute right-[-150px] top-[15%] h-[500px] w-[500px] rounded-full bg-cyan-500/20 blur-[150px]" />

        {/* Bottom glow */}
        <div className="absolute bottom-[-250px] left-[35%] h-[600px] w-[600px] rounded-full bg-blue-700/20 blur-[160px]" />

        {/* Grid */}
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)
            `,
            backgroundSize: "55px 55px",
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => setTheme(isDark ? "light" : "dark")}
        className="fixed right-3 top-3 z-30 flex h-8 items-center gap-0.5 rounded-full border border-slate-200/80 bg-white/80 p-0.5 shadow-sm backdrop-blur-xl transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 sm:right-5 lg:right-6 lg:top-4"
        aria-label="Toggle theme"
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
            !isDark ? "bg-slate-900 text-white shadow-lg" : "text-slate-400"
          }`}
        >
          <Sun size={14} />
        </span>

        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
            isDark ? "bg-violet-600 text-white shadow-[0_0_20px_rgba(139,92,246,0.5)]" : "text-slate-400"
          }`}
        >
          <Moon size={14} />
        </span>
      </button>

      {/* =========================================================
          MAIN CONTAINER
      ========================================================= */}

      <main className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-[1600px] items-center px-3 py-14 sm:px-5 sm:py-16 lg:px-8 lg:py-5">
        <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 sm:gap-6 lg:min-h-[calc(100svh-2.5rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-8 xl:gap-10">
          {/* =====================================================
              LEFT SIDE
          ===================================================== */}

          <section
            className={`relative flex min-h-[440px] w-full min-w-0 flex-col overflow-hidden rounded-[24px] border p-4 backdrop-blur-sm sm:min-h-[500px] sm:rounded-[36px] sm:p-7 lg:min-h-full lg:p-9 ${
              isDark
                ? "border-white/10 bg-white/[0.025]"
                : "border-slate-200 bg-white/80 shadow-[0_18px_40px_rgba(15,23,42,0.05)]"
            }`}
          >
            {/* Decorative circles */}
            <div className="pointer-events-none absolute -right-32 -top-32 h-[400px] w-[400px] rounded-full border border-cyan-400/10" />
            <div className="pointer-events-none absolute -right-20 -top-20 h-[280px] w-[280px] rounded-full border border-blue-400/10" />

            {/* =================================================
                BRAND
            ================================================= */}

            <div className="relative z-20">
              <div className="flex items-center gap-4">
                <img
                  src={logoGpsHouse}
                  alt="GPS House"
                  className="h-10 w-10 rounded-2xl object-contain sm:h-12 sm:w-12"
                />

                <div>
                  <h1 className={`text-2xl font-black tracking-tight sm:text-3xl ${isDark ? "text-white" : "text-slate-900"}`}>
                    GPS
                  </h1>

                  <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    <span className={isDark ? "text-white" : "text-slate-700"}>Track</span>
                    <span>•</span>
                    <span>Navigate</span>
                    <span>•</span>
                    <span>Stay Connected</span>
                  </div>
                </div>
              </div>
            </div>

            {/* =================================================
                HERO TEXT
            ================================================= */}

            <div className="relative z-20 mt-6 shrink-0 sm:mt-8 lg:mt-[clamp(1.25rem,4vh,3rem)]">
              <div className="max-w-[650px]">
                <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-cyan-400 sm:mb-3 sm:text-xs sm:tracking-[0.25em]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400 shadow-[0_0_15px_#22d3ee]" />
                  Live GPS Intelligence
                </p>

                <h2 className="text-3xl font-black leading-[1.05] tracking-tight sm:text-4xl xl:text-5xl">
                  Smarter Tracking.
                  <br />

                  <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-400 bg-clip-text text-transparent">
                    Safer Tomorrow.
                  </span>
                </h2>

                <p className={`mt-3 max-w-xl text-sm leading-6 sm:mt-4 sm:text-base sm:leading-7 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                  Real-time location tracking, route management and
                  complete fleet visibility — all in one powerful
                  platform.
                </p>
              </div>
            </div>

            <div className="min-h-4 flex-1" aria-hidden="true" />

            {/* Map is in normal flow at the bottom, so short screens scroll instead of clipping it. Cards sit on the map and stay with it. */}
            <div className="relative z-10 -mx-4 -mb-4 mt-4 flex shrink-0 flex-col overflow-hidden bg-gradient-to-t from-slate-200 via-sky-100/80 to-transparent sm:-mx-7 sm:-mb-7 lg:-mx-9 lg:-mb-9 dark:from-blue-950 dark:via-blue-950/80">
              <div className="relative z-30 grid shrink-0 grid-cols-2 gap-2 px-3 pt-3 sm:gap-3 sm:px-6 lg:grid-cols-4 lg:px-8">
                <Feature
                  icon={<MapPin size={19} />}
                  title="Live"
                  subtitle="Tracking"
                />

                <Feature
                  icon={<Route size={19} />}
                  title="Route"
                  subtitle="Optimization"
                />

                <Feature
                  icon={<ShieldCheck size={19} />}
                  title="Trip"
                  subtitle="Safety"
                />

                <Feature
                  icon={<BarChart3 size={19} />}
                  title="Detailed"
                  subtitle="Reports"
                />
              </div>

              <div className="relative h-[132px] sm:h-[168px] lg:h-[clamp(176px,24vh,260px)]">
              {/* City background */}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-300/70 via-sky-100/60 to-transparent dark:from-blue-950 dark:via-blue-950/70" />

              {/* Fake map blocks */}
              <div className="absolute inset-x-0 bottom-0 h-[82%] opacity-30">
                <div className="absolute left-[5%] bottom-[12%] h-20 w-32 rounded-lg bg-slate-400/50 dark:bg-slate-700/60" />
                <div className="absolute left-[24%] bottom-[25%] h-28 w-24 rounded-lg bg-slate-400/40 dark:bg-slate-700/50" />
                <div className="absolute left-[48%] bottom-[5%] h-32 w-44 rounded-lg bg-slate-400/30 dark:bg-slate-700/40" />
                <div className="absolute right-[8%] bottom-[22%] h-24 w-36 rounded-lg bg-slate-400/40 dark:bg-slate-700/50" />
                <div className="absolute right-[30%] bottom-[40%] h-20 w-28 rounded-lg bg-slate-400/30 dark:bg-slate-700/40" />
              </div>

              {/* Roads */}
              <div className="absolute bottom-[10%] left-[-10%] h-3 w-[120%] rotate-[-17deg] rounded-full bg-slate-400/60 dark:bg-slate-700/80" />

              <div className="absolute bottom-[30%] left-[-10%] h-2 w-[120%] rotate-[8deg] bg-slate-400/50 dark:bg-slate-700/70" />

              <div className="absolute bottom-[35%] left-[30%] h-[250px] w-2 rotate-[25deg] bg-slate-400/50 dark:bg-slate-700/70" />

              {/* Neon route */}
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 900 430"
                preserveAspectRatio="none"
              >
                <defs>
                  <filter id="glow">
                    <feGaussianBlur stdDeviation="7" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <linearGradient id="routeGradient">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="50%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>

                <path
                  d="M40 370 C180 330 180 230 310 270 S440 370 540 250 S700 120 850 170"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeOpacity={isDark ? 0.2 : 0.08}
                  strokeWidth="20"
                  filter="url(#glow)"
                />

                <path
                  d="M40 370 C180 330 180 230 310 270 S440 370 540 250 S700 120 850 170"
                  fill="none"
                  stroke="url(#routeGradient)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  filter="url(#glow)"
                />
              </svg>

              {/* Destination marker */}
              <div className="absolute bottom-[18%] right-[8%] sm:right-[16%]">
                <div className="relative">
                  <div className="absolute -inset-5 animate-ping rounded-full bg-cyan-400/20" />

                  <div className="relative flex h-11 w-11 items-center justify-center rounded-full border border-cyan-400/30 bg-cyan-400/10 shadow-[0_0_40px_rgba(34,211,238,0.35)] backdrop-blur-md sm:h-16 sm:w-16 dark:border-cyan-300/40 dark:bg-cyan-400/20 dark:shadow-[0_0_40px_rgba(34,211,238,0.5)]">
                    <MapPin
                      size={28}
                      className="fill-cyan-500 text-cyan-600 sm:h-9 sm:w-9 dark:fill-cyan-300 dark:text-cyan-300"
                    />
                  </div>
                </div>
              </div>

              {/* Vehicle */}
              <img
                src="/carimage.png"
                alt="Tracked vehicle"
                className="absolute bottom-[8%] left-[38%] h-12 w-24 object-contain drop-shadow-[0_6px_10px_rgba(15,23,42,0.25)] sm:bottom-[12%] sm:left-[42%] sm:h-16 sm:w-32 lg:h-20 lg:w-40 dark:drop-shadow-[0_8px_12px_rgba(0,0,0,0.6)]"
              />

              {/* Speed card */}
              {/* <div className="absolute bottom-[26%] left-[7%] w-48 rounded-2xl border border-white/10 bg-[#07142f]/80 p-4 shadow-2xl backdrop-blur-xl">
                <div className="space-y-2 text-xs">
                  <InfoRow
                    icon={<Gauge size={14} />}
                    label="Speed"
                    value="62 km/h"
                  />

                  <InfoRow
                    icon={<MapPin size={14} />}
                    label="Location"
                    value="Delhi, India"
                  />

                  <InfoRow
                    icon={<Clock3 size={14} />}
                    label="Time"
                    value="10:24 AM"
                  />
                </div>
              </div> */}

              {/* Fleet status */}
              <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/85 px-3 py-2 backdrop-blur-xl sm:bottom-5 sm:left-6 sm:gap-3 sm:px-5 sm:py-3 lg:bottom-7 lg:left-8 dark:border-white/10 dark:bg-[#07142f]/80">
                <div className="h-3 w-3 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_15px_#34d399]" />

                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Fleet Online
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    24 / 24 Vehicles Active
                  </p>
                </div>
              </div>

              {/* Bottom gradient */}
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-200/80 to-transparent sm:h-32 dark:from-[#03091c]" />
              </div>
            </div>
          </section>

          {/* =====================================================
              RIGHT LOGIN PANEL
          ===================================================== */}

          <section className="relative flex min-w-0 items-center justify-center">
            {/* Login card */}
            <div className="relative w-full max-w-[550px]">
              {/* Glow behind card */}
              <div className="absolute -inset-5 rounded-[45px] bg-gradient-to-r from-cyan-500/10 via-blue-500/10 to-violet-500/10 blur-2xl" />

              <div className={`relative overflow-hidden rounded-[24px] border p-4 shadow-[0_30px_100px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:rounded-[34px] sm:p-5 ${
                isDark
                  ? "border-white/10 bg-[#08142e]/80"
                  : "border-slate-200 bg-white/90 shadow-[0_30px_80px_rgba(15,23,42,0.10)]"
              }`}>
                {/* Top decorative gradient */}
                <div className="absolute left-0 right-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent" />

                {/* Card decorative glow */}
                <div className="absolute -right-24 -top-24 h-56 w-56 rounded-full bg-violet-500/10 blur-3xl" />

                {/* =================================================
                    CARD HEADER
                ================================================= */}

                <div className="relative z-10">
                  <div className={`mb-2 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold ${
                    isDark
                      ? "border-cyan-400/20 bg-cyan-400/10 text-cyan-300"
                      : "border-cyan-200 bg-cyan-50 text-cyan-700"
                  }`}>
                    <Zap size={14} className={isDark ? "fill-cyan-300" : "fill-cyan-600"} />
                    Welcome Back
                  </div>

                  <h2 className={`text-xl font-bold tracking-tight sm:text-3xl ${isDark ? "text-white" : "text-slate-900"}`}>
                    Login to Your GPS Account
                  </h2>

                  <p className={`mt-1 max-w-md text-sm leading-5 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                    Track your vehicles, manage routes and stay in
                    control — anytime, anywhere.
                  </p>
                </div>

                {/* =================================================
                    FORM
                ================================================= */}

                <form
                  onSubmit={handleLogin}
                  className="relative z-10 mt-3 space-y-2.5"
                >
                  {/* Email */}
                  <div>
                    <label className={`mb-1 block text-xs font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                      Username / Email
                    </label>

                    <div className="group relative">
                      <User
                        size={20}
                        className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                          isDark ? "text-slate-500 group-focus-within:text-cyan-400" : "text-slate-400 group-focus-within:text-cyan-500"
                        }`}
                      />

                      <input
                        type="text"
                        name="email"
                        value={formData.email}
                        onChange={inputHandler}
                        placeholder="Enter your username or email"
                        className={`h-11 w-full rounded-2xl border pl-12 pr-12 text-sm outline-none transition placeholder:text-slate-500 ${
                          isDark
                            ? "border-white/10 bg-white/[0.035] text-white hover:border-white/20 focus:border-cyan-400/50 focus:bg-white/[0.055] focus:ring-4 focus:ring-cyan-400/5"
                            : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                        }`}
                        required
                      />

                      {formData.email && (
                        <div className="absolute right-5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-400">
                          <Check size={14} />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <label className={`mb-1 block text-xs font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                      Password
                    </label>

                    <div className="group relative">
                      <LockKeyhole
                        size={20}
                        className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                          isDark ? "text-slate-500 group-focus-within:text-cyan-400" : "text-slate-400 group-focus-within:text-cyan-500"
                        }`}
                      />

                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        value={formData.password}
                        onChange={inputHandler}
                        placeholder="Enter your password"
                        className={`h-11 w-full rounded-2xl border pl-12 pr-12 text-sm outline-none transition placeholder:text-slate-500 ${
                          isDark
                            ? "border-white/10 bg-white/[0.035] text-white hover:border-white/20 focus:border-cyan-400/50 focus:bg-white/[0.055] focus:ring-4 focus:ring-cyan-400/5"
                            : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                        }`}
                        required
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword((prev) => !prev)
                        }
                        className={`absolute right-5 top-1/2 -translate-y-1/2 transition ${
                          isDark ? "text-slate-500 hover:text-white" : "text-slate-500 hover:text-slate-700"
                        }`}
                        aria-label={
                          showPassword
                            ? "Hide password"
                            : "Show password"
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={20} />
                        ) : (
                          <Eye size={20} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Remember / Forgot */}
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRememberMe((prev) => !prev)
                      }
                      className={`flex items-center gap-2 text-xs transition sm:gap-3 sm:text-sm ${
                        isDark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          rememberMe
                            ? "border-cyan-400 bg-cyan-400 text-[#041127]"
                            : isDark
                              ? "border-white/20 bg-white/5"
                              : "border-slate-300 bg-white"
                        }`}
                      >
                        {rememberMe && <Check size={14} strokeWidth={3} />}
                      </span>

                      Remember me
                    </button>

                    <button
                      type="button"
                      className={`shrink-0 text-xs font-medium transition sm:text-sm ${
                        isDark ? "text-cyan-400 hover:text-cyan-300" : "text-cyan-600 hover:text-cyan-500"
                      }`}
                    >
                      Forgot password?
                    </button>
                  </div>

                  {/* Login */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="group relative flex h-11 w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-600 text-base font-bold text-white shadow-[0_15px_40px_rgba(59,130,246,0.25)] transition duration-300 hover:scale-[1.01] hover:shadow-[0_20px_50px_rgba(59,130,246,0.4)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 opacity-0 transition group-hover:opacity-100" />

                    <span className="relative">{isLoading ? "Logging in..." : "Login"}</span>

                    <span className="absolute right-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 transition group-hover:translate-x-1">
                      <ArrowRight size={21} />
                    </span>
                  </button>
                </form>

                {/* =================================================
                    SECURITY
                ================================================= */}

                <div className="relative z-10 mt-2 flex items-center gap-3 border-t border-white/5 pt-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                    <ShieldCheck size={18} />
                  </div>

                  <p className="min-w-0 text-xs leading-4 text-slate-500">
                    Your location and data are protected with
                    enterprise-grade security.
                  </p>
                </div>

                {/* =================================================
                    BOTTOM DECORATION
                ================================================= */}

                <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 overflow-hidden opacity-30">
                  <svg
                    viewBox="0 0 800 100"
                    className="h-full w-full"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M0 90 L70 50 L120 75 L190 20 L260 65 L330 30 L400 70 L470 25 L550 80 L620 40 L700 65 L800 15"
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="1"
                    />

                    <path
                      d="M0 100 L80 65 L150 90 L230 40 L300 80 L390 45 L460 85 L540 35 L620 90 L710 50 L800 80"
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth="1"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

/* ===============================================================
   SMALL COMPONENTS
=============================================================== */

interface FeatureProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}

const Feature = ({ icon, title, subtitle }: FeatureProps) => {
  return (
    <div className="group min-w-0 rounded-2xl border border-slate-200/80 bg-white/60 p-2.5 backdrop-blur-md transition hover:-translate-y-1 hover:border-cyan-300/60 hover:bg-white/85 sm:p-3 dark:border-white/10 dark:bg-white/[0.035] dark:hover:border-cyan-400/20 dark:hover:bg-white/[0.06]">
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-600 sm:h-10 sm:w-10 dark:bg-gradient-to-br dark:from-blue-500/30 dark:to-cyan-400/10 dark:text-cyan-300">
          {icon}
        </div>

        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
            {title}
          </p>

          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  );
};

interface InfoRowProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

const InfoRow = ({ icon, label, value }: InfoRowProps) => {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <span>{label}</span>
      </div>

      <span className="font-medium text-slate-200">
        {value}
      </span>
    </div>
  );
};

export default Login;