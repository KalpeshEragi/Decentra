// Supplier depots (FE-27, FE-44): one depot per supplier in the two fenced depot yards on both sides of the highway.
// Each yard has a lane from its truck gate on the highway; depots stand on both sides of the lane. Depots are given
// out in supplier order (the live list is in creation order), alternating between the yards and filling each from the
// highway outwards, so a new supplier takes the next free plot and no depot ever moves. Pins follow the supplier's
// real committed deliveries (Purchasing's records, RECEIVED from the Warehouse). Pure: the same data give the same
// picture.

import type { SupplierDelivery } from "../api";
import { HIGHWAY_Z, Point, Seg, SUPPLIER_PLOTS } from "./cityLayout";

export const LANE_X = 300;                    // each yard's lane, from the truck gate in the middle of the highway side
const COLUMN_X = [281, 319];                  // depot plot centres west and east of the lane
const ROW_STEP = 18;                          // depot plot depth along the lane
const FIRST_ROW = 23;                         // distance from the highway's centre line to the first row
const ROWS = 3;
export const DEPOT_SLOTS = SUPPLIER_PLOTS.length * COLUMN_X.length * ROWS;  // 12

/** A depot plot: its centre, which way is out to the lane (+1: east, -1: west), and the lane point in front of it. */
export type DepotSpot = { x: number; z: number; toLane: 1 | -1; gate: Point; yard: number };

/** The plot of the `i`-th supplier (creation order), or null when every plot is taken. */
export function depotSpot(i: number): DepotSpot | null {
  if (i < 0 || i >= DEPOT_SLOTS) return null;
  const yard = i % 2, slot = Math.floor(i / 2), col = slot % 2, row = Math.floor(slot / 2);
  const away = yard === 0 ? -1 : 1;  // the first yard lies north of the highway (negative z)
  const x = COLUMN_X[col], z = HIGHWAY_Z + away * (FIRST_ROW + row * ROW_STEP);
  return { x, z, toLane: col === 0 ? 1 : -1, gate: [LANE_X, z], yard };
}

/** The two yard lanes, from the highway to the far end of each yard (added to the road network for truck routes). */
export const DEPOT_ROADS: Seg[] = SUPPLIER_PLOTS.map(([, z0, , z1], i) => (
  { x1: LANE_X, z1: HIGHWAY_Z, x2: LANE_X, z2: i === 0 ? z0 + 4 : z1 - 4, w: 8 }));

/** Where a depot's truck stands (its trailer's rear), beside the shed with its cab towards the lane. */
export const truckPad = (s: DepotSpot): Point => [s.x - s.toLane * 2, s.z - 4];

/** The depot of a supplier delivery (by Purchasing's delivery id), with its supplier's name and colour. */
export function depotOfDelivery(suppliers: { id: string; name: string }[], deliveries: SupplierDelivery[], legId: string) {
  const supplierId = deliveries.find((d) => d.leg_id === legId)?.supplier_id;
  const i = suppliers.findIndex((s) => s.id === supplierId), spot = depotSpot(i);
  return spot ? { supplierId: supplierId!, name: suppliers[i].name, colour: supplierColour(i), spot } : null;
}

export type PinColor = "blue" | "amber" | "red" | "green";

/** A depot's pin (FE-27) from its supplier's deliveries: red = a delivery delayed; amber = one arriving today or
 *  tomorrow; blue = committed, on schedule; green = one received today; none = nothing pending. Pending deliveries
 *  outrank a delivery already received. `today`: the simulated day (yyyy-mm-dd). */
export function depotPin(deliveries: SupplierDelivery[], today: string): PinColor | null {
  const pending = deliveries.filter((d) => d.state !== "RECEIVED");
  if (pending.some((d) => d.state === "DELAYED")) return "red";
  const tomorrow = addDay(today);
  if (pending.some((d) => d.delivery_date <= tomorrow)) return "amber";
  if (pending.length) return "blue";
  return deliveries.some((d) => d.delivery_date === today) ? "green" : null;
}

function addDay(day: string): string {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

/** A supplier's own colour (FE-27): fixed by its place in the list, so it never changes on reload. */
const COLOURS = ["#c2410c", "#0f766e", "#7c3aed", "#b45309", "#be123c", "#1d4ed8", "#4d7c0f", "#a21caf", "#0e7490",
  "#9a3412", "#15803d", "#6d28d9"];
export const supplierColour = (i: number) => COLOURS[((i % COLOURS.length) + COLOURS.length) % COLOURS.length];
