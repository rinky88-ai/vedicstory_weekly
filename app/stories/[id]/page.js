import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdjacentStoryIds, getWeeklyStory } from "../../../lib/server-data";
import styles from "../story.module.css";

export const dynamic = "force-dynamic";

function formatDate(dateValue) {
  const date = new Date(dateValue);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function StoryBody({ content }) {
  const paragraphs = content.split(/\n{2,}/).filter(Boolean);

  return (
    <div className={styles.storyBody}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

function MoralCard({ label, text, tone }) {
  return (
    <article className={`${styles.moralCard} ${styles[tone]}`}>
      <p className={styles.moralLabel}>{label}</p>
      <p className={styles.moralText}>{text}</p>
    </article>
  );
}

export default async function StoryPage({ params }) {
  const { id } = await params;
  const story = await getWeeklyStory(Number(id));
  if (!story) {
    notFound();
  }

  const navigation = await getAdjacentStoryIds(Number(id));

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <div className={styles.headerRow}>
          <div>
            <p className={styles.kicker}>Vedic Story Weekly</p>
            <h1 className={styles.title}>{story.story_title}</h1>
            <p className={styles.meta}>{formatDate(story.publish_date)}</p>
          </div>
          <div className={styles.badge}>{story.day}</div>
        </div>

        <p className={styles.summary}>{story.short_description}</p>

        {story.illustration_data_url ? (
          <div className={styles.imageFrame}>
            <img src={story.illustration_data_url} alt={story.story_title} className={styles.storyImage} />
          </div>
        ) : null}

        <StoryBody content={story.content} />

        <section className={styles.moralSection}>
          <div className={styles.moralHeader}>
            <h2>Moral of the Story</h2>
            <p>Same story, explained in a way each age group can connect with.</p>
          </div>
          <div className={styles.moralGrid}>
            <MoralCard label="Ages 5-7" text={story.moral_5_7} tone="sunny" />
            <MoralCard label="Ages 8-10" text={story.moral_8_10} tone="mint" />
            <MoralCard label="Ages 11-14" text={story.moral_11_14} tone="rose" />
          </div>
        </section>

        <div className={styles.navRow}>
          {navigation.newerId ? (
            <Link href={`/stories/${navigation.newerId}`} className={styles.navButton}>
              Newer Story
            </Link>
          ) : (
            <span className={styles.navButtonDisabled}>Newest Story</span>
          )}

          {navigation.olderId ? (
            <Link href={`/stories/${navigation.olderId}`} className={styles.navButton}>
              Older Story
            </Link>
          ) : (
            <span className={styles.navButtonDisabled}>Oldest Story</span>
          )}
        </div>
      </section>
    </main>
  );
}
