import { OverviewView } from "@/components/workspace/overview-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default function Home() {
  return (
    <WorkspaceShell activeView="overview">
      <OverviewView />
    </WorkspaceShell>
  );
}
