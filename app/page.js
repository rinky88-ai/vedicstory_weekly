import { redirect } from "next/navigation";
import { getMostRecentStoryId } from "../lib/server-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const storyId = await getMostRecentStoryId();
  if (!storyId) {
    return redirect("/stories/empty");
  }

  redirect(`/stories/${storyId}`);
}
