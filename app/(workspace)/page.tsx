import { OverviewView } from "@/components/workspace/overview-view";
import { requireCurrentUserCached } from "@/lib/auth/session";
import { getOverviewData } from "@/lib/overview/service";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await requireCurrentUserCached();
  const data = await getOverviewData(user.id);
  return <OverviewView data={data} />;
}
