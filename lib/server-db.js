import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, {
  ssl: "require",
  max: 1,
});

export async function getMostRecentStoryId(referenceDate) {
  const rows = await sql`
    select id
    from "WeeklyStoryTable"
    where publish_date <= ${referenceDate}
    order by publish_date desc
    limit 1
  `;

  return rows[0]?.id || null;
}

export async function getWeeklyStoryById(id) {
  const rows = await sql`
    select
      w.id,
      w.publish_date,
      w.day,
      w.story_title,
      w.short_description,
      w.source,
      w.default_moral,
      w.moral_5_7,
      w.moral_8_10,
      w.moral_11_14,
      s.content,
      s.illustration_data_url
    from "WeeklyStoryTable" w
    join "Story" s on s.id = w.story_id
    where w.id = ${id}
    limit 1
  `;

  return rows[0] || null;
}

export async function getAdjacentStoryIds(id) {
  const currentRows = await sql`
    select publish_date
    from "WeeklyStoryTable"
    where id = ${id}
    limit 1
  `;

  if (!currentRows[0]) {
    return { newerId: null, olderId: null };
  }

  const publishDate = currentRows[0].publish_date;

  const olderRows = await sql`
    select id
    from "WeeklyStoryTable"
    where publish_date < ${publishDate}
    order by publish_date desc
    limit 1
  `;

  const newerRows = await sql`
    select id
    from "WeeklyStoryTable"
    where publish_date > ${publishDate}
    order by publish_date asc
    limit 1
  `;

  return {
    newerId: newerRows[0]?.id || null,
    olderId: olderRows[0]?.id || null,
  };
}
