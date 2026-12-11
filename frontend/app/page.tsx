"use client";
// The control panel: the MRPII City (FE-7..FE-53). It became the home page once the developer had tested it (FE-51);
// the classic panel moved to /classic (its old 3D scene was removed, FE-51).

import { Suspense } from "react";
import { CityView } from "@/components/city/CityView";
import "@/components/city/city.css";

export default function Page() {
  return <Suspense fallback={null}><CityView /></Suspense>;
}
