import { rssResponse } from "@/lib/rss";

export function GET() {
  return rssResponse("en");
}
