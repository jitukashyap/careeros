import React from "react";
const marks: Record<string, React.ReactNode> = {
  Linear: (
    <>
      <circle cx="20" cy="20" r="17" fill="#6166e5" />
      <path
        d="M2 10L30 38M2 17L23 38M2 24L16 38"
        stroke="white"
        strokeWidth="2"
      />
    </>
  ),
  Notion: (
    <>
      <path
        d="M4 7L28 5 35 10 35 34 11 36 4 30Z"
        fill="#fff"
        stroke="black"
        strokeWidth="2.3"
      />
      <path
        d="M4 7L11 12 35 10M11 12V36"
        fill="none"
        stroke="black"
        strokeWidth="2"
      />
      <text
        fontFamily="Georgia,serif"
        x="14"
        y="31"
        fontWeight="900"
        fontSize="21"
        transform="rotate(-4 20 20)"
      >
        N
      </text>
    </>
  ),
  Spotify: (
    <>
      <circle cx="20" cy="20" r="18" fill="#1ed760" />
      <path
        d="M9 14Q20 10 32 16M10 20Q20 17 30 22M12 26Q21 24 28 28"
        fill="none"
        stroke="#121212"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  Figma: (
    <>
      {["#f24e1e", "#ff7262", "#a259ff", "#1abcfe", "#0acf83"].map((c, i) => (
        <circle
          key={c}
          cx={i % 2 ? 25.5 : 14.5}
          cy={9 + Math.floor(i / 2) * 11}
          r="5.6"
          fill={c}
        />
      ))}
      <path d="M14.5 3.5H20V14.5H14.5Z" fill="#f24e1e" />
      <path d="M20 3.5H25.5V14.5H20Z" fill="#ff7262" />
      <path d="M14.5 14.5H20V25.5H14.5Z" fill="#a259ff" />
      <path d="M14.5 25.5H20V31H14.5Z" fill="#0acf83" />
    </>
  ),
  Vercel: <path d="M20 5L38 35H2Z" />,
  Stripe: (
    <>
      <rect x="3" y="3" width="34" height="34" rx="8" fill="#655bff" />
      <text x="11" y="31" fill="white" fontSize="31" fontWeight="900">
        s
      </text>
    </>
  ),
  Dropbox: (
    <path
      fill="#0866ff"
      d="M2 11L11 5 20 11 11 17ZM20 11L29 5 38 11 29 17ZM2 23L11 17 20 23 11 29ZM20 23L29 17 38 23 29 29ZM11 31L20 25 29 31 20 37Z"
    />
  ),
  Airbnb: (
    <path
      d="M20 29C10 18 22 13 24 20C27 27 12 40 7 32Q4 29 7 23L15 7Q20 0 25 7L33 23Q39 37 27 34Q24 33 20 29"
      stroke="#fa5164"
      strokeWidth="2.7"
      fill="none"
    />
  ),
  Framer: <path d="M9 3H31V14ZM9 14H31V25H20L9 14V25L20 36V25Z" />,
};
export function Brand({ name }: { name: string }) {
  return (
    <div
      className={
        "brand tint" +
        (Array.from(name).reduce((v, c) => v + c.charCodeAt(0), 0) % 6)
      }
      aria-hidden="true"
    >
      {Object.prototype.hasOwnProperty.call(marks, name) ? (
        <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden>
          {marks[name]}
        </svg>
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </div>
  );
}
export function Logo() {
  return (
    <div className="logo">
      <svg
        aria-hidden="true"
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
      >
        <rect width="34" height="34" rx="10" fill="#635bf2" />
        <path d="M7 13L17 7 27 13 17 19Z" fill="white" />
        <path
          d="M7 18L17 24 27 18M7 23L17 29 27 23"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
          opacity=".85"
        />
      </svg>
      CareerOS
    </div>
  );
}
