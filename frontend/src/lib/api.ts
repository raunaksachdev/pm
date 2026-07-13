import type { BoardData } from "@/lib/kanban";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResult = {
  reply: string;
  board: BoardData | null;
};

const detailOf = async (response: Response): Promise<string> => {
  try {
    const body = await response.json();
    if (typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // fall through
  }
  return `Request failed (${response.status})`;
};

export const fetchMe = async (): Promise<{ username: string } | null> => {
  const response = await fetch("/api/me");
  return response.ok ? response.json() : null;
};

export const login = async (
  username: string,
  password: string
): Promise<{ username: string }> => {
  const response = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) {
    throw new Error(await detailOf(response));
  }
  return response.json();
};

export const logout = async (): Promise<void> => {
  await fetch("/api/logout", { method: "POST" });
};

export const fetchBoard = async (): Promise<BoardData> => {
  const response = await fetch("/api/board");
  if (!response.ok) {
    throw new Error(await detailOf(response));
  }
  return response.json();
};

export const saveBoard = async (board: BoardData): Promise<void> => {
  const response = await fetch("/api/board", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(board),
  });
  if (!response.ok) {
    throw new Error(await detailOf(response));
  }
};

export const sendChat = async (
  message: string,
  history: ChatTurn[]
): Promise<ChatResult> => {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  if (!response.ok) {
    throw new Error(await detailOf(response));
  }
  return response.json();
};
