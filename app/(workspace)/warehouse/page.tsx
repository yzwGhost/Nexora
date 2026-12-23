import { WarehouseView } from "@/components/workspace/warehouse-view";
import { requireCurrentUserCached } from "@/lib/auth/session";
import { getGameState } from "@/lib/game/service";

export const dynamic = "force-dynamic";

export default async function WarehousePage() {
  const user = await requireCurrentUserCached();
  const state = await getGameState(user.id);
  return <WarehouseView state={state} />;
}
