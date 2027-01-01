import type { AdjacentDiaries } from "../../ssg/diary-nav.ts";

/** `2025-10-09-diary` → `2025年10月9日` */
function dateLabel(stem: string): string {
  const [year, month, day] = stem.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export default function DiaryNav({ previous, next }: AdjacentDiaries) {
  if (!previous && !next) {
    return <></>;
  }

  return (
    <nav aria-label="前後の日報" className="flex justify-between gap-2 mt-8">
      {previous ? (
        <a className="btn btn-sm md:btn-md" href={previous.url}>
          {`← ${dateLabel(previous.stem)}`}
        </a>
      ) : null}
      {next ? (
        <a className="btn btn-sm md:btn-md ml-auto" href={next.url}>
          {`${dateLabel(next.stem)} →`}
        </a>
      ) : null}
    </nav>
  );
}
