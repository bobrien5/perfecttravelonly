import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

// Slugs are spelled out rather than imported, so a typo in the config fails here.
const EMAILED_PATHS = [
  "/deals/sandals-negril-7-nights-jan-apr-2027",
  "/deals/riu-palace-antillas-aruba-7-nights-jan-apr-2027",
  "/deals/hyatt-zilara-cap-cana-7-nights-jan-apr-2027",
];

describe("dead links from the 2026-12-22 newsletter", () => {
  it.each(EMAILED_PATHS)("temporarily redirects %s to /deals", async (source) => {
    const rules = await nextConfig.redirects!();
    expect(rules.filter((r) => r.source === source)).toEqual([
      { source, destination: "/deals", permanent: false },
    ]);
  });

  it("leaves the /deals hub and other deal pages alone", async () => {
    const rules = await nextConfig.redirects!();
    const dealSources = rules.map((r) => r.source).filter((s) => s.startsWith("/deals"));
    expect(dealSources.sort()).toEqual([...EMAILED_PATHS].sort());
  });
});
