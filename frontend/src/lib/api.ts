import type { BoardData } from "@/lib/kanban";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResult = {
  reply: string;
  board: BoardData | null;
};

const errorDetail = async (response: Response): Promise<string> => {
  const body = await response.json().catch(() => null);
  return typeof body?.detail === "string"
    ? body.detail
    : `Request failed (${response.status})`;
};

const request = async (path: string, init?: RequestInit): Promise<Response> => {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw new Error(await errorDetail(response));
  }
  return response;
};

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const fetchMe = async (): Promise<{ username: string } | null> => {
  const response = await fetch("/api/me");
  return response.ok ? response.json() : null;
};

export const login = async (
  username: string,
  password: string
): Promise<{ username: string }> => {
  const response = await request(
    "/api/login",
    jsonRequest("POST", { username, password })
  );
  return response.json();
};

export const logout = async (): Promise<void> => {
  await fetch("/api/logout", { method: "POST" });
};

export const fetchBoard = async (): Promise<BoardData> => {
  const response = await request("/api/board");
  return response.json();
};

export const saveBoard = async (board: BoardData): Promise<void> => {
  await request("/api/board", jsonRequest("PUT", board));
};

export const sendChat = async (
  message: string,
  history: ChatTurn[]
): Promise<ChatResult> => {
  const response = await request(
    "/api/chat",
    jsonRequest("POST", { message, history })
  );
  return response.json();
};
