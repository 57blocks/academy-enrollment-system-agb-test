import { flatRoutes } from "@react-router/fs-routes";
import type { RouteConfig } from "@react-router/dev/routes";

// File-based routes: adding a file under app/routes adds a route; there is no central list to edit.
export default flatRoutes() satisfies RouteConfig;
