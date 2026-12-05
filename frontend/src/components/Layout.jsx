import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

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
        <strong>Inventory</strong>
        <nav aria-label="Main">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <span>{user?.username}</span>
        <button type="button" onClick={() => logout()}>
          Log out
        </button>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
