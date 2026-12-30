import { DocumentView } from "@/components/workspace/document-view";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <DocumentView documentId={decodeURIComponent(documentId)} />;
}
