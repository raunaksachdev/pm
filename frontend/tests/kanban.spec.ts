import { expect, test, type Page } from "@playwright/test";

const login = async (page: Page) => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(
    page.getByRole("heading", { name: "Kanban Studio" })
  ).toBeVisible();
};

test("rejects invalid credentials", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(
    page.getByText("Invalid username or password")
  ).toBeVisible();
});

test("signs in and shows the kanban board", async ({ page }) => {
  await login(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("signs out back to the login screen", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page.getByLabel("Username")).toBeVisible();
});

test("adds a card and it persists across reload", async ({ page }) => {
  await login(page);
  const title = `Playwright card ${Date.now()}`;
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill(title);
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText(title)).toBeVisible();

  await page.reload();
  await expect(
    page.locator('[data-testid^="column-"]').first().getByText(title)
  ).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await login(page);
  const handle = page.getByTestId("card-handle-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const handleBox = await handle.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!handleBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("chat sidebar responds to a message", async ({ page }) => {
  await login(page);
  await page.getByTestId("chat-toggle").click();
  await page.getByTestId("chat-input").fill("Hello");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("chat-message-user")).toContainText("Hello");
  // Without an OPENROUTER_API_KEY this is the graceful error bubble; with a
  // key it is a real model reply. Either way an assistant message appears.
  await expect(page.getByTestId("chat-message-assistant")).toBeVisible({
    timeout: 30_000,
  });
});
