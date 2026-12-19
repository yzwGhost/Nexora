export type OverviewDocumentKind = "image" | "markdown" | "pdf";

export type OverviewDocument = {
  id: string;
  name: string;
  kind: OverviewDocumentKind;
  sizeBytes: number;
  folderPath: string | null;
  updatedAt: string;
};

export type OverviewActivityAction = "update" | "category" | "favorite" | "note";

export type OverviewActivity = {
  id: string;
  documentId: string;
  documentName: string;
  documentKind: OverviewDocumentKind;
  versionNumber: number;
  action: OverviewActivityAction;
  detail: string;
  createdAt: string;
};

export type OverviewActivityDay = {
  date: string;
  count: number;
};

export type OverviewData = {
  activeSessions: number;
  markdownDocuments: number;
  totalDocuments: number;
  folderCount: number;
  lastSyncedAt: string | null;
  recentDocuments: OverviewDocument[];
  activities: OverviewActivity[];
  activityYear: number;
  activityTotal: number;
  activityDays: OverviewActivityDay[];
  availableYears: number[];
};
