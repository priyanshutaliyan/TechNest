import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Auth from "../src/Auth";
import Home from "../src/Home";
import Cloud from "../src/pages/cloud";
import Chat from "../src/pages/chat";
import Tasks from "../src/pages/tasks";
import { vi } from "vitest";
vi.mock("../src/api", () => ({
  token: null,
  api: { get: async () => [] },
  run: (fn) => fn(),
  date: String,
}));
afterEach(cleanup);
const data = {
  members: [],
  files: [],
  tasks: [],
  activity: [],
  folders: [],
  space: { name: "Test" },
  messages: [],
  channels: [],
};
function view(Component, props = {}) {
  render(
    <MemoryRouter>
      <Component
        user={{ name: "Mira" }}
        data={data}
        write
        search=""
        {...props}
      />
    </MemoryRouter>,
  );
}
test("password checklist and visibility", () => {
  view(Auth, { mode: "register" });
  const input = screen.getByLabelText("Password");
  fireEvent.change(input, { target: { value: "Example12345" } });
  fireEvent.click(screen.getByLabelText("Show Password"));
  expect(input.type).toBe("text");
  expect(
    screen.getByText("Add a special character such as @ or !"),
  ).toBeTruthy();
});
test("real dashboard counts", () => {
  view(Home);
  expect(screen.getByText("Welcome back, Mira")).toBeTruthy();
});
test("cloud filtering", () => {
  view(Cloud, {
    data: {
      ...data,
      files: [
        { _id: "1", name: "Guide.md", type: "md", size: 32, favourites: [] },
      ],
      versions: [],
    },
  });
  fireEvent.change(screen.getByPlaceholderText("Search files"), {
    target: { value: "Readme" },
  });
  expect(screen.getByText("No matching files.")).toBeTruthy();
});
test("channel composer", () => {
  view(Chat);
  expect(screen.getByPlaceholderText("Message or /help")).toBeTruthy();
});
test("task requires confirmation", () => {
  view(Tasks);
  fireEvent.click(screen.getByText("Create task"));
  expect(screen.getByText("Confirm task")).toBeTruthy();
});
