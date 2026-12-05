import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import ErrorMessage, { type DisplayableError } from "../components/ErrorMessage.tsx";
import "../styles/login.css";

const THROTTLED = "Too many sign-in attempts. Wait a minute and try again.";

function toLoginError(error: unknown): DisplayableError {
  if (error instanceof ApiError && error.status === 429) {
    return new ApiError({ status: 429, detail: THROTTLED });
  }
  if (error instanceof ApiError) return error;
  return new Error("Could not reach the server. Try again.");
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const location = useLocation();
  const state: { from?: string } | null = location.state;
  const from = state?.from || "/items";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<DisplayableError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Once login succeeds, the auth status changes and this redirects the user.
  if (status === "authenticated") return <Navigate to={from} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(toLoginError(err));
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <p className="login-app-name">Inventory</p>
      <h1>Sign in</h1>
      <form onSubmit={handleSubmit}>
        <label>
          Username
          <input
            name="username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <ErrorMessage error={error} />
        <button type="submit" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
