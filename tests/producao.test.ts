import { describe, expect, it } from "vitest";
import { detectarIdioma, linhasDeOutroIdioma, IDIOMAS } from "@/lib/producao/idiomas";
import { escreverVtt, lerVtt } from "@/lib/producao/vtt";
import { lerSrt } from "@/lib/legendas";
import { fontesDeEstudo, validarFonte, validarIdeia, type Fonte, type Ideia } from "@/lib/producao/pesquisa";
import { ajustarADuracao, legendasDaVersao, roteiroBaseIdioma } from "@/lib/producao/roteiro";
import { revisar, sobreposicao } from "@/lib/producao/revisao";
import { avancar, criarVersao, hashTexto, linhasDe, producaoVazia, ProducaoSchema, urlDaRedeValida, type Versao } from "@/lib/producao/estado";
import { montarPacote } from "@/lib/producao/pacote";
import { lerZip } from "@/lib/fabrica/zip";
import { lerProjeto, projetoVazio } from "@/lib/fabrica/projeto";
import { mensagensDaFabrica } from "@/lib/fabrica/ia";

const HOJE = "2026-12-12";
const ENTRADA = { tema: "juntar a primeira reserva", publico: "quem começa a trabalhar", duracao: 60, pontos: [] as string[], cta: "", tom: "direto" as const };
/** Quem escreve cada versão informa tema e público no idioma dela. */
const ENT = {
  pt: ENTRADA,
  en: { ...ENTRADA, tema: "saving a first emergency fund", publico: "people who just started working" },
  es: { ...ENTRADA, tema: "ahorrar el primer fondo de emergencia", publico: "quien empieza a trabajar" },
} as const;

const fonte = (o: Partial<Fonte> = {}): Fonte => ({ id: "f1", titulo: "Relatório oficial sobre poupança", url: "https://banco.example.gov/relatorio", data: "2026-06-01", consultadaEm: "2026-12-10", tipo: "primaria", idioma: "pt", resumo: "O relatório mostra como a poupança das famílias mudou no último ano.", ...o });

describe("idiomas", () => {
  it("reconhece os três idiomas nos roteiros-modelo, sem confundir", () => {
    for (const i of IDIOMAS) {
      const r = roteiroBaseIdioma(ENT[i], i).join("\n");
      expect(detectarIdioma(r).idioma, i).toBe(i);
    }
  });
  it("não chuta quando o texto é curto ou ambíguo", () => {
    expect(detectarIdioma("Olá mundo").idioma).toBeNull();
    expect(detectarIdioma("").idioma).toBeNull();
  });
  it("acha uma linha em outro idioma dentro de um roteiro", () => {
    const linhas = roteiroBaseIdioma(ENT.pt, "pt");
    linhas[2] = "If this helped, save this video and send it to someone who needs it.";
    const x = linhasDeOutroIdioma(linhas, "pt");
    expect(x.map((y) => y.n)).toEqual([3]);
    expect(x[0].idioma).toBe("en");
  });
});

describe("legendas", () => {
  it("VTT escreve e lê de volta, e o SRT do mesmo conjunto bate", () => {
    const cues = legendasDaVersao(roteiroBaseIdioma(ENT.es, "es"), "es");
    const vtt = escreverVtt(cues, "es-ES");
    expect(vtt.startsWith("WEBVTT\nLanguage: es-ES\n\n")).toBe(true);
    expect(vtt).toMatch(/\d\d:\d\d:\d\d\.\d{3} --> /);
    const volta = lerVtt(vtt);
    expect(volta.length).toBe(cues.length);
    expect(volta[0].texto).toBe(cues[0].texto);
    expect(Math.abs(volta[3].ini - cues[3].ini)).toBeLessThan(0.002);
  });
  it("escapa marcação e a seta dentro do texto", () => {
    const vtt = escreverVtt([{ ini: 0, fim: 2, texto: "a --> b & c" }]);
    expect(vtt).not.toContain("a --> b");
    expect(lerVtt(vtt)[0].texto).toBe("a –> b & c");
  });
  it("ajusta os tempos à duração medida do áudio", () => {
    const cues = legendasDaVersao(roteiroBaseIdioma(ENT.en, "en"), "en");
    const aj = ajustarADuracao(cues, 41.3);
    expect(Math.max(...aj.map((c) => c.fim))).toBeCloseTo(41.3, 1);
    expect(aj.length).toBe(cues.length);
    expect(lerSrt("1\n00:00:00,000 --> 00:00:02,000\nOi, tudo bem?\n")).toHaveLength(1);
  });
  it("o ritmo do idioma muda a duração estimada", () => {
    const l = roteiroBaseIdioma(ENTRADA, "pt");
    const pt = Math.max(...legendasDaVersao(l, "pt").map((c) => c.fim));
    const es = Math.max(...legendasDaVersao(l, "es").map((c) => c.fim));
    expect(es).toBeLessThan(pt);
  });
});

describe("pesquisa e validação de ideias", () => {
  it("recusa fonte sem https, sem data ou com data futura", () => {
    expect(validarFonte(fonte(), HOJE)).toEqual([]);
    expect(validarFonte(fonte({ url: "http://x.com/a" }), HOJE).map((e) => e.campo)).toContain("url");
    expect(validarFonte(fonte({ data: "" }), HOJE).map((e) => e.campo)).toContain("data");
    expect(validarFonte(fonte({ data: "2027-01-01" }), HOJE).map((e) => e.campo)).toContain("data");
    expect(validarFonte(fonte({ data: "2026-02-30" }), HOJE).map((e) => e.campo)).toContain("data");
    expect(validarFonte(fonte({ resumo: "curto" }), HOJE).map((e) => e.campo)).toContain("resumo");
  });
  const ideia: Ideia = { id: "i1", titulo: "Reserva de emergência", angulo: "Mostrar como montar a reserva com três contas simples feitas à mão em dez minutos", fontes: ["f1", "f2", "f3"] };
  const todas = [fonte(), fonte({ id: "f2", url: "https://jornal.example.com/materia", tipo: "reportagem", titulo: "Matéria sobre reservas" }), fonte({ id: "f3", url: "https://www.youtube.com/results?search_query=reserva", tipo: "demanda", titulo: "Estudo de conteúdo: reserva" })];
  it("valida quando todos os critérios batem", () => {
    const v = validarIdeia(ideia, todas, HOJE);
    expect(v.veredito).toBe("validada");
    expect(v.criterios.every((c) => c.ok)).toBe(true);
  });
  it("não valida com uma fonte só, ou com fontes velhas", () => {
    expect(validarIdeia({ ...ideia, fontes: ["f1"] }, todas, HOJE).veredito).not.toBe("validada");
    const velhas = todas.map((f) => ({ ...f, data: "2020-01-01" }));
    const v = validarIdeia(ideia, velhas, HOJE);
    expect(v.criterios.find((c) => c.chave === "recente")?.ok).toBe(false);
    expect(v.veredito).not.toBe("validada");
  });
  it("ângulo copiado do título da fonte não conta como próprio", () => {
    const v = validarIdeia({ ...ideia, angulo: "Relatório oficial sobre poupança das famílias brasileiras neste ano" }, todas, HOJE);
    expect(v.criterios.find((c) => c.chave === "angulo")?.ok).toBe(false);
  });
  it("só estudo do YouTube vira fonte, com a data do estudo", () => {
    let k = 0;
    const e = { nome: "reserva", criadoEm: "2026-12-01", origem: "youtube" as const, titulosTop: [{ titulo: "Como juntar", views: 12000 }] };
    const fs = fontesDeEstudo(e, () => `x${k++}`);
    expect(fs).toHaveLength(1);
    expect(fs[0].data).toBe("2026-12-01");
    expect(validarFonte(fs[0], HOJE)).toEqual([]);
    expect(fontesDeEstudo({ ...e, origem: "importado" }, () => "y")).toEqual([]);
  });
});

describe("revisão", () => {
  const rev = (linhas: string[], idioma: "pt" | "en" | "es" = "pt", extra = {}) => revisar({ idioma, linhas, plataforma: "reels", duracaoAlvo: 60, cues: legendasDaVersao(linhas, idioma), ...extra });
  const codigos = (r: ReturnType<typeof rev>) => r.achados.map((a) => a.codigo);
  it("aprova um roteiro-modelo preenchido, em cada idioma", () => {
    for (const i of IDIOMAS) {
      const r = rev(roteiroBaseIdioma({ ...ENT[i], cta: i === "pt" ? "Siga o canal para a parte dois" : i === "en" ? "Follow the channel for part two" : "Sigue el canal para la parte dos" }, i), i);
      expect(r.bloqueios, `${i}: ${JSON.stringify(r.achados)}`).toBe(0);
      expect(r.aprovavel).toBe(true);
    }
  });
  it("bloqueia idioma trocado, lacuna e promessa de ganho", () => {
    expect(codigos(rev(roteiroBaseIdioma(ENT.en, "en"), "pt"))).toContain("idioma");
    expect(codigos(rev(["Hoje eu vou mostrar [seu exemplo aqui] para você."]))).toContain("lacuna");
    expect(codigos(rev(["Com este método você vai ganhar R$ 5 mil por mês sem esforço, é só seguir os passos que eu mostro."]))).toContain("promessa");
    expect(codigos(rev(["With this method you can earn $5,000 per month without any effort, just follow the steps I show you."], "en"))).toContain("promessa");
    expect(codigos(rev(["Con este método puedes ganar mil euros por semana sin esfuerzo, solo sigue los pasos que te muestro."], "es"))).toContain("promessa");
  });
  it("pegar tema em português num roteiro em espanhol é barrado como mistura de idiomas", () => {
    expect(codigos(rev(roteiroBaseIdioma(ENTRADA, "es"), "es"))).toContain("idioma-linha");
  });
  it("sempre avisa que a originalidade não foi verificada sem texto de terceiros", () => {
    expect(codigos(rev(roteiroBaseIdioma(ENTRADA, "pt")))).toContain("originalidade-nao-verificada");
  });
  it("detecta cópia de texto de terceiros", () => {
    const terceiro = "a constância vence a intensidade quando você quer mudar um hábito financeiro no dia a dia sem sofrer demais com isso";
    const copia = ["Abertura curta sobre dinheiro e hábitos.", "A constância vence a intensidade quando você quer mudar um hábito financeiro no dia a dia sem sofrer demais com isso.", "Salve este vídeo."];
    expect(sobreposicao(copia.join("\n"), terceiro)).toBeGreaterThan(0.15);
    expect(codigos(rev(copia, "pt", { textosDeTerceiros: [terceiro] }))).toContain("copia");
    expect(sobreposicao("texto totalmente diferente sobre outro assunto qualquer aqui", terceiro)).toBe(0);
  });
  it("avisa (sem bloquear) quando a ideia não está validada", () => {
    const r = rev(roteiroBaseIdioma(ENT.pt, "pt"), "pt", { veredito: "fraca" });
    expect(codigos(r)).toContain("ideia-nao-validada");
    expect(r.achados.find((a) => a.codigo === "ideia-nao-validada")?.gravidade).toBe("aviso");
  });
  it("bloqueia roteiro maior que o limite da plataforma", () => {
    const longo = Array.from({ length: 60 }, () => "Esta é uma frase de exemplo que ocupa bastante tempo de fala no vídeo.");
    expect(codigos(rev(longo))).toContain("limite");
  });
});

describe("registro de versões", () => {
  const novo = async (texto = roteiroBaseIdioma({ ...ENTRADA, cta: "Siga o canal" }, "pt").join("\n")): Promise<Versao> => criarVersao({ id: "v1", ideiaId: "i1", idioma: "pt", texto, plataforma: "reels", duracao: 60, existentes: [], agora: "2026-12-12T10:00:00Z", titulo: "Como juntar sua primeira reserva" });
  it("o hash ignora espaços e quebras de linha, mas muda com o conteúdo", async () => {
    expect(await hashTexto("a\nb")).toBe(await hashTexto(" a \r\n\r\n b "));
    expect(await hashTexto("a\nb")).not.toBe(await hashTexto("a\nc"));
  });
  it("numera as versões por idioma", async () => {
    const a = await novo();
    const b = await criarVersao({ id: "v2", ideiaId: "i1", idioma: "pt", texto: "x", plataforma: "reels", duracao: 60, existentes: [a], agora: "t" });
    const c = await criarVersao({ id: "v3", ideiaId: "i1", idioma: "en", texto: "x", plataforma: "reels", duracao: 60, existentes: [a, b], agora: "t" });
    expect([a.numero, b.numero, c.numero]).toEqual([1, 2, 1]);
  });
  it("só avança um passo por vez e nunca pula etapas", async () => {
    const v = await novo();
    const r = avancar(v, { para: "publicado", rede: "youtube", url: "https://youtu.be/abc", data: "2026-12-12", confirmadoPeloDono: true }, "t", HOJE);
    expect(r.ok).toBe(false);
  });
  it("exige revisão sem bloqueios e hash igual", async () => {
    const v = await novo();
    expect(avancar(v, { para: "revisado", revisaoAprovavel: false, hashAtual: v.hash }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { para: "revisado", revisaoAprovavel: true, hashAtual: "outro" }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { para: "revisado", revisaoAprovavel: true, hashAtual: v.hash }, "t", HOJE).ok).toBe(true);
  });
  it("produzido não é publicado: publicar exige endereço da rede certa, data e a sua confirmação", async () => {
    let v = await novo();
    const passo = (r: ReturnType<typeof avancar>) => {
      if (!r.ok) throw new Error(r.erro);
      v = r.versao;
    };
    passo(avancar(v, { para: "revisado", revisaoAprovavel: true, hashAtual: v.hash }, "t", HOJE));
    expect(avancar(v, { para: "aprovado", confirmadoPeloDono: false }, "t", HOJE).ok).toBe(false);
    passo(avancar(v, { para: "aprovado", confirmadoPeloDono: true }, "t", HOJE));
    expect(avancar(v, { para: "produzido", arquivo: "  ", motor: "espeak-ng" }, "t", HOJE).ok).toBe(false);
    passo(avancar(v, { para: "produzido", arquivo: "narracao.wav", motor: "espeak-ng", duracaoAudio: 41.3 }, "t", HOJE));
    expect(v.estado).toBe("produzido");
    expect(v.publicacao).toBeNull();
    expect(v.duracaoAudio).toBe(41.3);
    const base = { para: "publicado" as const, rede: "youtube" as const, url: "https://youtu.be/abc123", data: "2026-12-12", confirmadoPeloDono: true };
    expect(avancar(v, { ...base, confirmadoPeloDono: false }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { ...base, url: "https://tiktok.com/@x/video/1" }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { ...base, url: "http://youtu.be/abc" }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { ...base, url: "https://evilyoutube.com/x" }, "t", HOJE).ok).toBe(false);
    expect(avancar(v, { ...base, data: "2027-01-01" }, "t", HOJE).ok).toBe(false);
    passo(avancar(v, base, "t", HOJE));
    expect(v.estado).toBe("publicado");
    expect(v.publicacao?.informadoPeloDono).toBe(true);
    expect(v.historico.map((h) => h.estado)).toEqual(["rascunho", "revisado", "aprovado", "produzido", "publicado"]);
  });
  it("valida o endereço por rede", () => {
    expect(urlDaRedeValida("youtube", "https://www.youtube.com/watch?v=abc")).toBe(true);
    expect(urlDaRedeValida("tiktok", "https://www.tiktok.com/@a/video/1")).toBe(true);
    expect(urlDaRedeValida("tiktok", "https://www.youtube.com/watch?v=abc")).toBe(false);
  });
});

describe("pacote de publicação", () => {
  const aprovada = async (idioma: "pt" | "en" | "es", titulo: string, descricao = ""): Promise<Versao> => {
    const texto = roteiroBaseIdioma({ ...ENT[idioma], cta: idioma === "pt" ? "Siga o canal" : idioma === "en" ? "Follow the channel" : "Sigue el canal" }, idioma).join("\n");
    const v = await criarVersao({ id: "v" + idioma, ideiaId: "i", idioma, texto, plataforma: "reels", duracao: 60, existentes: [], agora: "t", titulo });
    return { ...v, estado: "aprovado", descricao };
  };
  it("não monta pacote de rascunho", async () => {
    const v = await aprovada("pt", "Titulo em português para o vídeo");
    expect(montarPacote({ ...v, estado: "rascunho" }, []).ok).toBe(false);
  });
  it("monta um pacote por idioma, só com arquivos desse idioma", async () => {
    const titulos = { pt: "Como juntar a sua primeira reserva", en: "How to save your first emergency fund", es: "Cómo ahorrar tu primer fondo de emergencia" } as const;
    for (const i of IDIOMAS) {
      const v = await aprovada(i, titulos[i]);
      const r = montarPacote(v, [fonte()]);
      if (!r.ok) throw new Error(r.erro);
      const z = lerZip(r.zip);
      expect(z.every((f) => f.crcOk)).toBe(true);
      const nomes = z.map((f) => f.nome.split("/")[1]).sort();
      expect(nomes).toEqual(["LEIA-ME.txt", "legendas.srt", "legendas.vtt", "manifesto.json", "narracao.txt", "publicacao.md", "roteiro.txt"]);
      const txt = (n: string) => new TextDecoder().decode(z.find((f) => f.nome.endsWith(n))!.dados);
      expect(detectarIdioma(txt("narracao.txt")).idioma).toBe(i);
      expect(JSON.parse(txt("manifesto.json")).idioma).toBe(i);
      expect(txt("legendas.vtt")).toContain(`Language: ${i === "pt" ? "pt-BR" : i === "en" ? "en-US" : "es-ES"}`);
      expect(lerSrt(txt("legendas.srt")).length).toBe(lerVtt(txt("legendas.vtt")).length);
      expect(r.avisos.join(" ")).toMatch(/estimados/);
    }
  });
  it("recusa pacote com título em outro idioma ou texto trocado", async () => {
    const v = await aprovada("en", "Como juntar a sua primeira reserva de emergência com calma e sem pressa nenhuma");
    expect(montarPacote(v, []).ok).toBe(false);
    const pt = await aprovada("pt", "Como juntar a sua primeira reserva");
    const trocado = { ...pt, texto: roteiroBaseIdioma(ENT.es, "es").join("\n") };
    expect(montarPacote(trocado, []).ok).toBe(false);
  });
  it("com duração medida, o manifesto diz que os tempos foram ajustados", async () => {
    const v = { ...(await aprovada("pt", "Como juntar a sua primeira reserva")), duracaoAudio: 40 };
    const r = montarPacote(v, []);
    if (!r.ok) throw new Error(r.erro);
    const m = JSON.parse(new TextDecoder().decode(lerZip(r.zip).find((f) => f.nome.endsWith("manifesto.json"))!.dados));
    expect(m.temposDasLegendas).toBe("ajustados à narração medida");
    const srt = lerSrt(new TextDecoder().decode(lerZip(r.zip).find((f) => f.nome.endsWith("legendas.srt"))!.dados));
    expect(srt[srt.length - 1].fim).toBeCloseTo(40, 1);
  });
});

describe("projeto e IA", () => {
  it("o projeto novo e o lido de lixo têm produção vazia e válida", () => {
    expect(projetoVazio().producao).toEqual(producaoVazia());
    expect(lerProjeto({ producao: "lixo" }).producao).toEqual(producaoVazia());
    expect(ProducaoSchema.parse({ versoes: [{ idioma: "xx", numero: -5 }] }).versoes.length).toBeLessThanOrEqual(1);
  });
  it("o pedido de adaptação à IA exige o idioma de saída e não promete tradução literal", () => {
    const m = mensagensDaFabrica("adaptar", { texto: "Olá. Este é o roteiro.", idioma: "en", duracao: "60" });
    expect(m[0].content).toMatch(/inglês/);
    expect(m[0].content).not.toMatch(/Escreva em português do Brasil/);
    expect(m[1].content).toMatch(/Não traduza palavra por palavra/);
    expect(linhasDe("a\n\n b ")).toEqual(["a", "b"]);
  });
});
