import { FilesView } from "@/components/workspace/files-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default function FilesPage() {
  return (
    <WorkspaceShell activeView="files">
      <FilesView />
    </WorkspaceShell>
  );
}
