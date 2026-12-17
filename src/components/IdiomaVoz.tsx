"use client";

import { useEffect, useState } from "react";
import { lerIdiomaVoz, salvarIdiomaVoz, type Idioma } from "@/lib/idiomaVoz";

/** Idioma do microfone (reconhecimento). A resposta falada usa o idioma do próprio texto. */
export default function IdiomaVoz() {
  const [i, setI] = useState<Idioma>("pt");
  useEffect(() => setI(lerIdiomaVoz()), []);
  return (
    <article className="cartao-conexao">
      <header><h3>Voz: idioma do microfone</h3></header>
      <p>O navegador faz o reconhecimento (em alguns navegadores o áudio vai ao serviço de voz dele). A resposta falada escolhe sozinha português, inglês ou espanhol pelo texto. A voz é a do seu sistema; não dá para escolher masculina ou feminina de forma confiável pelo navegador. A voz de duas vias com baixa latência e interrupção ainda não existe.</p>
      <div className="linha-form">
        <label htmlFor="idioma-voz">Falo em</label>
        <select id="idioma-voz" value={i} onChange={(e) => { const v = (["pt", "en", "es"].includes(e.target.value) ? e.target.value : "pt") as Idioma; setI(v); salvarIdiomaVoz(v); }}>
          <option value="pt">Português</option>
          <option value="en">English</option>
          <option value="es">Español</option>
        </select>
      </div>
    </article>
  );
}
