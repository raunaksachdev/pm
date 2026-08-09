import {
  CheckCircle2,
  CircleDot,
  Inbox,
  ListTodo,
  Search,
  type LucideIcon,
} from "lucide-react";

const iconsByKeyword: [keywords: string[], icon: LucideIcon][] = [
  [["backlog"], Inbox],
  [["discovery", "research"], Search],
  [["progress", "doing", "active"], ListTodo],
  [["done", "complete", "shipped"], CheckCircle2],
];

type ColumnIconProps = {
  title: string;
  className?: string;
};

export const ColumnIcon = ({ title, className }: ColumnIconProps) => {
  const normalized = title.trim().toLowerCase();
  const match = iconsByKeyword.find(([keywords]) =>
    keywords.some((keyword) => normalized.includes(keyword))
  );
  const Icon = match ? match[1] : CircleDot;

  return <Icon className={className} aria-hidden="true" />;
};
