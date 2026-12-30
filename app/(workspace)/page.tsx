import { OverviewView } from "@/components/workspace/overview-view";
import { requireCurrentUserCached } from "@/lib/auth/session";
import { getOverviewData } from "@/lib/overview/service";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const user = await requireCurrentUserCached();
  const query = await searchParams;
  const rawYear = typeof query.year === "string" ? Number.parseInt(query.year, 10) : Number.NaN;
  const data = await getOverviewData(user.id, Number.isFinite(rawYear) ? rawYear : undefined);
  return <OverviewView data={data} />;
}
