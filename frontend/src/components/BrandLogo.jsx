import { useState } from "react";
import { Building2 } from "lucide-react";
import { BRAND_LOGO_URL } from "@/lib/brand";

/**
 * Renders the IPOJK brand logo. Attempts to load /logo.png (dropped into
 * /app/frontend/public). If not found or missing, falls back to Building2 icon.
 * Props:
 *   size: outer box size in px (default 44)
 *   className: outer wrapper classes
 *   iconClassName: color/size for fallback icon
 */
export default function BrandLogo({ size = 44, className = "", iconClassName = "h-6 w-6 text-white" }) {
  const [broken, setBroken] = useState(!BRAND_LOGO_URL);
  const style = { width: size, height: size };

  if (broken) {
    return (
      <div
        style={style}
        className={`flex items-center justify-center rounded-xl bg-blue-700 ${className}`}
        data-testid="brand-logo-fallback"
      >
        <Building2 className={iconClassName} />
      </div>
    );
  }

  return (
    <div
      style={style}
      className={`flex items-center justify-center rounded-xl bg-white overflow-hidden ring-1 ring-slate-200 ${className}`}
      data-testid="brand-logo"
    >
      <img
        src={BRAND_LOGO_URL}
        alt="IPOJK Kepri"
        className="h-full w-full object-contain p-1"
        onError={() => setBroken(true)}
      />
    </div>
  );
}
