import * as healthService from "../services/healthService";
import type { HealthStatus } from "../services/healthService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export async function getHealthHandler(_ctx: BaseContext): Promise<HandlerResult<HealthStatus>> {
  return { data: await healthService.checkHealth() };
}
