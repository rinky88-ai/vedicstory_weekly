const { readWorkbook } = require("../lib/workbook.cjs");
const { sql, ensureSchema } = require("../lib/db.cjs");
const {
  createFallbackIllustrationDataUrl,
  generateStoryPackage,
  generateIllustrationDataUrl,
} = require("../lib/story-generator.cjs");

function splitIntoParagraphs(text) {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .join("\n\n");
}

async function upsertStoryRow(storyRow, generated) {
  let illustrationDataUrl;

  try {
    illustrationDataUrl = await generateIllustrationDataUrl(generated.illustration_prompt);
  } catch (error) {
    console.warn(`Image generation failed for "${storyRow.storyTitle}". Using placeholder image instead.`);
    console.warn(error.message);
    illustrationDataUrl = createFallbackIllustrationDataUrl(storyRow.storyTitle);
  }

  const storyRows = await sql`
    insert into "Story" (
      title,
      publish_date,
      content,
      illustration_prompt,
      illustration_data_url,
      updated_at
    )
    values (
      ${storyRow.storyTitle},
      ${storyRow.publishDate},
      ${splitIntoParagraphs(generated.story)},
      ${generated.illustration_prompt},
      ${illustrationDataUrl},
      now()
    )
    on conflict (publish_date) do update
    set
      title = excluded.title,
      content = excluded.content,
      illustration_prompt = excluded.illustration_prompt,
      illustration_data_url = excluded.illustration_data_url,
      updated_at = now()
    returning id
  `;

  const storyId = storyRows[0].id;

  await sql`
    insert into "WeeklyStoryTable" (
      publish_date,
      day,
      story_title,
      short_description,
      source,
      default_moral,
      moral_5_7,
      moral_8_10,
      moral_11_14,
      story_id,
      updated_at
    )
    values (
      ${storyRow.publishDate},
      ${storyRow.day},
      ${storyRow.storyTitle},
      ${storyRow.shortDescription},
      ${storyRow.source},
      ${storyRow.defaultMoral},
      ${generated.moral_5_7},
      ${generated.moral_8_10},
      ${generated.moral_11_14},
      ${storyId},
      now()
    )
    on conflict (publish_date) do update
    set
      day = excluded.day,
      story_title = excluded.story_title,
      short_description = excluded.short_description,
      source = excluded.source,
      default_moral = excluded.default_moral,
      moral_5_7 = excluded.moral_5_7,
      moral_8_10 = excluded.moral_8_10,
      moral_11_14 = excluded.moral_11_14,
      story_id = excluded.story_id,
      updated_at = now()
  `;

  return storyId;
}

async function main() {
  const workbookRows = readWorkbook("weekly_sanatan_kids_story_series_2026.xlsx");
  await ensureSchema();

  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : workbookRows.length;
  const targetRows = workbookRows.slice(0, limit);
  const forceRegenerate = process.env.FORCE_REGENERATE === "true";
  const regenerateShortOnly = process.env.REGENERATE_SHORT_ONLY === "true";
  const existingRows = await sql`
    select
      w.publish_date,
      array_length(regexp_split_to_array(coalesce(s.content, ''), E'\\s+'), 1) as word_count
    from "WeeklyStoryTable" w
    left join "Story" s on s.id = w.story_id
  `;
  const existingMap = new Map(
    existingRows.map((row) => [row.publish_date.toISOString().slice(0, 10), Number(row.word_count || 0)]),
  );
  const pendingRows = forceRegenerate
    ? targetRows
    : regenerateShortOnly
      ? targetRows.filter((row) => {
          const wordCount = existingMap.get(row.publishDate);
          return !wordCount || wordCount < 1700 || wordCount > 2300;
        })
      : targetRows.filter((row) => !existingMap.has(row.publishDate));
  const concurrency = Number(process.env.IMPORT_CONCURRENCY || 2);

  let nextIndex = 0;

  async function worker() {
    while (nextIndex < pendingRows.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const row = pendingRows[currentIndex];

      console.log(`[${currentIndex + 1}/${pendingRows.length}] Generating "${row.storyTitle}" (${row.publishDate})`);
      const generated = await generateStoryPackage(row);
      await upsertStoryRow(row, generated);
      console.log(`Saved "${row.storyTitle}"`);
    }
  }

  if (pendingRows.length === 0) {
    console.log("No new weekly stories needed importing.");
  } else {
    await Promise.all(Array.from({ length: Math.min(concurrency, pendingRows.length) }, () => worker()));
  }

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
