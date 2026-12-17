const bosque = Array.from({ length: 90 }, (_, i) => ({
  x: i * 9,
  alto: 9 + ((i * 47) % 27),
}));

export function Paisaje() {
  return (
    <svg className="paisaje" aria-hidden>
      <svg viewBox="0 0 800 200" preserveAspectRatio="none">
        <rect width="800" height="200" fill="#8cc6b8" />
        <path fill="#c8dfbc" d="M0 44 Q140 8 360 40 T800 27 V200 H0Z" />
        <path fill="#f1d696" d="M0 68 Q260 25 500 65 T800 53 V160 H0Z" />
      </svg>
      <circle cx="71%" cy="30%" r="22" fill="#fff1ba" />
      <svg viewBox="0 0 800 200" preserveAspectRatio="none">
        <g fill="none" stroke="#1f5959" strokeWidth="1.6" strokeLinecap="round">
          <path d="M455 28q6 -2 10 3q3 -7 10 -7m-41 18q5 -2 8 2q3 -5 8 -5m44 -23q5 -2 8 2q4 -5 8 -4" />
        </g>
        <path
          fill="#79ada2"
          d="M0 85L290 37 330 55 370 49 442 77 493 59 535 83 604 61 655 72 721 36 800 65V200H0Z"
        />
        <path
          fill="#438980"
          d="M0 31L270 74 373 63 449 93 510 86 550 105 616 87 674 52 710 56 800 16V200H0Z"
        />
        <path fill="#226967" d="M0 60Q215 8 401 93T655 94L800 52V200H0Z" />
        <path fill="#a6ceb6" d="M0 123Q360 139 474 112T800 132V200H0Z" />
        <path fill="#699f80" d="M0 147Q316 94 474 127T800 98V200H0Z" />
        <path fill="#267669" d="M0 125Q256 98 449 148T800 103V200H0Z" />
        <path
          fill="#b6e3cb"
          d="M558 107C440 120 664 124 535 136S428 163 524 174Q588 183 472 200H665C706 166 475 168 486 153S666 128 576 118Q525 112 568 107Z"
        />
        <path
          fill="#64b5a7"
          d="M515 200Q600 184 538 175C640 184 583 191 572 200ZM491 148Q529 138 556 139L529 143Z"
        />
        <path
          fill="#145454"
          d="M0 73Q200 46 348 115Q400 141 494 153L359 200H0ZM800 74Q710 122 649 130L584 155L800 182Z"
        />
        <g fill="#093e42">
          {bosque.map(({ x, alto }) => {
            if (x > 401 && x < 676) return null;
            const y = x < 401 ? 76 + x * 0.24 : 166 - (x - 676) * 0.48;
            return (
              <path
                key={x}
                transform={`translate(${x} ${y}) scale(${alto / 30})`}
                d="M0 -30L-6 -14H-3L-9 -4H-5L-12 6H12L5 -4H9L3 -14H6Z"
              />
            );
          })}
          <path d="M0 72L390 168 492 200H0ZM800 100L690 156 602 200H800Z" />
        </g>
      </svg>
    </svg>
  );
}
