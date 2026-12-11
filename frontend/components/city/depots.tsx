"use client";
// The supplier depots (FE-27, FE-44): one per supplier from the live list, on its own plot in the depot yards (plots,
// colours and pins: lib/city/depots.ts). A depot is a shed with the supplier's name, its truck in the supplier's
// colour, and pallets of the goods it is delivering. No agent and no office: suppliers are simulated, not agents.
// The pin follows the supplier's real deliveries; its truck leaves for the warehouse on a real `MaterialReceived`
// (lib/city/forklifts.ts) and the parked one is hidden meanwhile.

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Live, SupplierDelivery } from "@/lib/api";
import { DepotSpot, depotPin, depotSpot, DEPOT_ROADS, DEPOT_SLOTS, supplierColour, truckPad } from "@/lib/city/depots";
import { busyDepots, TruckRun } from "@/lib/city/forklifts";
import { Block, Clickable, MapPin, PIN_COLORS, Sign, Tag, useCity } from "./kit";
import { Pallet, Truck } from "./warehouse";

const SHED = { w: 12, d: 14, h: 6 };
const MAX_GOODS = 3;
const HIGHWAY_HALF = 8;  // pallets in a depot yard: one per item it has on the way

export function SupplierDepots({ live, trucks }: { live: Live | null; trucks: TruckRun[] }) {
  const suppliers = live?.suppliers ?? [];
  const bySupplier = useMemo(() => {
    const m = new Map<string, SupplierDelivery[]>();
    for (const d of live?.supplier_deliveries ?? []) m.set(d.supplier_id, [...(m.get(d.supplier_id) ?? []), d]);
    return m;
  }, [live?.supplier_deliveries]);

  // a depot whose truck is on its way shows no parked truck (checked each frame, like the dock doors)
  const parked = useRef(new Map<string, THREE.Group>());
  useFrame(() => {
    const busy = busyDepots(trucks, performance.now());
    parked.current.forEach((g, id) => { g.visible = !busy.has(id); });
  });

  const today = live?.clock.day ?? "";
  const extra = suppliers.length - DEPOT_SLOTS;
  return (
    <>
      <DepotLanes />
      {suppliers.slice(0, DEPOT_SLOTS).map((s, i) => (
        <Depot key={s.id} id={s.id} name={s.name} colour={supplierColour(i)} spot={depotSpot(i)!}
          deliveries={bySupplier.get(s.id) ?? []} today={today}
          truckRef={(g) => { if (g) parked.current.set(s.id, g); else parked.current.delete(s.id); }} />
      ))}
      {extra > 0 && <Tag at={[300, 2, -28]} text="Supplier depots full" sub={`${extra} more suppliers have no depot`} always />}
    </>
  );
}

function Depot({ id, name, colour, spot, deliveries, today, truckRef }: {
  id: string; name: string; colour: string; spot: DepotSpot; deliveries: SupplierDelivery[]; today: string;
  truckRef: (g: THREE.Group | null) => void;
}) {
  const { kit } = useCity();
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 }), [colour]);
  const { x, z, toLane } = spot;
  const shedX = x - toLane * 9, [padX, padZ] = truckPad(spot);
  const pin = depotPin(deliveries, today);
  const goods = [...new Set(deliveries.filter((d) => d.state !== "RECEIVED").map((d) => d.sku))].slice(0, MAX_GOODS);
  return (
    <Clickable sel={{ kind: "depot", id, at: [x, 0, z], label: name }}>
      <group>
        <Block x={shedX} z={z} w={SHED.w} d={SHED.d} h={SHED.h} mat={kit.wall} />
        <Block x={shedX} z={z} w={SHED.w + 0.6} d={SHED.d + 0.6} h={0.5} y={SHED.h} mat={roof} />
        <Block x={shedX + toLane * (SHED.w / 2)} z={z + 3} w={0.3} d={5} h={4.4} mat={kit.wallShade} />
        <Sign text={name} color={colour} pos={[shedX + toLane * (SHED.w / 2 + 0.05), 5, z - 2.5]} rot={(toLane * Math.PI) / 2} w={7} h={1.4} />
        <group ref={truckRef}><Truck at={[padX, 0, padZ]} rot={(toLane * Math.PI) / 2} label={name} colour={colour} /></group>
        {goods.map((sku, k) => (
          <group key={sku} position={[x + toLane * (1 + k * 4.2), 0, z + 4.5]}>
            <Pallet raw />
            <Block x={0} z={0} w={3} d={3} h={1.6} y={0.36} mat={kit.crate} />
            <Sign text={sku} color={colour} pos={[0, 2.2, 1.55]} w={3} h={0.8} />
          </group>
        ))}
        {pin && <MapPin at={[shedX, SHED.h + 1, z]} color={PIN_COLORS[pin]} />}
      </group>
    </Clickable>
  );
}

/** The paved lane of each depot yard, from its truck gate on the highway (the trucks drive along it). */
function DepotLanes() {
  const { kit } = useCity();
  return (
    <>
      {DEPOT_ROADS.map((r, i) => {
        const z1 = r.z1 + Math.sign(r.z2 - r.z1) * HIGHWAY_HALF;  // from the highway's edge
        return (
          <mesh key={i} position={[r.x1, 0.03, (z1 + r.z2) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={kit.road} receiveShadow>
            <planeGeometry args={[r.w, Math.abs(r.z2 - z1)]} />
          </mesh>
        );
      })}
    </>
  );
}
