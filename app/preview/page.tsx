import { PreviewView } from "@/components/workspace/preview-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function PreviewPage() {
  const user = await requireCurrentUser();

  return (
    <WorkspaceShell activeView="preview" username={user.username}>
      <PreviewView />
    </WorkspaceShell>
  );
}
