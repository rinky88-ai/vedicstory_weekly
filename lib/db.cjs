const postgres = require("postgres");
const { DATABASE_URL } = require("./env.cjs");

const globalForSql = globalThis;

function createClient() {
  return postgres(DATABASE_URL, {
    ssl: "require",
    max: 4,
  });
}

const sql = globalForSql.__vedicStorySql || createClient();

if (!globalForSql.__vedicStorySql) {
  globalForSql.__vedicStorySql = sql;
}

async function ensureSchema() {
  await sql`
    create table if not exists "Story" (
      id bigserial primary key,
      title text not null,
      publish_date date not null unique,
      content text not null,
      illustration_prompt text,
      illustration_data_url text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `;

  await sql`
    create table if not exists "WeeklyStoryTable" (
      id bigserial primary key,
      publish_date date not null unique,
      day text not null,
      story_title text not null,
      short_description text,
      source text,
      default_moral text,
      moral_5_7 text not null,
      moral_8_10 text not null,
      moral_11_14 text not null,
      story_id bigint references "Story"(id) on delete cascade,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `;
}

module.exports = {
  sql,
  ensureSchema,
};
