import type { Post } from "./posts.ts";

export type AdjacentDiaries = {
  previous: Post | null;
  next: Post | null;
};

/**
 * `stem` の日報の直前と直後を、実在する日報の中から選ぶ。
 * 日付の加減算はしないので、日報がない日は自然に飛ばされる。
 */
export function adjacentDiaries(posts: readonly Post[], stem: string): AdjacentDiaries {
  // stem は `YYYY-MM-DD-diary` なので、文字列順がそのまま日付順になる
  const diaries = posts.filter((p) => p.isDiary).sort((a, b) => a.stem.localeCompare(b.stem));
  const index = diaries.findIndex((p) => p.stem === stem);
  if (index === -1) return { previous: null, next: null };

  return { previous: diaries[index - 1] ?? null, next: diaries[index + 1] ?? null };
}
