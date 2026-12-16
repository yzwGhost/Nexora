import { PreviewView } from "@/components/workspace/preview-view";

type PreviewPageProps = {
  searchParams: Promise<{ documentId?: string | string[]; versionId?: string | string[] }>;
};

export default async function PreviewPage({ searchParams }: PreviewPageProps) {
  const query = await searchParams;
  const documentId = typeof query.documentId === "string" && query.documentId ? query.documentId : undefined;
  const versionId = typeof query.versionId === "string" && query.versionId ? query.versionId : undefined;
  return <PreviewView documentId={documentId} versionId={versionId} />;
}
