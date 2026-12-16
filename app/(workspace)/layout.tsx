import type { ReactNode } from "react";

import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function WorkspaceLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await requireCurrentUser();
  return <WorkspaceShell username={user.username}>{children}</WorkspaceShell>;
}
