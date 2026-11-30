const symbols = {
  walking: <circle cx="14" cy="14" r="10" fill="#4E5894" />,
  running: <rect x="5" y="5" width="18" height="18" fill="#E76D6F" />,
  cycling: <polygon points="14,1 27.5,24.4 0.5,24.4" fill="#E2D489" />,
};

export default function ActivitySymbol({ activity, className }) {
  return <svg className={`${className} ${className}--${activity}`} viewBox="0 0 28 28" aria-hidden="true" focusable="false">{symbols[activity]}</svg>;
}
