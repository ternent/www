import { expect, test } from "vitest";
import { listName, listUrl } from "@/modules/solid-todos/location";

test("filenames resolve inside the advertised Pod root with a JSON extension", () => {
  expect(listUrl("https://storage.example/pod-id", "Shopping list")).toBe(
    "https://storage.example/pod-id/Shopping%20list.json",
  );
  expect(listUrl("https://storage.example/pod-id/", "todos.json")).toBe(
    "https://storage.example/pod-id/todos.json",
  );
  expect(listUrl("https://storage.example/pod-id/", "  Café#today.JSON  ")).toBe(
    "https://storage.example/pod-id/Caf%C3%A9%23today.JSON",
  );
});

test("a filename cannot navigate away from the Pod root or name a folder", () => {
  for (const filename of [
    "",
    " ",
    ".",
    "..",
    "../outside",
    "folder/todos.json",
    "folder\\todos",
    "https://other.example/file",
    "bad\u0000name",
  ]) {
    expect(() => listUrl("https://storage.example/pod/", filename)).toThrow("filename");
  }
});

test("storage roots must be HTTP(S) container locations", () => {
  for (const pod of [
    "/relative",
    "file:///pod",
    "https://user:pass@storage.example/pod",
    "https://storage.example/pod?query",
    "https://storage.example/pod#fragment",
  ]) {
    expect(() => listUrl(pod, "todos.json")).toThrow();
  }
});

test("list headings show readable filenames and tolerate malformed URL escapes", () => {
  expect(listName("https://storage.example/pod/Weekend%20plans.json")).toBe("Weekend plans");
  expect(listName("https://storage.example/pod/%zz.json")).toBe("%zz.json");
  expect(listName("https://storage.example/pod/")).toBe("To-dos");
});
