"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchBoard, fetchMe, logout, saveBoard } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { ChatSidebar } from "@/components/ChatSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";

type Status = "loading" | "signedOut" | "ready";

export const Workspace = () => {
  const [status, setStatus] = useState<Status>("loading");
  const [username, setUsername] = useState("");
  const [board, setBoard] = useState<BoardData | null>(null);

  const loadBoard = async (user: string) => {
    setUsername(user);
    setBoard(await fetchBoard());
    setStatus("ready");
  };

  useEffect(() => {
    (async () => {
      const me = await fetchMe();
      if (me) {
        await loadBoard(me.username);
      } else {
        setStatus("signedOut");
      }
    })().catch(() => setStatus("signedOut"));
  }, []);

  const handleBoardChange = (next: BoardData) => {
    setBoard(next);
    saveBoard(next).catch((err) => console.error("Failed to save board:", err));
  };

  const handleLogout = async () => {
    await logout();
    setBoard(null);
    setStatus("signedOut");
  };

  if (status === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center gap-2">
        <Loader2
          className="h-4 w-4 animate-spin text-[var(--gray-text)]"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
          Loading...
        </p>
      </main>
    );
  }

  if (status === "signedOut" || board === null) {
    return (
      <LoginForm
        onSuccess={(user) => {
          setStatus("loading");
          loadBoard(user).catch(() => setStatus("signedOut"));
        }}
      />
    );
  }

  return (
    <>
      <KanbanBoard
        board={board}
        onBoardChange={handleBoardChange}
        username={username}
        onLogout={handleLogout}
      />
      <ChatSidebar onBoardUpdate={setBoard} />
    </>
  );
};
