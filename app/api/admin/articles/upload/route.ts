import { uploadAdminImage } from "@/src/server/upload-admin-image";

export const runtime = "nodejs";

export function POST(request: Request) {
  return uploadAdminImage(request, "epi-news", "article-image");
}
