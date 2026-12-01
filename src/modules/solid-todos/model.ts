import { defineModel } from "@ternent/concord";

export type Todo = { id: string; title: string; done: boolean };
export type TodosState = { todos: Todo[] };

export const todosModel = defineModel<TodosState>({
  id: "dev.ternent.solid.todos",
  version: 1,
  initial: () => ({ todos: [] }),
  reduce(state, event, { version }) {
    if (version !== 1) throw new Error("Unsupported to-do version.");
    if (event.type !== "todo.put" && event.type !== "todo.remove")
      throw new Error("Unknown to-do event.");
    const data = event.data;
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      typeof data.id !== "string" ||
      !data.id ||
      data.id.length > 128
    )
      throw new Error("A to-do needs an ID.");
    const index = state.todos.findIndex((todo) => todo.id === data.id);
    if (event.type === "todo.remove") {
      if (index < 0) throw new Error("This to-do no longer exists.");
      return { todos: state.todos.filter((todo) => todo.id !== data.id) };
    }
    if (
      typeof data.title !== "string" ||
      !data.title.trim() ||
      data.title.length > 240 ||
      typeof data.done !== "boolean"
    )
      throw new Error("Use a title of 1–240 characters.");
    const todo = { id: data.id, title: data.title.trim(), done: data.done };
    // Solid controls publication access; the model accepts any verified signer.
    return {
      todos:
        index < 0
          ? [...state.todos, todo]
          : state.todos.map((item, i) => (i === index ? todo : item)),
    };
  },
});
