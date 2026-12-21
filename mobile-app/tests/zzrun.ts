import { PROFILES, simulate } from "./econ_sim";
import * as E from "../src/engine/economy";
const orig = E.tick; void orig;
const t = performance.now(); simulate(PROFILES[1], 30); console.log("PROF", Math.round(performance.now() - t));
