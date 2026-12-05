import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthContext.tsx";
import LoginPage from "./LoginPage.tsx";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Answers the two endpoints the login flow uses; `tokenResponse` decides the outcome.
function stubApi(tokenResponse: () => Response) {
  const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(async (path) => {
    if (path === "/api/v1/auth/token/") return tokenResponse();
    if (path === "/api/v1/auth/me/") {
      return jsonResponse({ username: "ada", is_staff: true, can_record_movement: true });
    }
    throw new Error(`unexpected request to ${path}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// The first request to `path`, with its headers and JSON body. Fails the test if absent.
function callTo(fetchMock: ReturnType<typeof stubApi>, path: string) {
  const call = fetchMock.mock.calls.find(([called]) => called === path);
  if (!call) throw new Error(`no request to ${path}`);
  const init = call[1];
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  return { headers: new Headers(init?.headers), body };
}

function renderLogin() {
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/items" element={<p>Items page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

async function submitCredentials(user: UserEvent, username = "ada", password = "pw") {
  await user.type(screen.getByLabelText("Username"), username);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LoginPage", () => {
  it("shows the application name above the heading", () => {
    stubApi(() => jsonResponse({ token: "t" }));
    renderLogin();
    expect(screen.getByText("Inventory")).toBeInTheDocument();
  });

  it("signs in, stores the token and goes to the items page", async () => {
    const fetchMock = stubApi(() => jsonResponse({ token: "secret-token" }));
    const user = userEvent.setup();
    renderLogin();

    await submitCredentials(user);

    expect(await screen.findByText("Items page")).toBeInTheDocument();
    expect(sessionStorage.getItem("inventory.token")).toBe("secret-token");
    const meCall = callTo(fetchMock, "/api/v1/auth/me/");
    expect(meCall.headers.get("Authorization")).toBe("Token secret-token");
    const tokenCall = callTo(fetchMock, "/api/v1/auth/token/");
    expect(tokenCall.body).toEqual({ username: "ada", password: "pw" });
  });

  it("shows a clear message when sign-in is throttled (429)", async () => {
    stubApi(() =>
      jsonResponse({ detail: "Request was throttled. Expected available in 60 seconds." }, 429),
    );
    const user = userEvent.setup();
    renderLogin();

    await submitCredentials(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many sign-in attempts. Wait a minute and try again.",
    );
    expect(sessionStorage.getItem("inventory.token")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("shows the API's message for wrong credentials", async () => {
    stubApi(() =>
      jsonResponse({ non_field_errors: ["Unable to log in with provided credentials."] }, 400),
    );
    const user = userEvent.setup();
    renderLogin();

    await submitCredentials(user, "ada", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to log in with provided credentials.",
    );
    expect(screen.queryByText("Items page")).not.toBeInTheDocument();
  });

  it("explains when the server cannot be reached", async () => {
    stubApi(() => {
      throw new TypeError("Failed to fetch");
    });
    const user = userEvent.setup();
    renderLogin();

    await submitCredentials(user);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server"),
    );
  });
});
