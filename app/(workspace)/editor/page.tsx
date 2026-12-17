import { redirect } from "next/navigation";

export default async function EditorPage({
  searchParams,
}: {
  searchParams: Promise<{ documentId?: string | string[] }>;
}) {
  const query = await searchParams;
  const documentId = typeof query.documentId === "string" ? query.documentId : "";
  redirect(documentId ? `/files?documentId=${encodeURIComponent(documentId)}&mode=edit` : "/files");
}
