import type { RouteModule } from "@/routes/types";

export default [
  {
    path: "/examples/solid",
    name: "solid-todos",
    component: () => import("./RouteSolidTodos.vue"),
  },
] satisfies RouteModule;
