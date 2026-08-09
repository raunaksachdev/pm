import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatSidebar } from "@/components/ChatSidebar";
import { sampleBoard } from "@/test/board";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
});

const openAndSend = async (message: string) => {
  await userEvent.click(screen.getByTestId("chat-toggle"));
  await userEvent.type(screen.getByTestId("chat-input"), message);
  await userEvent.click(screen.getByTestId("chat-send"));
};

describe("ChatSidebar", () => {
  it("shows the assistant reply", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(200, { reply: "You have five columns.", board: null })
        )
    );
    const onBoardUpdate = vi.fn();
    render(<ChatSidebar onBoardUpdate={onBoardUpdate} />);

    await openAndSend("How many columns?");

    expect(
      await screen.findByText("You have five columns.")
    ).toBeInTheDocument();
    expect(onBoardUpdate).not.toHaveBeenCalled();
  });

  it("applies a board update from the AI", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(200, { reply: "Added a card.", board: sampleBoard })
        )
    );
    const onBoardUpdate = vi.fn();
    render(<ChatSidebar onBoardUpdate={onBoardUpdate} />);

    await openAndSend("Add a card");

    expect(await screen.findByText("Added a card.")).toBeInTheDocument();
    expect(onBoardUpdate).toHaveBeenCalledWith(sampleBoard);
  });

  it("shows a graceful message when the AI is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(503, { detail: "OPENROUTER_API_KEY is not configured." })
        )
    );
    render(<ChatSidebar onBoardUpdate={vi.fn()} />);

    await openAndSend("Hello");

    expect(
      await screen.findByText(/AI is unavailable: OPENROUTER_API_KEY/i)
    ).toBeInTheDocument();
  });
});
