// Relic art: the relic's DE icon (PEP variant icon, served through the
// wfc-icon:// cache like item icons). When there is no art or the fetch
// fails, renders `children` — callers pass their tier-colored text fallback.

import { useState, type ReactNode } from "react";
import { iconImgUrl } from "../../main/icons/iconCache";

export default function RelicArt({
  icon,
  className,
  children,
}: {
  icon: string | null;
  className: string;
  children: ReactNode;
}): React.ReactElement {
  const [failed, setFailed] = useState(false);
  if (icon === null || failed) return <>{children}</>;
  return (
    <img
      src={iconImgUrl(icon)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
