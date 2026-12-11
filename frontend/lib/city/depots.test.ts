import { describe, expect, it } from "vitest";
import type { SupplierDelivery } from "../api";
import { inRect, SUPPLIER_PLOTS } from "./cityLayout";
import { DEPOT_SLOTS, depotPin, depotSpot } from "./depots";

const d = (delivery_date: string, state: SupplierDelivery["state"] = "COMMITTED"): SupplierDelivery =>
  ({ leg_id: delivery_date + state, supplier_id: "s", sku: "CHIP", quantity: "10", delivery_date, state });

describe("supplier depots (FE-27, FE-44)", () => {
  it("gives plots out along both yards in supplier order, each inside its yard, none shared, and never moves one", () => {
    const spots = Array.from({ length: DEPOT_SLOTS }, (_, i) => depotSpot(i)!);
    expect(spots.slice(0, 2).map((s) => s.yard)).toEqual([0, 1]);  // the second supplier opens the other yard
    spots.forEach((s) => expect(inRect(s.x, s.z, SUPPLIER_PLOTS[s.yard])).toBe(true));
    expect(new Set(spots.map((s) => `${s.x},${s.z}`)).size).toBe(DEPOT_SLOTS);
    expect(depotSpot(3)).toEqual(depotSpot(3));  // a function of the place in the list only
    expect(depotSpot(DEPOT_SLOTS)).toBeNull();
  });

  it("pins a depot: delayed beats arriving soon beats committed; received shows only on its day", () => {
    const today = "2026-11-13";
    expect(depotPin([], today)).toBeNull();
    expect(depotPin([d("2026-11-20")], today)).toBe("blue");
    expect(depotPin([d("2026-11-14"), d("2026-11-20")], today)).toBe("amber");  // tomorrow
    expect(depotPin([d("2026-11-14"), d("2026-11-25", "DELAYED")], today)).toBe("red");
    expect(depotPin([d(today, "RECEIVED")], today)).toBe("green");
    expect(depotPin([d("2026-11-12", "RECEIVED")], today)).toBeNull();          // yesterday's: no longer news
    expect(depotPin([d(today, "RECEIVED"), d("2026-11-20")], today)).toBe("blue");  // pending outranks received
  });
});
