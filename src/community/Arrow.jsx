const paths = {
  upRight: 'M3 13 13 3M5 3h8v8',
  right: 'M3 8h10M9 4l4 4-4 4',
  left: 'M13 8H3m4-4L3 8l4 4',
};

export default function Arrow({ direction = 'upRight' }) {
  return <svg className="inline-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" focusable="false"><path d={paths[direction]} /></svg>;
}
