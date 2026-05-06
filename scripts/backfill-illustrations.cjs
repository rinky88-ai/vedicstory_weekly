const { sql, ensureSchema } = require("../lib/db.cjs");
const { generateIllustrationDataUrl } = require("../lib/story-generator.cjs");

function isPlaceholderImage(dataUrl) {
  return (
    !dataUrl ||
    dataUrl.includes("Illustration%20Placeholder") ||
    dataUrl.includes("Illustration Placeholder")
  );
}

async function loadStories(limit, force) {
  const rows = await sql`
    select
      w.id as weekly_story_id,
      w.story_title,
      w.publish_date,
      s.id as story_id,
      s.illustration_prompt,
      s.illustration_data_url
    from "WeeklyStoryTable" w
    join "Story" s on s.id = w.story_id
    order by w.publish_date asc
  `;

  const filteredRows = rows.filter((row) => {
    if (!row.illustration_prompt) {
      return false;
    }

    return force || isPlaceholderImage(row.illustration_data_url);
  });

  return typeof limit === "number" ? filteredRows.slice(0, limit) : filteredRows;
}

async function updateIllustration(story) {
  const illustrationDataUrl = await generateIllustrationDataUrl(story.illustration_prompt);

  await sql`
    update "Story"
    set
      illustration_data_url = ${illustrationDataUrl},
      updated_at = now()
    where id = ${story.story_id}
  `;
}

async function main() {
  await ensureSchema();

  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;
  const force = process.argv.includes("--force");
  const concurrency = Math.max(1, Number(process.env.ILLUST_CONCURRENCY || 1));
  const stories = await loadStories(limit, force);

  if (stories.length === 0) {
    console.log("No stories need illustration backfill.");
    await sql.end();
    return;
  }

  console.log(`Backfilling illustrations for ${stories.length} stories with concurrency ${concurrency}.`);

  let nextIndex = 0;

  async function worker() {
    while (nextIndex < stories.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const story = stories[currentIndex];

      console.log(
        `[${currentIndex + 1}/${stories.length}] Generating illustration for "${story.story_title}" (${story.publish_date.toISOString().slice(0, 10)})`,
      );
      await updateIllustration(story);
      console.log(`Saved illustration for "${story.story_title}"`);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, stories.length) }, () => worker()));
  await sql.end();
}

main().catch(async (error) => {
  console.error(error);
  try {
    await sql.end();
  } catch (closeError) {
    console.error(closeError);
  }
  process.exit(1);
});
