import type { ModeId } from "@/lib/security";

const P: Record<ModeId, React.ReactNode> = {
  jarvis: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </>
  ),
  treino: <path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" />,
  nutricao: <path d="M12 7c-3-3-8-1-8 4 0 5 3 9 5.5 9 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c2.500 0 5.500-4 5.500-9 0-5-5-7-8-4zM12 7c0-2 1-3.500 3-4" />,
  sono: <path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z" />,
  mente: (
    <>
      <circle cx="6" cy="7" r="2" />
      <circle cx="18" cy="6" r="2" />
      <circle cx="12" cy="13" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="18" r="2" />
      <path d="M7.700 8.200l3 3.600M16.400 7.500l-3.400 4.300M7.700 17.800l3-3.600M16.400 16.600l-3.400-2.600" />
    </>
  ),
  financas: <path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-7M15 6h4v4" />,
  carreira: <path d="M3 20h5v-4h5v-4h5V8h3M18 8V3l3 1.500L18 6" />,
  estudos: <path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2V5zM4 20a2 2 0 0 0 2 2h13v-4M9 7h6M9 11h4" />,
  planejador: <path d="M3 5h18v15H3zM3 10h18M8 3v4M16 3v4M7 14h5M10 17h7" />,
  habitos: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.500l3 3 5-6" />
    </>
  ),
};

export default function Icon({ id }: { id: ModeId }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[id]}
    </svg>
  );
}
