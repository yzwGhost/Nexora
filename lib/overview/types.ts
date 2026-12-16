export type OverviewDocument = {
  id: string;
  name: string;
  kind: "image" | "markdown" | "pdf";
  updatedAt: string;
};

export type OverviewActivity = {
  id: string;
  documentId: string;
  documentName: string;
  versionNumber: number;
  createdAt: string;
};

export type OverviewData = {
  activeSessions: number;
  markdownDocuments: number;
  totalDocuments: number;
  lastSyncedAt: string | null;
  recentDocuments: OverviewDocument[];
  activities: OverviewActivity[];
};
