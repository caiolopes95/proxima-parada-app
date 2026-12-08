export function Brand({ footer = false }) {
  return <a className={`brand${footer ? ' footer-brand' : ''}`} href="#/" aria-label="Próxima Parada — início">
    <svg className="brand-compass" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="29" fill="none" stroke="#7bc6ff" strokeWidth="2.4" />
      <path d="M47 12 38 38 25 26Z" fill="currentColor" />
      <path d="M17 52 25 26 38 38Z" fill="#7bc6ff" />
      <circle cx="32" cy="32" r="3.3" fill="#0b2945" />
    </svg>
    {footer ? <span>Próxima Parada<span className="brand-dot">.</span></span> :
      <span>Próxima<strong>Parada<span className="brand-dot">.</span></strong></span>}
  </a>;
}
