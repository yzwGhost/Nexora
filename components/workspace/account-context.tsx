"use client";

import { createContext, useContext } from "react";

export type AccountProfile = { avatarUrl: string | null; username: string };

export type WorkspaceAccountValue = {
  openAccount: () => void;
  profile: AccountProfile;
  setProfile: (profile: AccountProfile) => void;
};

export const WorkspaceAccountContext = createContext<WorkspaceAccountValue | null>(null);

export function useWorkspaceAccount() {
  const value = useContext(WorkspaceAccountContext);
  if (!value) throw new Error("useWorkspaceAccount must be used inside WorkspaceShell.");
  return value;
}
