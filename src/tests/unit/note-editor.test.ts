import { mount } from "@vue/test-utils";
import { afterEach, expect, test } from "vitest";
import NoteEditor from "@/modules/examples/NoteEditor.vue";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

function setup(draft = false, reviewRequired = false) {
  const wrapper = mount(NoteEditor, {
    props: {
      note: null,
      audience: "document",
      writable: true,
      busy: false,
      draft,
      reviewRequired,
    },
  });
  cleanups.push(() => wrapper.unmount());
  return wrapper;
}

test.each([false, true])("empty entries cannot be submitted with draft mode %s", async (draft) => {
  const wrapper = setup(draft);
  const action = wrapper.get<HTMLButtonElement>('button[type="submit"]');
  expect(action.text()).toContain(draft ? "Stage change" : "Sign & commit");
  for (const [title, body] of [
    ["", ""],
    ["A title", ""],
    ["A title", " \n\t "],
    [" \t ", "Some content"],
  ]) {
    await wrapper.get("#note-title").setValue(title);
    await wrapper.get("#note-body").setValue(body);
    expect(action.element.disabled).toBe(true);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("save")).toBeUndefined();
  }
  await wrapper.get("#note-title").setValue("  A title  ");
  await wrapper.get("#note-body").setValue("  Keep this formatting.\n");
  expect(action.element.disabled).toBe(false);
  await wrapper.get("form").trigger("submit");
  expect(wrapper.emitted("save")).toEqual([
    [
      {
        id: expect.stringMatching(/^[0-9a-f]{8}-/i),
        title: "A title",
        body: "  Keep this formatting.\n",
        audience: "document",
      },
    ],
  ]);
});

test("history review remains available with empty fields without attempting a save", async () => {
  const wrapper = setup(false, true);
  const action = wrapper.get<HTMLButtonElement>('button[type="submit"]');
  expect(action.text()).toContain("Inspect history");
  expect(action.element.disabled).toBe(false);
  expect(action.element.formNoValidate).toBe(true);
  await wrapper.get("form").trigger("submit");
  expect(wrapper.emitted("inspect")).toHaveLength(1);
  expect(wrapper.emitted("save")).toBeUndefined();
});

test.each([false, true])(
  "blank and unchanged edits are blocked with draft mode %s",
  async (draft) => {
    const wrapper = setup(draft);
    const note = {
      id: "note",
      title: "A title",
      body: "Original content.",
      audience: "document" as const,
    };
    await wrapper.setProps({ note });
    const action = wrapper.get<HTMLButtonElement>('button[type="submit"]');
    for (const [title, body] of [
      [note.title, note.body],
      ["  A title  ", note.body],
      ["", note.body],
      [" \t ", note.body],
      [note.title, ""],
      [note.title, " \n\t "],
    ]) {
      await wrapper.get("#note-title").setValue(title);
      await wrapper.get("#note-body").setValue(body);
      expect(action.element.disabled).toBe(true);
      await wrapper.get("form").trigger("submit");
      expect(wrapper.emitted("save")).toBeUndefined();
    }
    await wrapper.get("#note-title").setValue(note.title);
    await wrapper.get("#note-body").setValue("A meaningful edit.");
    expect(action.element.disabled).toBe(false);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("save")).toEqual([[{ ...note, body: "A meaningful edit." }]]);
    await wrapper.setProps({ note: { ...note, body: "A meaningful edit." } });
    expect(action.element.disabled).toBe(true);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("save")).toHaveLength(1);
  },
);

test("busy or read-only editors reject direct submission, including history-review actions", async () => {
  const wrapper = setup();
  await wrapper.get("#note-title").setValue("A title");
  await wrapper.get("#note-body").setValue("Some content.");
  for (const state of [
    { writable: true, busy: true },
    { writable: false, busy: false },
  ]) {
    await wrapper.setProps({ ...state, reviewRequired: false });
    await wrapper.get("form").trigger("submit");
    await wrapper.setProps({ reviewRequired: true });
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("save")).toBeUndefined();
    expect(wrapper.emitted("inspect")).toBeUndefined();
  }
});
