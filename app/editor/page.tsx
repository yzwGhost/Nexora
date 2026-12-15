import { EditorView } from "@/components/workspace/editor-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function EditorPage() {
  const user = await requireCurrentUser();

  return (
    <WorkspaceShell activeView="editor" username={user.username}>
      <EditorView />
    </WorkspaceShell>
  );
}
