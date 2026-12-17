// Copia a ponte local (ponte/maximus_ponte.py) para public/, para o usuário baixar pelo próprio site.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(raiz, "public", "ponte"), { recursive: true });
copyFileSync(join(raiz, "ponte", "maximus_ponte.py"), join(raiz, "public", "ponte", "maximus_ponte.py"));
console.log("ponte copiada para public/ponte/");

// O motor local (OpenJarvis e DSPy) é baixado do mesmo jeito.
mkdirSync(join(raiz, "public", "motor"), { recursive: true });
copyFileSync(join(raiz, "motor", "maximus_motor.py"), join(raiz, "public", "motor", "maximus_motor.py"));
console.log("motor copiado para public/motor/");
