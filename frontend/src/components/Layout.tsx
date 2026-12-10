import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button.tsx";

const LINKS = [
  { to: "/items", label: "Items" },
  { to: "/low-stock", label: "Low stock" },
  { to: "/categories", label: "Categories" },
  { to: "/suppliers", label: "Suppliers" },
];

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-4 border-b bg-card px-4 py-3">
        <strong className="text-base font-semibold">Inventory</strong>
        <nav aria-label="Main" className="flex flex-wrap gap-1">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
                  isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground",
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <span className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
          {user?.username}
          <Button type="button" variant="outline" size="sm" onClick={() => logout()}>
            Log out
          </Button>
        </span>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
