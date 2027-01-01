import { test } from "vite-plus/test";
import * as fc from "fast-check";
import { assert, assertEquals } from "./_asserts.ts";
import { adjacentDiaries } from "../ssg/diary-nav.ts";
import type { Post } from "../ssg/posts.ts";

// 狭い日付範囲にして、連続日と飛びの両方が出るようにする
const postsArb = fc
  .uniqueArray(fc.record({ day: fc.integer({ min: 0, max: 60 }), isDiary: fc.boolean() }), {
    selector: (p) => `${p.day}-${p.isDiary}`,
    maxLength: 30,
  })
  .map((items) =>
    items.map(({ day, isDiary }) => {
      const date = new Date(Date.UTC(2025, 0, 1 + day)).toISOString().slice(0, 10);
      const stem = `${date}-${isDiary ? "diary" : "hello"}`;
      return { stem, url: `/blog/${stem}/`, isDiary } as Post;
    }),
  );

test("PBT: 実在する日報だけを返し、間に別の日報がなく、前後が対称", async () => {
  await fc.assert(
    fc.property(postsArb, (posts) => {
      const diaries = posts.filter((p) => p.isDiary);
      for (const diary of diaries) {
        const { previous, next } = adjacentDiaries(posts, diary.stem);
        const older = diaries.filter((p) => p.stem < diary.stem);
        const newer = diaries.filter((p) => p.stem > diary.stem);

        assertEquals(previous === null, older.length === 0);
        assertEquals(next === null, newer.length === 0);
        if (previous) {
          assert(diaries.includes(previous) && previous.stem < diary.stem);
          assert(!older.some((p) => p.stem > previous.stem));
          assertEquals(adjacentDiaries(posts, previous.stem).next, diary);
        }
        if (next) {
          assert(diaries.includes(next) && next.stem > diary.stem);
          assert(!newer.some((p) => p.stem < next.stem));
          assertEquals(adjacentDiaries(posts, next.stem).previous, diary);
        }
      }
    }),
  );
});

test("PBT: 入力順に依存せず、入力を変更しない", async () => {
  await fc.assert(
    fc.property(
      postsArb.chain((posts) =>
        fc.tuple(fc.constant(posts), fc.shuffledSubarray(posts, { minLength: posts.length })),
      ),
      ([posts, shuffled]) => {
        const before = [...shuffled];
        for (const p of posts) {
          assertEquals(adjacentDiaries(shuffled, p.stem), adjacentDiaries(posts, p.stem));
        }
        assertEquals(shuffled, before);
      },
    ),
  );
});
