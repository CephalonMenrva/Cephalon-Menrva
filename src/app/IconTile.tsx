// Icon tile art (P3 extraction from ItemDetail): cached wfc-icon image when
// the DB has a path, letter fallback otherwise (and after a failed fetch —
// dead CDN, offline). Shared by the detail popup grids and the Parts view.

import { useState } from "react";
import { iconImgUrl } from "../../main/icons/iconCache";

export default function TileIcon({
  icon,
  name,
  letterTestId,
}: {
  icon: string | null;
  name: string;
  letterTestId?: string;
}): React.ReactElement {
  const [imgFailed, setImgFailed] = useState(false);
  if (icon && !imgFailed) {
    return (
      <img
        src={iconImgUrl(icon)}
        alt=""
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="h-10 w-10 object-contain"
      />
    );
  }
  return (
    <span
      aria-hidden
      data-testid={letterTestId}
      className="font-display flex h-10 w-10 items-center justify-center text-xl text-muted"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
