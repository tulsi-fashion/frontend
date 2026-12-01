"use client";

import { useState, useEffect } from "react";
import { Eye, EyeOff, Lock, Mail, Receipt, Boxes, BarChart3 } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Field from "@/components/ui/Field";
import { Alert } from "@/components/ui/Feedback";

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function getDate() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const FEATURES = [
  { icon: Receipt, text: "Fast billing & printable invoices" },
  { icon: Boxes, text: "Live stock across every size" },
  { icon: BarChart3, text: "Daily sales & due reports" },
];

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [greeting, setGreeting] = useState("");
  const [dateStr, setDateStr]   = useState("");
  const [year, setYear]         = useState<number | null>(null);

  useEffect(() => {
    setGreeting(getGreeting());
    setDateStr(getDate());
    setYear(new Date().getFullYear());
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        setError(data?.error?.message || "Email or password is incorrect. Please try again.");
        return;
      }
      const token = data?.success?.data?.token || data?.success?.data?.accessToken;
      const refreshToken = data?.success?.data?.refresh_token;
      if (token) {
        localStorage.setItem("tf_token", token);
        if (refreshToken) localStorage.setItem("tf_refresh_token", refreshToken);
        window.location.href = "/dashboard";
      } else {
        setError("Login failed. Please try again.");
      }
    } catch {
      setError("Unable to connect. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-canvas">

      {/* ── Brand panel (desktop) ─────────────────────────────────── */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] relative overflow-hidden flex-col justify-between bg-primary text-white tf-fade-in">
        {/* Decorative shapes */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-white/[0.06]" />
          <div className="absolute top-1/3 -right-28 w-80 h-80 rounded-full border border-white/10" />
          <div className="absolute top-1/3 -right-14 w-56 h-56 rounded-full border border-white/10" />
          <div className="absolute -bottom-40 left-1/4 w-[460px] h-[460px] rounded-full bg-primary-hover/60" />
          <svg className="absolute inset-0 w-full h-full opacity-[0.08]">
            <defs>
              <pattern id="tf-login-dots" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.2" fill="currentColor" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#tf-login-dots)" />
          </svg>
        </div>

        {/* Logo */}
        <div className="relative z-10 p-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center">
            <span className="font-bold text-[15px] tracking-tight">TF</span>
          </div>
          <div className="leading-tight">
            <p className="font-semibold text-base">Tulshi Fashion</p>
            <p className="text-white/60 text-xs">Billing &amp; Inventory</p>
          </div>
        </div>

        {/* Message */}
        <div className="relative z-10 px-10 xl:px-14">
          <p className="text-white/60 text-sm mb-3 min-h-5">{dateStr}</p>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight mb-5">
            Run your shop,<br />not your paperwork.
          </h1>
          <p className="text-white/75 text-[15px] leading-relaxed max-w-sm">
            Bills, stock, customers and daily reports for Tulshi Fashion, all in one place.
          </p>

          <ul className="mt-9 space-y-3 tf-list-in">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                <span className="w-8 h-8 rounded-lg bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 p-10 pt-0">
          <p className="text-white/45 text-xs">© {year ?? ""} Tulshi Fashion · Est. 2024</p>
        </div>
      </aside>

      {/* ── Sign-in ───────────────────────────────────────────────── */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-[420px] tf-pop-in">

          {/* Mobile brand */}
          <div className="flex items-center gap-3 mb-6 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shadow-sm shadow-primary/20">
              <span className="font-bold text-sm">TF</span>
            </div>
            <div className="leading-tight">
              <p className="text-ink font-semibold text-base">Tulshi Fashion</p>
              <p className="text-muted text-xs">Billing &amp; Inventory</p>
            </div>
          </div>

          <div className="bg-surface rounded-2xl border border-line shadow-card p-6 sm:p-8">
            <div className="mb-6">
              <p className="text-primary text-sm font-medium mb-1 min-h-5">{greeting}</p>
              <h2 className="text-ink text-[22px] font-bold tracking-tight">Sign in to your account</h2>
              <p className="text-muted text-sm mt-1">Enter your details below to continue.</p>
            </div>

            {error && <Alert tone="danger" className="mb-5">{error}</Alert>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Email" htmlFor="login-email">
                <Input
                  id="login-email"
                  type="email"
                  icon={Mail}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoComplete="email"
                  className="h-11"
                />
              </Field>

              <Field label="Password" htmlFor="login-password">
                <Input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  icon={Lock}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  className="h-11"
                  suffix={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="p-1.5 rounded-md text-faint hover:text-ink hover:bg-subtle transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />
              </Field>

              <Button type="submit" size="lg" block loading={loading} className="mt-2">
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </div>

          <p className="text-center text-xs text-faint mt-6">
            Tulshi Fashion · Billing &amp; Inventory System
          </p>
        </div>
      </main>
    </div>
  );
}
