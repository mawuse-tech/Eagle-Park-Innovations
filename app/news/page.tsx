import type { Metadata } from "next";
import NewsListing from "@/src/news/NewsListing";
export const metadata: Metadata = {
  title: "News & Events | EPI",
  description: "News and training events from Eagle Park Innovations.",
};
export default function NewsPage() {
  return <NewsListing />;
}
