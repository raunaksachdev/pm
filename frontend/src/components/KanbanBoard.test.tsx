import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { sampleBoard } from "@/test/board";

const onLogout = vi.fn();

const Harness = () => {
  const [board, setBoard] = useState(sampleBoard);
  return (
    <KanbanBoard
      board={board}
      onBoardChange={setBoard}
      username="user"
      onLogout={onLogout}
    />
  );
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    render(<Harness />);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("shows the signed-in user and a sign out button", async () => {
    render(<Harness />);
    expect(screen.getByText("user")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /sign out/i }));
    expect(onLogout).toHaveBeenCalled();
  });

  it("renames a column", async () => {
    render(<Harness />);
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card", async () => {
    render(<Harness />);
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });

  it("rejects a whitespace-only card title", async () => {
    render(<Harness />);
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "   ");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(
      within(column).getByText(/title cannot be empty/i)
    ).toBeInTheDocument();
  });

  it("reverts an empty column title to Untitled on blur", async () => {
    render(<Harness />);
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input).toHaveValue("Untitled");
  });
});
