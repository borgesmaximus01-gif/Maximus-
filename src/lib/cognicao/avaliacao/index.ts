import type { Cenario } from "../tipos";
import { cenariosCodigo } from "./codigo";
import { cenariosComputerUse } from "./computerUse";
import { cenariosFerramentas } from "./ferramentas";
import { cenariosMemoria } from "./memoria";
import { cenariosPlanejamento } from "./planejamento";
import { cenariosRecuperacao } from "./recuperacao";

/** A bateria inicial: 120 cenários, 20 por categoria. Cada um tem gabarito objetivo; nenhum depende de um modelo "opinar". */
export const BATERIA_COGNITIVA: Cenario[] = [...cenariosPlanejamento(), ...cenariosFerramentas(), ...cenariosCodigo(), ...cenariosComputerUse(), ...cenariosMemoria(), ...cenariosRecuperacao()];
