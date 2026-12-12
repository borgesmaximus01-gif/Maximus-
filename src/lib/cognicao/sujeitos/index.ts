import type { Sujeito } from "../tipos";
import { baseline } from "./baseline";
import { camadas } from "./camadas";

/** Quem a bateria compara. A linha de base vem primeiro; as camadas novas entram à direita. */
export const SUJEITOS: Sujeito[] = [baseline, camadas];
