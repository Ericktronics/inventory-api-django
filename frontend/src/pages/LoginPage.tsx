import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import ErrorMessage, { type DisplayableError } from "../components/ErrorMessage.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card, CardContent, CardHeader } from "../components/ui/card.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";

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
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center p-4">
      <Card>
        <CardHeader className="gap-1">
          <p className="text-base font-semibold text-muted-foreground">Inventory</p>
          <h1 className="text-2xl font-semibold">Sign in</h1>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid gap-2">
              <Label htmlFor="login-username" className="justify-start text-left">
                Username
              </Label>
              <Input
                id="login-username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="login-password" className="justify-start text-left">
                Password
              </Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <ErrorMessage error={error} />
            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
