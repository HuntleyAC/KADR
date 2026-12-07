// Линейные иконки главной (свои, 24×24, цвет — currentColor).
type Props = { className?: string };

function Icon({ className = "size-6", children }: Props & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {children}
    </svg>
  );
}

export const GiftIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13" />
    <path d="M12 8c-1.5-3.5-5.5-4-5.5-1.5C6.5 8 9 8 12 8zM12 8c1.5-3.5 5.5-4 5.5-1.5C17.5 8 15 8 12 8z" />
  </Icon>
);

export const CalendarHeartIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
    <path d="M12 18.5s-3-1.8-3-3.8a1.6 1.6 0 0 1 3-.9 1.6 1.6 0 0 1 3 .9c0 2-3 3.8-3 3.8z" />
  </Icon>
);

export const HeartIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />
  </Icon>
);

export const RingsIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="9" cy="14.5" r="5.5" />
    <circle cx="15" cy="14.5" r="5.5" />
    <path d="M9 9l-1.5-2.5L9 4l1.5 2.5z" />
  </Icon>
);

export const HomeIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M3.5 11 12 4l8.5 7" />
    <path d="M5.5 9.5V20h13V9.5" />
    <path d="M12 17.5s-2.5-1.5-2.5-3.1a1.3 1.3 0 0 1 2.5-.7 1.3 1.3 0 0 1 2.5.7c0 1.6-2.5 3.1-2.5 3.1z" />
  </Icon>
);

export const SparkleIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 3.5l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z" />
    <path d="M19 3v3M17.5 4.5h3" />
  </Icon>
);

export const PenPhotoIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="3" y="5" width="12" height="10" rx="1.5" />
    <circle cx="7" cy="9" r="1.3" />
    <path d="M3 13.5l3.5-3 3 2.5 2-1.5 3.5 3" />
    <path d="M14 20l1-3.5 5.5-5.5 2.5 2.5-5.5 5.5z" />
  </Icon>
);

export const ClapperIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="3" y="9" width="18" height="12" rx="1.5" />
    <path d="M3 9l1.2-4.2 16.4 0L21 9" />
    <path d="M8 5l-1.5 4M13 5l-1.5 4M18 5l-1.5 4" />
  </Icon>
);

export const PlayIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.5v7l5.5-3.5z" />
  </Icon>
);

export const PlusIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
