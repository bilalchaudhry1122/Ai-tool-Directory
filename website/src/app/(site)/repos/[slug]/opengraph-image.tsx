import { listingShareImage } from "@/lib/listing-share";
import { SHARE_SIZE } from "@/lib/share-card";

export const alt = "GitHub repository overview";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  return listingShareImage((await params).slug);
}
