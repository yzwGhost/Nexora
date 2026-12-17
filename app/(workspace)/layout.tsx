import type { ReactNode } from "react";

import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUserCached } from "@/lib/auth/session";

export default async function WorkspaceLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await requireCurrentUserCached();
  return <WorkspaceShell avatarUrl={user.avatarUrl} username={user.username}>{children}</WorkspaceShell>;
}
