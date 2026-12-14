import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import App from "./App";

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const destinations = [
  { label: "Overview", path: "/" },
  { label: "Tasks", path: "/tasks" },
  { label: "Projects", path: "/projects" },
  { label: "Timetable", path: "/timetable" },
  { label: "Learning", path: "/learning" },
  { label: "DSA Practice", path: "/dsa" },
  { label: "Habits", path: "/habits" },
  { label: "Notes", path: "/notes" },
  { label: "Settings", path: "/settings" },
];

function menuButton() {
  return screen.getByRole("button", { name: "Open navigation" });
}

function openDrawer() {
  return screen.getByRole("dialog", { name: "Navigation" });
}

describe("dashboard", () => {
  it("renders the command-center overview", () => {
    renderAt("/");

    expect(screen.getByRole("heading", { name: "Today's priorities" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Today's schedule" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Learning progress" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quick access" })).toBeInTheDocument();
    expect(screen.getByText("Demo data")).toBeInTheDocument();
    expect(screen.getByText("Python — async patterns")).toBeInTheDocument();
    expect(screen.getByText("DSA — sliding window set")).toBeInTheDocument();
  });

  it("shows the daily progress metrics", () => {
    renderAt("/");

    const progress = screen.getByRole("region", { name: "Daily progress" });
    for (const label of ["Completed", "Remaining", "Focus time", "Learning"]) {
      expect(within(progress).getByText(label)).toBeInTheDocument();
    }
    expect(within(progress).getByText("2 / 5")).toBeInTheDocument();
  });

  it("updates progress when a priority is completed", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(
      screen.getByRole("checkbox", {
        name: "Mark Read SQL window functions chapter as complete",
      }),
    );

    expect(screen.getByText("3 / 5")).toBeInTheDocument();
    expect(screen.getByText("2 remaining")).toBeInTheDocument();
  });

  it("adds a task through the local demo form", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(screen.getByRole("button", { name: "Add task" }));
    await user.type(screen.getByLabelText("Task title"), "Write release notes");
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(screen.getByText("Write release notes")).toBeInTheDocument();
    expect(screen.getByText("2 / 6")).toBeInTheDocument();
    expect(screen.getByText("4 remaining")).toBeInTheDocument();
  });
});

describe("navigation", () => {
  it("exposes every navigation destination as a link", () => {
    renderAt("/");

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));

    for (const { path } of destinations) {
      expect(hrefs).toContain(path);
    }
  });

  it.each(destinations)("marks $label as active at $path", ({ label, path }) => {
    renderAt(path);

    const activeLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");

    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]).toHaveAccessibleName(label);
  });

  it("shows the not-found page for an unknown route", () => {
    renderAt("/does-not-exist");

    expect(screen.getByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByText("Unknown route")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Overview" })).toHaveAttribute("href", "/");
  });
});

describe("mobile navigation", () => {
  it("is closed initially and opens when the menu button is clicked", async () => {
    const user = userEvent.setup();
    renderAt("/");

    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();

    await user.click(menuButton());

    expect(menuButton()).toHaveAttribute("aria-expanded", "true");
    expect(openDrawer()).toBeInTheDocument();

    const drawer = openDrawer();
    for (const { label } of destinations) {
      expect(within(drawer).getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("closes when Escape is pressed", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(menuButton());
    expect(openDrawer()).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });

  it("closes when the backdrop is clicked", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(menuButton());
    const panel = openDrawer();
    const backdrop = panel.previousElementSibling as HTMLElement;

    expect(backdrop).not.toBeNull();

    await user.click(backdrop);

    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });

  it("closes after selecting a navigation link and navigates", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(menuButton());
    await user.click(within(openDrawer()).getByRole("link", { name: "Tasks" }));

    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Tasks" })).toBeInTheDocument();
  });

  it("moves focus into the drawer and returns it to the trigger when closed", async () => {
    const user = userEvent.setup();
    renderAt("/");

    const trigger = menuButton();
    await user.click(trigger);

    expect(screen.getByRole("button", { name: "Close navigation" })).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(trigger).toHaveFocus();
  });
});