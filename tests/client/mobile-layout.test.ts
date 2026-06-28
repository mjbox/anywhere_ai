import { describe, expect, test } from "vitest";
import { shouldCloseDrawerAfterSessionSelect, shouldUseMobileDrawerLayout } from "../../src/client/mobile-layout";

describe("mobile layout helpers", () => {
  test("uses a drawer layout on narrow screens", () => {
    expect(
      shouldUseMobileDrawerLayout({
        matchMedia: (query) => ({ matches: query === "(max-width: 760px)" }),
        navigator: { maxTouchPoints: 0 }
      })
    ).toBe(true);
  });

  test("uses a drawer layout when vertical space is constrained", () => {
    expect(
      shouldUseMobileDrawerLayout({
        matchMedia: (query) => ({ matches: query === "(max-height: 620px)" }),
        navigator: { maxTouchPoints: 0 }
      })
    ).toBe(true);
  });

  test("uses a drawer layout on touch tablets even with a wide viewport", () => {
    expect(
      shouldUseMobileDrawerLayout({
        matchMedia: (query) => ({ matches: query === "(pointer: coarse)" }),
        navigator: { maxTouchPoints: 5 }
      })
    ).toBe(true);
  });

  test("keeps the persistent sidebar on non-touch desktop browsers", () => {
    expect(
      shouldUseMobileDrawerLayout({
        matchMedia: () => ({ matches: false }),
        navigator: { maxTouchPoints: 0 }
      })
    ).toBe(false);
  });

  test("closes the drawer after session selection only in drawer layout", () => {
    expect(shouldCloseDrawerAfterSessionSelect(true)).toBe(true);
    expect(shouldCloseDrawerAfterSessionSelect(false)).toBe(false);
  });
});
