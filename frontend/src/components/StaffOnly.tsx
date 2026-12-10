import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import { Alert, AlertDescription } from "./ui/alert.tsx";

// Hides the children from non-staff users. The backend still enforces the rule.
export default function StaffOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user?.is_staff) {
    return (
      <Alert variant="destructive">
        <AlertDescription>You are not allowed to manage items.</AlertDescription>
      </Alert>
    );
  }
  return <>{children}</>;
}
