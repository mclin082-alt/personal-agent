import type { ReactNode } from 'react';

/** Our own inline icon set (stroke icons, 24x24). Decorative: the button carries the aria-label. */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const ChatIcon = () => (
  <Svg>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
  </Svg>
);
export const TasksIcon = () => (
  <Svg>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="m8.5 12.2 2.5 2.5 4.5-5" />
  </Svg>
);
export const IdeasIcon = () => (
  <Svg>
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />
  </Svg>
);
export const LibrariesIcon = () => (
  <Svg>
    <rect x="4" y="4" width="7" height="7" rx="2" />
    <rect x="13" y="4" width="7" height="7" rx="2" />
    <rect x="4" y="13" width="7" height="7" rx="2" />
    <rect x="13" y="13" width="7" height="7" rx="2" />
  </Svg>
);
export const SettingsIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
  </Svg>
);
export const CalendarIcon = () => (
  <Svg>
    <rect x="4" y="5" width="16" height="15" rx="3" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </Svg>
);
export const ListIcon = () => (
  <Svg>
    <path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" />
  </Svg>
);
export const BackIcon = () => (
  <Svg>
    <path d="m15 5-7 7 7 7" />
  </Svg>
);
export const MenuIcon = () => (
  <Svg>
    <path d="M6 9.5h12M6 14.5h12" />
  </Svg>
);
export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const MicIcon = () => (
  <Svg>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);
export const SendIcon = () => (
  <Svg>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);
export const DocIcon = () => (
  <Svg>
    <rect x="5" y="3" width="14" height="18" rx="3" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </Svg>
);
export const FolderIcon = () => (
  <Svg>
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.6l2 2H18a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5Z" />
  </Svg>
);
export const MoreIcon = () => (
  <Svg>
    <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="2.6" />
  </Svg>
);
export const ChevronIcon = () => (
  <Svg>
    <path d="m9 5 7 7-7 7" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

/** The assistant's name until it has an IDENTITY file of its own (ADR 0044). */
export const ASSISTANT_NAME = '助理';

/**
 * The assistant's face (ADR 0044): our own drawing, a soft blue orb with two eyes. Muse puts its
 * avatar at the top of the rail, over the chat and on its profile; so do we.
 */
export function Avatar({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="avatar">
      <defs>
        <radialGradient id="av-g" cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#cfe6ff" />
          <stop offset="0.55" stopColor="#6aa8ff" />
          <stop offset="1" stopColor="#3466d6" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#av-g)" />
      <ellipse cx="24.5" cy="31" rx="3.2" ry="4.2" fill="#10213f" />
      <ellipse cx="39.5" cy="31" rx="3.2" ry="4.2" fill="#10213f" />
      <circle cx="25.6" cy="29.4" r="1.1" fill="#fff" />
      <circle cx="40.6" cy="29.4" r="1.1" fill="#fff" />
      <path d="M28 40.5q4 3 8 0" stroke="#10213f" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="18.5" cy="38.5" rx="3.4" ry="2" fill="#ff9db5" opacity="0.55" />
      <ellipse cx="45.5" cy="38.5" rx="3.4" ry="2" fill="#ff9db5" opacity="0.55" />
    </svg>
  );
}
export const FeedIcon = () => (
  <Svg>
    <rect x="4" y="3.5" width="16" height="17" rx="3" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </Svg>
);
export const ImageIcon = () => (
  <Svg>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" />
  </Svg>
);
export const HeartIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z" />
  </svg>
);
export const SunIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
  </Svg>
);
export const MoonIcon = () => (
  <Svg>
    <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
  </Svg>
);
export const MonitorIcon = () => (
  <Svg>
    <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
    <path d="M9 20h6M12 16.5V20" />
  </Svg>
);
