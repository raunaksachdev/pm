import { CheckCircle2, CircleDot, Inbox, ListTodo, Search } from "lucide-react";

type ColumnIconProps = {
  title: string;
  className?: string;
};

export const ColumnIcon = ({ title, className }: ColumnIconProps) => {
  const normalized = title.trim().toLowerCase();

  if (normalized.includes("backlog")) {
    return <Inbox className={className} aria-hidden="true" />;
  }
  if (normalized.includes("discovery") || normalized.includes("research")) {
    return <Search className={className} aria-hidden="true" />;
  }
  if (
    normalized.includes("progress") ||
    normalized.includes("doing") ||
    normalized.includes("active")
  ) {
    return <ListTodo className={className} aria-hidden="true" />;
  }
  if (
    normalized.includes("done") ||
    normalized.includes("complete") ||
    normalized.includes("shipped")
  ) {
    return <CheckCircle2 className={className} aria-hidden="true" />;
  }
  return <CircleDot className={className} aria-hidden="true" />;
};
