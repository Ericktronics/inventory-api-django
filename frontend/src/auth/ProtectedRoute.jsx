import { Navigate, Outlet, useLocation } from "react-router-dom";
import Loading from "../components/Loading.jsx";
import { useAuth } from "./AuthContext.jsx";

// The backend enforces permissions; this only decides what the UI shows.
export default function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <Loading />;
  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
