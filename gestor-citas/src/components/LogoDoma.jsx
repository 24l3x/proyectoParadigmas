const LogoDoma = ({ tamano = 'md', mostrarSubtitulo = true, centrado = false }) => {
  const escalas = {
    sm: { svg: 32, texto: 'text-lg', sub: 'text-[10px]' },
    md: { svg: 38, texto: 'text-xl', sub: 'text-[11px]' },
    lg: { svg: 52, texto: 'text-3xl', sub: 'text-xs' },
  };
  const cfg = escalas[tamano] || escalas.md;

  return (
    <div className={`inline-flex ${centrado ? 'flex-col items-center text-center' : 'items-center gap-2.5'}`}>
      <svg
        width={cfg.svg}
        height={cfg.svg}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Aro exterior (Cuidado & Confianza #064E46) */}
        <path
          d="M14 33C14 21.95 22.06 13 32 13C41.94 13 50 21.95 50 33"
          stroke="#064E46"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Cruz médica interior (Calma & Bienestar #8EB19D) */}
        <path
          d="M32 22.5V35.5M25.5 29H38.5"
          stroke="#8EB19D"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        {/* Hoja izquierda */}
        <path
          d="M12 31C12 41.5 18.5 48.5 28.5 50.5C27 41.5 21 34.5 12 31Z"
          fill="#8EB19D"
          stroke="#064E46"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M15.5 35.5C20 39 23.5 43.5 26 48"
          stroke="#064E46"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Hoja/trazo derecho que abraza la base */}
        <path
          d="M52 30.5C50.5 42.5 42.5 50.5 31 51.5C34 44.5 41.5 39 52 30.5Z"
          fill="#F8FAF9"
          stroke="#064E46"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M34.5 47.5C39.5 44.5 44.5 40.5 48.5 36"
          stroke="#8EB19D"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      <div className="leading-none">
        <span
          className={`font-display tracking-[0.14em] text-primary font-normal block ${cfg.texto}`}
        >
          DOMA
        </span>
        {mostrarSubtitulo && (
          <span
            className={`font-body tracking-[0.22em] text-secondary uppercase font-medium block mt-1 ${cfg.sub}`}
          >
            Clínica DOMA
          </span>
        )}
      </div>
    </div>
  );
};

export default LogoDoma;
