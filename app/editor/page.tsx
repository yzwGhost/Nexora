import { EditorView } from "@/components/workspace/editor-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default function EditorPage() {
  return (
    <WorkspaceShell activeView="editor">
      <EditorView />
    </WorkspaceShell>
  );
}
