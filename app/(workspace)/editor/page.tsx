import { EditorView } from "@/components/workspace/editor-view";

type EditorPageProps = {
  searchParams: Promise<{ documentId?: string | string[] }>;
};

export default async function EditorPage({ searchParams }: EditorPageProps) {
  const query = await searchParams;
  const documentId = typeof query.documentId === "string" && query.documentId ? query.documentId : undefined;
  return <EditorView documentId={documentId} />;
}
