import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext.tsx";

// Hides the children from non-staff users. The backend still enforces the rule.
export default function StaffOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user?.is_staff) {
    return <p role="alert">You are not allowed to manage items.</p>;
  }
  return <>{children}</>;
}
