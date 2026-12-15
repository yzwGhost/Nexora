import { PreviewView } from "@/components/workspace/preview-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default function PreviewPage() {
  return (
    <WorkspaceShell activeView="preview">
      <PreviewView />
    </WorkspaceShell>
  );
}
