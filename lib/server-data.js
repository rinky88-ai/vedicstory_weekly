import { getAdjacentStoryIds as loadAdjacentStoryIds, getMostRecentStoryId as loadMostRecentStoryId, getWeeklyStoryById as loadWeeklyStoryById } from "./server-db";

function currentDateIso() {
  return new Date().toISOString().slice(0, 10);
}

export async function getMostRecentStoryId() {
  return loadMostRecentStoryId(currentDateIso());
}

export async function getWeeklyStory(id) {
  return loadWeeklyStoryById(id);
}

export async function getAdjacentStoryIds(id) {
  return loadAdjacentStoryIds(id);
}
