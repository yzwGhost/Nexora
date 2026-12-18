import { DocumentView } from "@/components/workspace/document-view";

export default async function EditorPage({
  searchParams,
}: {
  searchParams: Promise<{ documentId?: string | string[] }>;
}) {
  const query = await searchParams;
  const documentId = typeof query.documentId === "string" ? query.documentId : "";
  return <DocumentView documentId={documentId} initialMode="edit" />;
}
