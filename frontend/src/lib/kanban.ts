export type Card = {
  id: string;
  title: string;
  details: string;
};

export type Column = {
  id: string;
  title: string;
  cardIds: string[];
};

export type BoardData = {
  columns: Column[];
  cards: Record<string, Card>;
};

/**
 * Moves `activeId` (a card) next to `overId`, which is either another card or
 * an empty spot in a column (in which case the card lands at the end).
 */
export const moveCard = (
  columns: Column[],
  activeId: string,
  overId: string
): Column[] => {
  const source = columns.find((column) => column.cardIds.includes(activeId));
  const target = columns.find(
    (column) => column.id === overId || column.cardIds.includes(overId)
  );

  if (!source || !target) {
    return columns;
  }

  const sourceCardIds = source.cardIds.filter((cardId) => cardId !== activeId);
  const targetCardIds = target === source ? sourceCardIds : [...target.cardIds];
  const overIndex = target.cardIds.indexOf(overId);

  if (overIndex === -1) {
    targetCardIds.push(activeId);
  } else {
    targetCardIds.splice(overIndex, 0, activeId);
  }

  return columns.map((column) => {
    if (column.id === target.id) {
      return { ...column, cardIds: targetCardIds };
    }
    if (column.id === source.id) {
      return { ...column, cardIds: sourceCardIds };
    }
    return column;
  });
};

export const createId = (prefix: string) => {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${randomPart}${timePart}`;
};
