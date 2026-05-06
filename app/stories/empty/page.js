import Link from "next/link";
import styles from "../story.module.css";

export default function EmptyStoriesPage() {
  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <p className={styles.kicker}>Weekly Story</p>
        <h1 className={styles.title}>Stories are not loaded yet</h1>
        <p className={styles.summary}>
          Run the import script to populate the database, then this page will automatically show the most recent
          weekly story.
        </p>
        <div className={styles.navRow}>
          <Link href="/" className={styles.navButton}>
            Refresh Home
          </Link>
        </div>
      </section>
    </main>
  );
}
