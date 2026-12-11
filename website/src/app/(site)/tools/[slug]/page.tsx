import type { Metadata } from "next";
import { ListingDetailPage, listingMetadata } from "@/components/listing-detail";

export async function generateMetadata({ params }: PageProps<"/tools/[slug]">): Promise<Metadata> {
  return listingMetadata((await params).slug);
}

export default function ToolDetailPage({ params }: PageProps<"/tools/[slug]">) {
  return <ListingDetailPage params={params} expect="tool" />;
}
