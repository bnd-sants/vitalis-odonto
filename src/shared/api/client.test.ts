import { describe, expect, it } from "vitest";
import {
  ForbiddenError,
  IS_PRODUCTION_BACKEND_READY,
  PRODUCTION_GO_LIVE_BLOCKERS,
  REPOSITORY_MODE,
  assertGoLiveAllowed,
} from "@/shared/api/client";

describe("API client DEMO guard & go-live blockers", () => {
  it("mantém adaptador explicitamente marcado como DEMO e não pronto para produção", () => {
    expect(REPOSITORY_MODE).toBe("demo-in-memory");
    expect(IS_PRODUCTION_BACKEND_READY).toBe(false);
    expect(PRODUCTION_GO_LIVE_BLOCKERS).toHaveLength(4);
  });

  it("permite execução local em modo demo, mas bloqueia tentativa de go-live em produção", () => {
    expect(() => assertGoLiveAllowed({ productionFlag: false })).not.toThrow();
    expect(() => assertGoLiveAllowed({ productionFlag: true })).toThrow(ForbiddenError);
    expect(() =>
      assertGoLiveAllowed({
        productionFlag: true,
        repositoryMode: "supabase-pg",
        backendReady: true,
      }),
    ).not.toThrow();
  });
});
