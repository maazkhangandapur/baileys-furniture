import sharp from "sharp";
import { mkdirSync } from "fs";
import path from "path";

mkdirSync("public/images/hero", { recursive: true });

const slides = [
  {
    name: "slide-beds.webp",
    svg: `
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#141816" />
            <stop offset="50%" stop-color="#1D2320" />
            <stop offset="100%" stop-color="#28221D" />
          </linearGradient>
          <radialGradient id="lampGlow" cx="75%" cy="35%" r="45%">
            <stop offset="0%" stop-color="#D4AF37" stop-opacity="0.25" />
            <stop offset="60%" stop-color="#8C5E35" stop-opacity="0.08" />
            <stop offset="100%" stop-color="#141816" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="headboard" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#3A3835" />
            <stop offset="100%" stop-color="#22201D" />
          </linearGradient>
          <linearGradient id="mattress" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#EAE3D6" />
            <stop offset="100%" stop-color="#C5BCAD" />
          </linearGradient>
          <linearGradient id="pillows" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FAF7F2" />
            <stop offset="100%" stop-color="#DCD5C8" />
          </linearGradient>
        </defs>

        <!-- Background Canvas -->
        <rect width="1920" height="1080" fill="url(#bg)" />
        <rect width="1920" height="1080" fill="url(#lampGlow)" />

        <!-- Architectural Wall Moulding / Paneling Lines -->
        <g stroke="#ffffff" stroke-opacity="0.04" stroke-width="2">
          <line x1="200" y1="0" x2="200" y2="1080" />
          <line x1="500" y1="0" x2="500" y2="1080" />
          <line x1="1400" y1="0" x2="1400" y2="1080" />
          <line x1="1720" y1="0" x2="1720" y2="1080" />
          <rect x="550" y="80" width="800" height="420" rx="4" fill="none" />
          <rect x="580" y="110" width="740" height="360" rx="4" fill="none" />
        </g>

        <!-- Floor -->
        <rect y="740" width="1920" height="340" fill="#121110" />
        <line x1="0" y1="740" x2="1920" y2="740" stroke="#8C5E35" stroke-opacity="0.2" stroke-width="2" />

        <!-- Bed Headboard (Fluted / Upholstered panels) -->
        <g transform="translate(980, 260)">
          <!-- Grand Wingback / Headboard Backing -->
          <rect x="0" y="0" width="760" height="520" rx="16" fill="url(#headboard)" />
          <!-- Vertical fluted upholstery channels -->
          <g stroke="#1A1816" stroke-width="4" stroke-opacity="0.6">
            <line x1="95" y1="0" x2="95" y2="520" />
            <line x1="190" y1="0" x2="190" y2="520" />
            <line x1="285" y1="0" x2="285" y2="520" />
            <line x1="380" y1="0" x2="380" y2="520" />
            <line x1="475" y1="0" x2="475" y2="520" />
            <line x1="570" y1="0" x2="570" y2="520" />
            <line x1="665" y1="0" x2="665" y2="520" />
          </g>
          <!-- Headboard top crown edge -->
          <rect x="-10" y="-12" width="780" height="16" rx="6" fill="#4B4742" />

          <!-- Mattress Base & Pillows -->
          <g transform="translate(40, 280)">
            <!-- Pillows -->
            <rect x="30" y="-50" width="280" height="110" rx="20" fill="url(#pillows)" />
            <rect x="370" y="-50" width="280" height="110" rx="20" fill="url(#pillows)" />
            <rect x="60" y="-20" width="220" height="90" rx="16" fill="#8C5E35" fill-opacity="0.85" />
            <rect x="400" y="-20" width="220" height="90" rx="16" fill="#2B4336" fill-opacity="0.85" />

            <!-- Duvet / Mattress Cover -->
            <rect x="0" y="40" width="680" height="240" rx="18" fill="url(#mattress)" />
            <!-- Luxury Runner Blanket across foot of bed -->
            <rect x="0" y="160" width="680" height="110" rx="10" fill="#192721" fill-opacity="0.9" />
          </g>

          <!-- Floating Nightstand Lamp -->
          <g transform="translate(-160, 240)">
            <rect x="0" y="140" width="120" height="140" rx="8" fill="#2C2926" />
            <!-- Brass lamp stem -->
            <line x1="60" y1="140" x2="60" y2="20" stroke="#D4AF37" stroke-width="6" />
            <!-- Lamp shade -->
            <polygon points="20,20 100,20 115,80 5,80" fill="#FAF7F2" fill-opacity="0.9" />
            <circle cx="60" cy="50" r="18" fill="#FFE599" fill-opacity="0.6" filter="blur(6px)" />
          </g>
        </g>
      </svg>
    `
  },
  {
    name: "slide-sofas.webp",
    svg: `
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sofaBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#161514" />
            <stop offset="50%" stop-color="#231F1B" />
            <stop offset="100%" stop-color="#2C2621" />
          </linearGradient>
          <radialGradient id="ambientWarmth" cx="60%" cy="40%" r="50%">
            <stop offset="0%" stop-color="#C9A27E" stop-opacity="0.22" />
            <stop offset="65%" stop-color="#8C5E35" stop-opacity="0.06" />
            <stop offset="100%" stop-color="#161514" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="sofaFabric" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#46423E" />
            <stop offset="100%" stop-color="#2A2724" />
          </linearGradient>
          <linearGradient id="cushionFabric" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#5A554F" />
            <stop offset="100%" stop-color="#3A3632" />
          </linearGradient>
        </defs>

        <!-- Canvas -->
        <rect width="1920" height="1080" fill="url(#sofaBg)" />
        <rect width="1920" height="1080" fill="url(#ambientWarmth)" />

        <!-- Floor & Area Rug -->
        <rect y="720" width="1920" height="360" fill="#12100E" />
        <ellipse cx="1320" cy="850" rx="550" ry="180" fill="#24211E" stroke="#8C5E35" stroke-opacity="0.15" stroke-width="2" />

        <!-- Architectural Paneling -->
        <g stroke="#FAF7F2" stroke-opacity="0.03" stroke-width="2">
          <line x1="850" y1="0" x2="850" y2="720" />
          <line x1="1650" y1="0" x2="1650" y2="720" />
          <rect x="920" y="100" width="650" height="400" rx="6" fill="none" />
        </g>

        <!-- Luxury 3-Seater Sofa Composition -->
        <g transform="translate(900, 420)">
          <!-- Main Sofa Backrest -->
          <rect x="0" y="0" width="860" height="260" rx="32" fill="url(#sofaFabric)" />
          
          <!-- Back Cushions -->
          <g transform="translate(40, -40)">
            <rect x="0" y="0" width="240" height="200" rx="24" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="2" />
            <rect x="270" y="0" width="240" height="200" rx="24" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="2" />
            <rect x="540" y="0" width="240" height="200" rx="24" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="2" />
          </g>

          <!-- Seat Cushions Base -->
          <g transform="translate(30, 110)">
            <rect x="0" y="0" width="250" height="150" rx="20" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="3" />
            <rect x="275" y="0" width="250" height="150" rx="20" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="3" />
            <rect x="550" y="0" width="250" height="150" rx="20" fill="url(#cushionFabric)" stroke="#1A1816" stroke-width="3" />
          </g>

          <!-- Curved Wide Armrests -->
          <rect x="-40" y="50" width="100" height="230" rx="30" fill="url(#sofaFabric)" />
          <rect x="800" y="50" width="100" height="230" rx="30" fill="url(#sofaFabric)" />

          <!-- Accent Velvet Throw Cushions -->
          <rect x="70" y="70" width="130" height="130" rx="20" transform="rotate(-10 70 70)" fill="#8C5E35" fill-opacity="0.9" />
          <rect x="670" y="80" width="130" height="130" rx="20" transform="rotate(12 670 80)" fill="#192721" fill-opacity="0.95" />

          <!-- Tapered Brass Legs -->
          <polygon points="10,290 22,290 18,340 14,340" fill="#D4AF37" />
          <polygon points="260,290 272,290 268,340 264,340" fill="#D4AF37" />
          <polygon points="590,290 602,290 598,340 594,340" fill="#D4AF37" />
          <polygon points="840,290 852,290 848,340 844,340" fill="#D4AF37" />

          <!-- Coffee Table Silhouette in Foreground -->
          <g transform="translate(240, 280)">
            <ellipse cx="190" cy="90" rx="190" ry="45" fill="#1C1815" stroke="#8C5E35" stroke-opacity="0.4" stroke-width="3" />
            <!-- Ceramic vase & art book on table -->
            <rect x="230" y="65" width="55" height="30" rx="3" fill="#EAE3D6" />
            <path d="M120,75 C110,60 110,35 125,25 C140,35 140,60 130,75 Z" fill="#DCD5C8" />
          </g>
        </g>
      </svg>
    `
  },
  {
    name: "slide-delivery.webp",
    svg: `
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="deliveryBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#101A15" />
            <stop offset="50%" stop-color="#182720" />
            <stop offset="100%" stop-color="#1C2E25" />
          </linearGradient>
          <radialGradient id="deliveryGlow" cx="65%" cy="40%" r="50%">
            <stop offset="0%" stop-color="#A3B899" stop-opacity="0.25" />
            <stop offset="60%" stop-color="#2B4336" stop-opacity="0.1" />
            <stop offset="100%" stop-color="#101A15" stop-opacity="0" />
          </radialGradient>
        </defs>

        <!-- Canvas -->
        <rect width="1920" height="1080" fill="url(#deliveryBg)" />
        <rect width="1920" height="1080" fill="url(#deliveryGlow)" />

        <!-- Interior Room Background / Doorway Perspective -->
        <g stroke="#ffffff" stroke-opacity="0.04" stroke-width="2">
          <line x1="300" y1="0" x2="300" y2="1080" />
          <line x1="750" y1="0" x2="750" y2="1080" />
          <line x1="1600" y1="0" x2="1600" y2="1080" />
        </g>

        <!-- Floor Line -->
        <rect y="740" width="1920" height="340" fill="#0C1410" />
        <line x1="0" y1="740" x2="1920" y2="740" stroke="#A3B899" stroke-opacity="0.2" stroke-width="2" />

        <!-- White Glove Delivery Seal & Emblem Silhouette -->
        <g transform="translate(1120, 260)">
          <!-- Circular Luxury Delivery Badge Outer Ring -->
          <circle cx="280" cy="240" r="230" fill="#14211B" stroke="#D4AF37" stroke-width="3" stroke-dasharray="8 6" />
          <circle cx="280" cy="240" r="205" fill="#182720" stroke="#8C5E35" stroke-width="2" />

          <!-- Center Icon: Delivery Van & 2-Man Team Symbol -->
          <g transform="translate(160, 130)" fill="#FAF7F2">
            <!-- 2-Man Figures with Gloves -->
            <circle cx="70" cy="40" r="20" fill="#EAE3D6" />
            <path d="M45,75 C45,62 55,56 70,56 C85,56 95,62 95,75 L95,115 L45,115 Z" fill="#EAE3D6" />

            <circle cx="170" cy="40" r="20" fill="#EAE3D6" />
            <path d="M145,75 C145,62 155,56 170,56 C185,56 195,62 195,75 L195,115 L145,115 Z" fill="#EAE3D6" />

            <!-- Room of Choice Doorway / Home Icon -->
            <path d="M10,170 L120,80 L230,170 L210,170 L210,240 L30,240 L30,170 Z" fill="none" stroke="#D4AF37" stroke-width="6" stroke-linejoin="round" />
            <rect x="95" y="150" width="50" height="90" rx="4" fill="#8C5E35" />
            <circle cx="135" cy="195" r="4" fill="#FAF7F2" />
          </g>

          <!-- Curved / Ribbon Banner Text representation -->
          <rect x="70" y="380" width="420" height="50" rx="25" fill="#2B4336" stroke="#D4AF37" stroke-width="1.5" />
          <text x="280" y="412" fill="#FAF7F2" font-family="serif" font-size="18" font-weight="bold" letter-spacing="4" text-anchor="middle">
            ROOM OF CHOICE DELIVERY
          </text>
        </g>
      </svg>
    `
  }
];

async function generate() {
  for (const slide of slides) {
    const dest = path.join("public/images/hero", slide.name);
    await sharp(Buffer.from(slide.svg))
      .webp({ quality: 90 })
      .toFile(dest);
    console.log(`Generated: ${dest}`);
  }
}

generate().catch(err => {
  console.error("Failed to generate:", err);
  process.exit(1);
});
