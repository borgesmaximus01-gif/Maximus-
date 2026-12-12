import { z } from "zod";

// O Zod tenta compilar validadores com `new Function`, o que a CSP (sem 'unsafe-eval') bloqueia e registra como violação.
// Sem o JIT ele usa o caminho comum, um pouco mais lento e igual no resultado.
z.config({ jitless: true });

export { z };
