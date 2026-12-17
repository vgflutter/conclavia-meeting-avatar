import { PodcastEditor } from "@/components/podcast/PodcastEditor";

export default async function EditPodcastPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preparation?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <PodcastEditor id={id} preparationReview={query.preparation === "review"} />;
}
