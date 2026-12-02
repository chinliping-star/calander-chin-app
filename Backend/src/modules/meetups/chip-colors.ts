/**
 * Chip colour of a meetup: only the host (the person who created it) picks it,
 * and everyone sees that colour. Older picks by other people are ignored.
 */
export function hostColor(
  colors: { user_id: { toString(): string }; color: string }[] | undefined,
  hostId: string,
): string | null {
  return colors?.find((c) => c.user_id.toString() === hostId)?.color ?? null;
}
