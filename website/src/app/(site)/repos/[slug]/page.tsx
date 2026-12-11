import type { Metadata } from "next";
import { ListingDetailPage, listingMetadata } from "@/components/listing-detail";

export async function generateMetadata({ params }: PageProps<"/repos/[slug]">): Promise<Metadata> {
  return listingMetadata((await params).slug);
}

export default function RepoDetailPage({ params }: PageProps<"/repos/[slug]">) {
  return <ListingDetailPage params={params} expect="repo" />;
}
