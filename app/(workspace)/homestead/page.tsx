import { HomesteadView } from "@/components/workspace/homestead-view";
import { requireCurrentUserCached } from "@/lib/auth/session";
import { getGameState } from "@/lib/game/service";

export const dynamic = "force-dynamic";

export default async function HomesteadPage() {
  const user = await requireCurrentUserCached();
  const state = await getGameState(user.id);
  return <HomesteadView state={state} />;
}
