import { FilesView } from "@/components/workspace/files-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function FilesPage() {
  const user = await requireCurrentUser();

  return (
    <WorkspaceShell activeView="files" username={user.username}>
      <FilesView />
    </WorkspaceShell>
  );
}
