import { Role } from "@bakery-os/shared";
import { useAuth } from "@/lib/auth-context";

// «CRM: просмотр» (owner, 03.12.2026): reads everything, marks «написали», changes nothing else. The server refuses
// every other write anyway; this only keeps buttons that would be refused off the screen.
export function useCrmReadOnly(): boolean {
  const { user } = useAuth();
  return user?.role === Role.CRM_VIEWER;
}
