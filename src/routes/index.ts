import type { RouteRecordRaw } from "vue-router";
import demoRoutes from "./demo";
import homeRoutes from "./home";
import inspectRoutes from "./inspect";
import solidRoutes from "./examples/solid";

export const routes: RouteRecordRaw[] = [
  ...demoRoutes,
  ...homeRoutes,
  ...inspectRoutes,
  ...solidRoutes,
  {
    path: "/:pathMatch(.*)*",
    redirect: "/",
  },
];
