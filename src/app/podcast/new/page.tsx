import { videoTopicSelection } from "@/lib/podcast/video-topic";
import type { Metadata } from "next";
import { PodcastEditor } from "@/components/podcast/PodcastEditor";
import { normalizeStudioTheme, normalizeStudioCast, normalizeStudioGuest } from "@/lib/podcast/studio-themes";
import { normalizeStudioScenario } from "@/lib/podcast/studio-scenarios";
import { bitcoinPodcastTemplate } from "@/lib/podcast/bitcoin-template";
export const metadata: Metadata = { title: "Nuovo podcast · New podcast" };
export default async function NewPodcastPage({ searchParams }: { searchParams: Promise<{ template?: string | string[]; style?: string | string[]; scenario?: string | string[]; cast?: string | string[]; guest?: string | string[]; topicMode?: string | string[]; topicText?: string | string[] }> }) {
  const { template, style, scenario, cast, guest, topicMode, topicText } = await searchParams;
  const initialTalk=template==='bitcoin'?bitcoinPodcastTemplate():undefined;
  return <PodcastEditor key={JSON.stringify([template,style,scenario,cast,guest,topicMode,topicText])} initialTalk={initialTalk} initialTopic={topicMode===undefined&&topicText===undefined?undefined:videoTopicSelection({ topicMode, topicText })}
    initialTheme={style===undefined?undefined:normalizeStudioTheme(style)}
    initialLayout={scenario===undefined?undefined:normalizeStudioScenario(scenario)}
    initialCast={cast===undefined?undefined:normalizeStudioCast(cast)}
    initialGuest={guest===undefined?undefined:normalizeStudioGuest(guest)} />;
}
