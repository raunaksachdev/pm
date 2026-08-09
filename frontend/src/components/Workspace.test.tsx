import { render, screen } from "@testing-library/react";
import { Workspace } from "@/components/Workspace";
import { sampleBoard } from "@/test/board";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubApi = (routes: Record<string, Response>) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = Object.entries(routes).find(([path]) => url.endsWith(path));
      if (!match) {
        throw new Error(`Unexpected fetch: ${url}`);
      }
      return match[1].clone();
    })
  );
};

describe("Workspace", () => {
  it("shows the login form when signed out", async () => {
    stubApi({ "/api/me": jsonResponse(401, { detail: "Not signed in" }) });
    render(<Workspace />);

    expect(
      await screen.findByRole("button", { name: /sign in/i })
    ).toBeInTheDocument();
  });

  it("loads the board when signed in", async () => {
    stubApi({
      "/api/me": jsonResponse(200, { username: "user" }),
      "/api/board": jsonResponse(200, sampleBoard),
    });
    render(<Workspace />);

    expect(
      await screen.findByRole("heading", { name: "Kanban Studio" })
    ).toBeInTheDocument();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });
});
