import { NoPermission } from "../components/ui";
import { useSession } from "../auth/use-session";

export default function NoPermissionRoute() {
  const { user } = useSession();
  return <div className="p-6"><NoPermission role={user?.role} /></div>;
}
