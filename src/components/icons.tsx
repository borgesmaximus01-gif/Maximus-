import type { ModeId } from "@/lib/security";

/** Ícones de traço fino, desenhados à mão na grade de 24 px. */
const P: Record<ModeId, React.ReactNode> = {
  jarvis: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 3.4v2.2M12 18.4v2.2M3.4 12h2.2M18.4 12h2.2M6 6l1.5 1.5M16.5 16.5 18 18M18 6l-1.5 1.5M7.5 16.5 6 18" />
    </>
  ),
  treino: <path d="M2.8 10v4M5.6 7.4v9.2M18.4 7.4v9.2M21.2 10v4M5.6 12h12.8" />,
  nutricao: (
    <>
      <path d="M12 21c-4.4 0-7-3.4-7-7.6C5 9.6 7.6 7.5 10 8c1 .2 1.4.6 2 .6s1-.4 2-.6c2.4-.5 5 1.6 5 5.4 0 4.2-2.6 7.6-7 7.6z" />
      <path d="M12 8.6c0-2.4.9-4 3.2-5" />
    </>
  ),
  sono: (
    <>
      <path d="M19.5 14.6A7.6 7.6 0 1 1 9.4 4.5a6 6 0 0 0 10.1 10.1z" />
      <path d="M17 3.6v2.8M15.6 5h2.8" />
    </>
  ),
  mente: (
    <>
      <path d="M9.5 20v-2.6c-2.6-.6-4.5-2.9-4.5-5.8a6.4 6.4 0 0 1 12.6-1.6l1.6 2.8h-1.8v2.6c0 1-.8 1.8-1.8 1.8h-1.4V20" />
      <circle cx="12" cy="10.6" r="1.6" />
    </>
  ),
  espiritualidade: (
    <>
      <path d="M12 4v16M8 8.6h8" />
      <path d="M6.2 5.4a8 8 0 0 1 11.6 0" />
    </>
  ),
  financas: (
    <>
      <path d="M4 20h16M6.5 20v-6M11 20V9.5M15.5 20v-8M20 4l-5 4.5-4-2.5-6.5 5" />
    </>
  ),
  carreira: (
    <>
      <rect x="3.6" y="7.4" width="16.8" height="11.8" rx="1.4" />
      <path d="M9 7.4V5.6c0-.7.5-1.2 1.2-1.2h3.6c.7 0 1.2.5 1.2 1.2v1.8M3.6 12.4h16.8" />
    </>
  ),
  estudos: <path d="M12 6.6C10 5.2 7 4.8 3.6 5.4v13c3.4-.6 6.4-.2 8.4 1.2 2-1.4 5-1.8 8.4-1.2v-13C17 4.8 14 5.2 12 6.6zM12 6.6v13" />,
  planejador: (
    <>
      <rect x="3.6" y="5" width="16.8" height="15" rx="1.4" />
      <path d="M3.6 9.6h16.8M8 3.4v3.2M16 3.4v3.2M7.4 13.4h3M7.4 16.4h6.2" />
    </>
  ),
  habitos: (
    <>
      <circle cx="12" cy="12.6" r="8" />
      <path d="M12 8v4.6l3 1.8M9.6 2.8h4.8" />
    </>
  ),
};

export default function Icon({ id, size = 20 }: { id: ModeId; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[id]}
    </svg>
  );
}

export type TabIconId = "chat" | "hoje" | "imperio" | "conexoes" | "camera" | "aula" | "estudio" | "midia" | "cerebro" | "lab" | "pesquisa" | "biblioteca" | "cripto" | "nucleo" | "fabrica" | "agente" | "perfil";

const T: Record<TabIconId, React.ReactNode> = {
  chat: <path d="M4.4 17.6V6.4c0-1 .8-1.8 1.8-1.8h11.6c1 0 1.8.8 1.8 1.8v8c0 1-.8 1.8-1.8 1.8H9l-4.6 3.4zM8.4 9.4h7.2M8.4 12.4h4.6" />,
  hoje: (
    <>
      <rect x="3.6" y="5" width="16.8" height="15" rx="1.4" />
      <path d="M3.6 9.6h16.8M8 3.4v3.2M16 3.4v3.2" />
      <circle cx="12" cy="14.6" r="2.2" />
    </>
  ),
  imperio: <path d="M9 21V7.6L12 3l3 4.6V21M5 21v-8.4l4-2M19 21v-8.4l-4-2M3 21h18M12 9.6v1.4M12 13.4v1.4M12 17.2v1.4" />,
  conexoes: (
    <>
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="5" cy="6" r="1.6" />
      <circle cx="19" cy="6" r="1.6" />
      <circle cx="5" cy="18" r="1.6" />
      <circle cx="19" cy="18" r="1.6" />
      <path d="M6.3 7.1l3.8 3.3M17.7 7.1l-3.8 3.3M6.3 16.9l3.8-3.3M17.7 16.9l-3.8-3.3" />
    </>
  ),
  camera: (
    <>
      <path d="M3.6 8.2c0-.9.7-1.6 1.6-1.6h2.4l1.6-2.2h5.6l1.6 2.2h2.4c.9 0 1.6.7 1.6 1.6v9.4c0 .9-.7 1.6-1.6 1.6H5.2c-.9 0-1.6-.7-1.6-1.6z" />
      <circle cx="12" cy="12.6" r="3.6" />
    </>
  ),
  aula: <path d="M3.6 4.6h16.8v10.6H3.6zM8 20l4-4.8 4 4.8M7.4 8.4h5.4M7.4 11.4h8.6" />,
  estudio: <path d="M12 3.4 20 8v8l-8 4.6L4 16V8zM4 8l8 4.6L20 8M12 12.6v8" />,
  midia: (
    <>
      <rect x="3.6" y="5.4" width="16.8" height="13.2" rx="1.4" />
      <path d="M3.6 9h3M3.6 15h3M17.4 9h3M17.4 15h3M10.4 9.6v4.8l4-2.4z" />
    </>
  ),
  cerebro: (
    <>
      <circle cx="6" cy="7" r="1.8" />
      <circle cx="18" cy="6.4" r="1.8" />
      <circle cx="12" cy="12.4" r="2" />
      <circle cx="6.4" cy="18" r="1.8" />
      <circle cx="17.6" cy="17.6" r="1.8" />
      <path d="M7.4 8.2l3 2.6M16.6 7.6l-3.2 3.2M7.8 16.8l2.6-2.8M16.2 16.4l-2.6-2.4" />
    </>
  ),
  lab: <path d="M9.4 3.6h5.2M10.4 3.6v5.6L4.8 18.4c-.6 1 .1 2.2 1.3 2.2h11.8c1.2 0 1.9-1.2 1.3-2.2L13.6 9.2V3.6M7.4 14.4h9.2" />,
  pesquisa: (
    <>
      <circle cx="10.6" cy="10.6" r="6.2" />
      <path d="m15.2 15.2 5 5M8 10.6h5.2" />
    </>
  ),
  biblioteca: <path d="M4 20.4V4.6h3.2v15.8M7.2 20.4V6.6h3.2v13.8M12.2 20.6 10.6 6.4l3.2-.4 1.6 14.2M16.6 20.4V4.6h3.2v15.8M3 20.4h18" />,
  cripto: (
    <>
      <rect x="5" y="10.4" width="14" height="9.2" rx="1.4" />
      <path d="M8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6" />
      <circle cx="12" cy="14.4" r="1.5" />
      <path d="M12 15.9v2" />
    </>
  ),
  nucleo: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.4v3.2M12 17.4v3.2M3.4 12h3.2M17.4 12h3.2M6 6l2.2 2.2M15.8 15.8 18 18M18 6l-2.2 2.2M8.2 15.8 6 18" />
    </>
  ),
  fabrica: (
    <>
      <path d="M3.5 4.4h17l-6.6 7.6v5.6l-3.8 2v-7.6Z" />
      <path d="M8 2.2v.01M12 1.6v.01M16 2.2v.01" />
    </>
  ),
  agente: (
    <>
      <rect x="4.2" y="7.4" width="15.6" height="11.2" rx="2.2" />
      <path d="M12 7.4V4.2M9 12.4h.01M15 12.4h.01M9.4 15.6h5.2" />
      <circle cx="12" cy="3.4" r="0.9" />
    </>
  ),
  perfil: (
    <>
      <circle cx="12" cy="8.4" r="3.8" />
      <path d="M4.6 20.4c.8-3.6 3.8-5.8 7.4-5.8s6.6 2.2 7.4 5.8" />
    </>
  ),
};

export function TabIcon({ id, size = 20 }: { id: TabIconId; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {T[id]}
    </svg>
  );
}
