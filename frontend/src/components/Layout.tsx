import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";

const LINKS = [
  { to: "/items", label: "Items" },
  { to: "/low-stock", label: "Low stock" },
  { to: "/categories", label: "Categories" },
  { to: "/suppliers", label: "Suppliers" },
];

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="app">
      <header className="app-header">
        <strong className="app-brand">Inventory</strong>
        <nav aria-label="Main" className="app-nav">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <span className="app-user">
          {user?.username}
          <button type="button" onClick={() => logout()}>
            Log out
          </button>
        </span>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
