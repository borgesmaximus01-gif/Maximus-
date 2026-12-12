import { classificarFalha, criarExecutor, proximaEstrategia } from "../falhas";
import { localizarElemento, recuperarInterface, verificarEfeito } from "../ambiente";
import { analisarImpacto, eliminarHipoteses } from "../codigo";
import { retomar } from "../checkpoint";
import { montarContexto } from "../contexto";
import { tratarResultado, validarChamada } from "../ferramentas";
import { planejar } from "../plano";
import { profundidade } from "../profundidade";
import type { Sujeito } from "../tipos";

/** As camadas cognitivas novas, juntas: é o que a bateria compara com a linha de base. */
export const camadas: Sujeito = {
  nome: "camadas cognitivas",
  planejar,
  profundidade,
  validarChamada,
  tratarResultado: (t) => tratarResultado(t),
  analisarImpacto,
  eliminarHipoteses,
  localizarElemento,
  verificarEfeito,
  recuperarInterface,
  montarContexto,
  retomar,
  classificarFalha,
  proximaEstrategia,
  criarExecutor,
};
