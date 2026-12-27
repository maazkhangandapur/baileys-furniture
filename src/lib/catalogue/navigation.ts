export interface SubLink {
  readonly name: string;
  readonly href: string;
}

export interface DropdownSection {
  readonly title?: string;
  readonly links: readonly SubLink[];
}

export interface NavCategory {
  readonly name: string;
  readonly href: string;
  readonly sections?: readonly DropdownSection[];
  readonly viewAllText?: string;
  readonly align?: "left" | "right" | "center";
}

export const navigationCategories: readonly NavCategory[] = [
  {
    name: "Beds",
    href: "/beds/",
    viewAllText: "View All Beds",
    align: "left",
    sections: [
      {
        links: [
          { name: "Divan Beds", href: "/beds/divan-beds/" },
          { name: "Luxury Beds", href: "/beds/luxury-beds/" },
          { name: "Ottoman Divan Beds", href: "/beds/ottoman-divan-beds/" },
          { name: "Bunk Beds", href: "/beds/bunk-beds/" },
          { name: "Metal Beds", href: "/beds/metal-beds/" },
          { name: "Wooden Beds", href: "/beds/wooden-beds/" },
          { name: "Leather Beds", href: "/beds/faux-leather-beds/" },
        ],
      },
    ],
  },
  {
    name: "Mattresses",
    href: "/mattresses/",
    viewAllText: "View All Mattresses",
    align: "left",
    sections: [
      {
        title: "By Comfort / Type",
        links: [
          {
            name: "Pocket Sprung Mattresses",
            href: "/mattresses/pocket-sprung-mattresses/",
          },
          {
            name: "Memory Foam Mattresses",
            href: "/mattresses/memory-foam-mattresses/",
          },
          {
            name: "Orthopaedic Mattresses",
            href: "/mattresses/orthopaedic-mattresses/",
          },
        ],
      },
      {
        title: "By Standard Size",
        links: [
          { name: "Single (3'0\")", href: "/mattresses/single-mattresses/" },
          {
            name: "Small Double (4'0\")",
            href: "/mattresses/small-double-mattresses/",
          },
          { name: "Double (4'6\")", href: "/mattresses/double-mattresses/" },
          {
            name: "King Size (5'0\")",
            href: "/mattresses/king-size-mattresses/",
          },
        ],
      },
    ],
  },
  {
    name: "Wardrobes",
    href: "/wardrobes/",
    viewAllText: "View All Wardrobes",
    align: "left",
    sections: [
      {
        title: "Sliding & Sets",
        links: [
          {
            name: "Mirrored Sliding Wardrobes",
            href: "/wardrobes/mirrored-sliding-wardrobes/",
          },
          {
            name: "Complete Wardrobe Sets",
            href: "/wardrobes/complete-wardrobe-sets/",
          },
          { name: "2 Door Wardrobes", href: "/wardrobes/2-door-wardrobes/" },
          {
            name: "Wardrobes with Drawers",
            href: "/wardrobes/wardrobes-with-drawers/",
          },
        ],
      },
      {
        title: "By Finish",
        links: [
          {
            name: "Oak Bedroom Furniture",
            href: "/wardrobes/oak-bedroom-furniture/",
          },
          {
            name: "Grey Bedroom Furniture",
            href: "/wardrobes/grey-bedroom-furniture/",
          },
          {
            name: "White Bedroom Furniture",
            href: "/wardrobes/white-bedroom-furniture/",
          },
          {
            name: "Black Bedroom Furniture",
            href: "/wardrobes/black-bedroom-furniture/",
          },
        ],
      },
    ],
  },
  {
    name: "Sofas",
    href: "/sofas/",
    viewAllText: "View All Sofas",
    align: "center",
    sections: [
      {
        title: "By Configuration",
        links: [
          { name: "Corner Sofas", href: "/sofas/corner-sofas/" },
          { name: "3 Seater Sofas", href: "/sofas/3-seater-sofas/" },
          { name: "2 Seater Sofas", href: "/sofas/2-seater-sofas/" },
          { name: "Sofa Sets", href: "/sofas/sofa-sets/" },
        ],
      },
      {
        title: "Popular Collections",
        links: [
          { name: "Dylan Sofas", href: "/sofas/dylan-sofas/" },
          { name: "Verona Sofas", href: "/sofas/verona-sofas/" },
          { name: "Shannon Sofas", href: "/sofas/shannon-sofas/" },
          { name: "Dino Sofas", href: "/sofas/dino-sofas/" },
        ],
      },
    ],
  },
  {
    name: "Sofa Beds",
    href: "/sofa-beds/",
  },
  {
    name: "Dining Tables",
    href: "/dining-tables/",
    viewAllText: "View All Dining Tables",
    align: "right",
    sections: [
      {
        title: "By Seating Capacity",
        links: [
          {
            name: "2 Seater Dining Sets",
            href: "/dining-tables/2-seater-dining-sets/",
          },
          {
            name: "4 Seater Dining Sets",
            href: "/dining-tables/4-seater-dining-sets/",
          },
          {
            name: "6 Seater Dining Sets",
            href: "/dining-tables/6-seater-dining-sets/",
          },
        ],
      },
      {
        title: "Popular Collections",
        links: [
          {
            name: "Turkish Dining Sets",
            href: "/dining-tables/turkish-dining-sets/",
          },
          {
            name: "Louis Dining Sets",
            href: "/dining-tables/louis-dining-sets/",
          },
          {
            name: "New York Dining Sets",
            href: "/dining-tables/new-york-dining-sets/",
          },
          {
            name: "Toronto Dining Sets",
            href: "/dining-tables/toronto-dining-sets/",
          },
        ],
      },
    ],
  },
  {
    name: "Occasional Furniture",
    href: "/occasional-furniture/",
    viewAllText: "View All Occasional",
    align: "right",
    sections: [
      {
        links: [
          {
            name: "Coffee Tables",
            href: "/occasional-furniture/coffee-tables/",
          },
          {
            name: "TV & Media Units",
            href: "/occasional-furniture/tv-units/",
          },
        ],
      },
    ],
  },
] as const;

export function getStorefrontNavigationTree(): readonly NavCategory[] {
  return navigationCategories;
}
