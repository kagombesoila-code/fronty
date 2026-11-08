"use client";

import React, { useState } from "react";
import { Lock, Mail, Loader2, ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAccounting } from "@/lib/context/accounting-context";

export function AuthScreen() {
  const { signIn, signUp, signInDemo } = useAccounting();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast.error("Please enter both email and password.");
      return;
    }

    try {
      setLoading(true);
      if (isSignUp) {
        await signUp(email.trim(), password);
        toast.success("Account created successfully!");
      } else {
        await signIn(email.trim(), password);
        toast.success("Signed in successfully!");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async () => {
    try {
      setDemoLoading(true);
      await signInDemo();
      toast.success("Signed in as Demo CPA!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Demo sign in failed";
      toast.error(msg);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-xs">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-800">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
            LedgerFlow Workspace
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Sign in or register to manage your clients, projects, and documents from scratch.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-zinc-700"
            >
              Email address
            </label>
            <div className="relative mt-1">
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cpa@ledgerflow.com"
                className="w-full rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-hidden"
              />
              <Mail className="absolute right-3 top-2.5 h-4 w-4 text-zinc-400 pointer-events-none" />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-zinc-700"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-hidden"
            />
          </div>

          <button
            type="submit"
            disabled={loading || demoLoading}
            className="flex w-full items-center justify-center gap-2 rounded bg-zinc-900 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? "Create Account" : "Sign In"}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-zinc-400">or</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDemoSignIn}
          disabled={loading || demoLoading}
          className="flex w-full items-center justify-center gap-2 rounded border border-zinc-200 bg-zinc-50 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50"
        >
          {demoLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Quick Demo Sign-In (Instant Access)</span>
            </>
          )}
        </button>

        <div className="mt-6 text-center text-xs text-zinc-500">
          {isSignUp ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                className="font-medium text-zinc-900 underline hover:text-zinc-700"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              Need an account?{" "}
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                className="font-medium text-zinc-900 underline hover:text-zinc-700"
              >
                Create one now
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
