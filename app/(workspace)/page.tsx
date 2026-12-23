import { HomeView } from "@/components/workspace/home-view";
import { requireCurrentUserCached } from "@/lib/auth/session";
import { getGameState } from "@/lib/game/service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireCurrentUserCached();
  const state = await getGameState(user.id);
  return <HomeView initialState={state} />;
}
