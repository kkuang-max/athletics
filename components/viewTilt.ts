"use client";

import { createContext, useContext } from "react";
import { NO_TILT, type Tilt } from "@/lib/skeleton";

/** The viewpoint tilt of the enclosing 3D Stage; figures project with it. */
export const TiltContext = createContext<Tilt>(NO_TILT);
export const useTilt = () => useContext(TiltContext);
