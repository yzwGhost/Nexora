import { OverviewView } from "@/components/workspace/overview-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function Home() {
  const user = await requireCurrentUser();

  return (
    <WorkspaceShell activeView="overview" username={user.username}>
      <OverviewView />
    </WorkspaceShell>
  );
}
