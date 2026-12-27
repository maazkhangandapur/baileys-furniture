import type { CatalogueSection } from "@/types/database";

const DEFAULT_SILHOUETTE_CLASS =
  "h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60";

export function CategorySilhouette({
  section,
  className = DEFAULT_SILHOUETTE_CLASS,
}: {
  section: CatalogueSection;
  className?: string;
}) {
  switch (section) {
    case "Beds":
      return (
        <svg
          className={className}
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Headboard */}
          <rect x="12" y="14" width="40" height="26" rx="3" />
          <line x1="25" y1="14" x2="25" y2="40" strokeDasharray="2 2" />
          <line x1="39" y1="14" x2="39" y2="40" strokeDasharray="2 2" />
          <line x1="12" y1="27" x2="52" y2="27" strokeDasharray="2 2" />
          {/* Mattress & Bed Base */}
          <rect
            x="8"
            y="38"
            width="48"
            height="12"
            rx="2"
            fill="currentColor"
            fillOpacity="0.08"
          />
          {/* Legs */}
          <line
            x1="12"
            y1="50"
            x2="12"
            y2="56"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="52"
            y1="50"
            x2="52"
            y2="56"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "Sofas":
    case "Sofa Beds":
      return (
        <svg
          className="h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Sofa Backrest */}
          <path d="M10 22 C10 18, 14 16, 20 16 L44 16 C50 16, 54 18, 54 22 L54 36 L10 36 Z" />
          {/* Armrests */}
          <rect
            x="6"
            y="24"
            width="8"
            height="18"
            rx="3"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <rect
            x="50"
            y="24"
            width="8"
            height="18"
            rx="3"
            fill="currentColor"
            fillOpacity="0.08"
          />
          {/* Seat Cushions */}
          <rect x="14" y="32" width="18" height="10" rx="1.5" />
          <rect x="32" y="32" width="18" height="10" rx="1.5" />
          {/* Base & Legs */}
          <line x1="10" y1="42" x2="54" y2="42" strokeWidth="1.5" />
          <line
            x1="14"
            y1="42"
            x2="11"
            y2="49"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="50"
            y1="42"
            x2="53"
            y2="49"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "Wardrobes":
      return (
        <svg
          className="h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Main wardrobe frame */}
          <rect x="14" y="10" width="36" height="44" rx="2" />
          {/* Center division */}
          <line x1="32" y1="10" x2="32" y2="54" strokeWidth="1.5" />
          {/* Handles */}
          <line
            x1="29"
            y1="30"
            x2="29"
            y2="35"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="35"
            y1="30"
            x2="35"
            y2="35"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Cornice & base */}
          <line x1="12" y1="10" x2="52" y2="10" strokeWidth="2" />
          <line
            x1="16"
            y1="54"
            x2="16"
            y2="58"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="48"
            y1="54"
            x2="48"
            y2="58"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "Mattresses":
      return (
        <svg
          className="h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Quilted Mattress Layers */}
          <rect
            x="10"
            y="22"
            width="44"
            height="20"
            rx="3"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <line x1="10" y1="28" x2="54" y2="28" strokeDasharray="3 2" />
          <line x1="10" y1="36" x2="54" y2="36" strokeDasharray="3 2" />
          {/* Quilt stitching pattern */}
          <circle cx="20" cy="32" r="1.5" fill="currentColor" />
          <circle cx="32" cy="32" r="1.5" fill="currentColor" />
          <circle cx="44" cy="32" r="1.5" fill="currentColor" />
        </svg>
      );
    case "Dining Tables":
      return (
        <svg
          className="h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Table Top */}
          <rect
            x="8"
            y="24"
            width="48"
            height="6"
            rx="2"
            fill="currentColor"
            fillOpacity="0.08"
          />
          {/* Apron */}
          <line x1="14" y1="30" x2="50" y2="30" strokeWidth="1" />
          {/* Legs */}
          <line
            x1="14"
            y1="30"
            x2="12"
            y2="50"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="50"
            y1="30"
            x2="52"
            y2="50"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="22"
            y1="30"
            x2="21"
            y2="46"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 2"
          />
          <line
            x1="42"
            y1="30"
            x2="43"
            y2="46"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 2"
          />
        </svg>
      );
    default:
      return (
        <svg
          className="h-14 w-14 sm:h-16 sm:w-16 text-[#724B2A]/40 transition-colors duration-300 group-hover:text-[#724B2A]/60"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {/* Console / Chest of Drawers */}
          <rect
            x="12"
            y="18"
            width="40"
            height="30"
            rx="2"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <line x1="12" y1="28" x2="52" y2="28" strokeWidth="1" />
          <line x1="12" y1="38" x2="52" y2="38" strokeWidth="1" />
          <circle cx="32" cy="23" r="1.5" fill="currentColor" />
          <circle cx="32" cy="33" r="1.5" fill="currentColor" />
          <circle cx="32" cy="43" r="1.5" fill="currentColor" />
          <line
            x1="16"
            y1="48"
            x2="15"
            y2="54"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="48"
            y1="48"
            x2="49"
            y2="54"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
