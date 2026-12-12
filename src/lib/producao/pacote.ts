import { escreverSrt } from "../legendas";
import { slug } from "../fabrica/texto";
import { criarZip, type ArquivoZip } from "../fabrica/zip";
import { INFO, detectarIdioma } from "./idiomas";
import type { Fonte } from "./pesquisa";
import { legendasDaVersao } from "./roteiro";
import { linhasDe, type Versao } from "./estado";
import { escreverVtt } from "./vtt";
import { revisar } from "./revisao";

/**
 * Pacote de publicação de UMA versão, em UM idioma. O pacote tem pasta, textos e avisos só nesse idioma.
 * O pacote não contém o áudio nem o vídeo (eles são feitos fora do navegador) e não publica nada: é o que você sobe à mão.
 */

const TXT = {
  pt: { leia: "Pacote de publicação (português)", passos: ["1. Grave ou gere a narração com narracao.txt (veja o script de voz do projeto).", "2. Monte o vídeo no editor do MAXIMUS ou no seu editor, e confira se a legenda acompanha a voz.", "3. Envie o vídeo e os arquivos de legenda (.srt ou .vtt) pela própria plataforma.", "4. Publique você mesmo(a), com a sua conta, e registre o endereço no MAXIMUS."], voz: "Aviso: se a voz for sintética e realista, marque a opção de conteúdo alterado ou sintético da plataforma, conforme a regra atual dela.", fontes: "Fontes", titulo: "Título", descricao: "Descrição", tags: "Etiquetas", estado: "Estado no registro", semFontes: "Sem fontes registradas." },
  en: { leia: "Publishing package (English)", passos: ["1. Record or generate the narration from narracao.txt (see the project's voice script).", "2. Build the video in the MAXIMUS editor or your own, and check that the captions follow the voice.", "3. Upload the video and the caption files (.srt or .vtt) on the platform itself.", "4. Publish it yourself, with your own account, and record the address in MAXIMUS."], voz: "Note: if the voice is synthetic and realistic, turn on the platform's altered or synthetic content disclosure, following its current rule.", fontes: "Sources", titulo: "Title", descricao: "Description", tags: "Tags", estado: "Status in the register", semFontes: "No sources recorded." },
  es: { leia: "Paquete de publicación (español)", passos: ["1. Graba o genera la narración con narracao.txt (mira el script de voz del proyecto).", "2. Monta el video en el editor de MAXIMUS o en el tuyo, y comprueba que los subtítulos sigan la voz.", "3. Sube el video y los archivos de subtítulos (.srt o .vtt) en la propia plataforma.", "4. Publícalo tú mismo, con tu cuenta, y registra la dirección en MAXIMUS."], voz: "Aviso: si la voz es sintética y realista, activa la opción de contenido alterado o sintético de la plataforma, según su regla actual.", fontes: "Fuentes", titulo: "Título", descricao: "Descripción", tags: "Etiquetas", estado: "Estado en el registro", semFontes: "Sin fuentes registradas." },
} as const;

export const LIMITES = { titulo: 100, descricao: 5000, tags: 500 } as const;

export type ResultadoPacote = { ok: true; pasta: string; arquivos: ArquivoZip[]; zip: Uint8Array; avisos: string[] } | { ok: false; erro: string };

const enc = (t: string) => new TextEncoder().encode(t);

export function montarPacote(v: Versao, fontes: readonly Fonte[], nomeConta?: string): ResultadoPacote {
  if (v.estado === "rascunho" || v.estado === "revisado") return { ok: false, erro: `A versão está em "${v.estado}". O pacote só sai depois que você aprova.` };
  const linhas = linhasDe(v.texto);
  const cues = legendasDaVersao(linhas, v.idioma, v.duracaoAudio || undefined);
  const rev = revisar({ idioma: v.idioma, linhas, plataforma: v.plataforma, duracaoAlvo: v.duracao, cues, fontes });
  const idiomaErro = rev.achados.find((a) => a.codigo === "idioma" || a.codigo === "idioma-linha");
  if (idiomaErro) return { ok: false, erro: idiomaErro.msg };
  if (!v.titulo.trim()) return { ok: false, erro: "Escreva o título da publicação, no idioma da versão." };
  const avisos: string[] = [];
  const meta = detectarIdioma(`${v.titulo}\n${v.descricao}`);
  if (meta.idioma && meta.idioma !== v.idioma) return { ok: false, erro: `O título ou a descrição parecem estar em outro idioma (${meta.idioma}). O pacote de ${INFO[v.idioma].nome} usa só ${INFO[v.idioma].nome}.` };
  if (v.titulo.length > LIMITES.titulo) return { ok: false, erro: `O título passa de ${LIMITES.titulo} caracteres.` };
  if (v.descricao.length > LIMITES.descricao) return { ok: false, erro: `A descrição passa de ${LIMITES.descricao} caracteres.` };
  if (v.tags.length > LIMITES.tags) return { ok: false, erro: `As etiquetas passam de ${LIMITES.tags} caracteres.` };
  if (!v.duracaoAudio) avisos.push("Os tempos das legendas são estimados pelo ritmo médio de fala. Meça a narração real e informe a duração para ajustá-los.");
  avisos.push(...rev.achados.filter((a) => a.gravidade === "aviso").map((a) => a.msg));

  const L = TXT[v.idioma];
  const pasta = `${INFO[v.idioma].locale}-${slug(v.titulo, 30)}-v${v.numero}`;
  const usadas = fontes.map((f) => `- ${f.titulo} (${f.data}) ${f.url}`);
  const arquivos: ArquivoZip[] = [
    { nome: `${pasta}/roteiro.txt`, dados: enc(linhas.join("\n") + "\n") },
    { nome: `${pasta}/narracao.txt`, dados: enc(linhas.map((l) => l.replace(/^\d+\.\s*/, "")).join("\n") + "\n") },
    { nome: `${pasta}/legendas.srt`, dados: enc(escreverSrt(cues)) },
    { nome: `${pasta}/legendas.vtt`, dados: enc(escreverVtt(cues, INFO[v.idioma].locale)) },
    { nome: `${pasta}/publicacao.md`, dados: enc([`# ${L.leia}`, "", `## ${L.titulo}`, v.titulo, "", `## ${L.descricao}`, v.descricao || "-", "", `## ${L.tags}`, v.tags || "-", "", `## ${L.fontes}`, ...(usadas.length ? usadas : [L.semFontes]), "", L.voz, ""].join("\n")) },
    { nome: `${pasta}/LEIA-ME.txt`, dados: enc([L.leia, "", ...L.passos, "", `${L.estado}: ${v.estado}`, nomeConta ? `Canal / channel / canal: ${nomeConta}` : "", ""].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n")) },
    {
      nome: `${pasta}/manifesto.json`,
      dados: enc(JSON.stringify({ app: "maximus-producao", versao: 1, idioma: v.idioma, locale: INFO[v.idioma].locale, versaoDoRoteiro: v.numero, sha256DoRoteiro: v.hash, estado: v.estado, plataforma: v.plataforma, duracaoAlvoS: v.duracao, duracaoDaNarracaoS: v.duracaoAudio || null, temposDasLegendas: v.duracaoAudio ? "ajustados à narração medida" : "estimados", fontes: fontes.map((f) => ({ titulo: f.titulo, url: f.url, data: f.data })), publicacao: v.publicacao }, null, 1)),
    },
  ];
  return { ok: true, pasta, arquivos, zip: criarZip(arquivos), avisos };
}
