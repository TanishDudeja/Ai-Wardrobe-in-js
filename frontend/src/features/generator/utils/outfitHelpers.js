// ── Occasion & Style Catalog ─────────────────────────────────────────────────

export const OCCASIONS = [
  { name: 'Business Meeting', icon: '💼', subtitle: 'Work, interviews & corporate' },
  { name: 'Casual Weekend', icon: '☕', subtitle: 'Everyday, coffee & errands' },
  { name: 'Smart Dinner', icon: '🍷', subtitle: 'Date night & fine dining' },
  { name: 'Night Out', icon: '✨', subtitle: 'Parties, clubs & celebrations' },
  { name: 'Activewear', icon: '🏃', subtitle: 'Gym, running & athleisure' },
  { name: 'Vacation & Resort', icon: '🌴', subtitle: 'Travel, holidays & sunny days' },
];

export const OCCASION_STYLES = {
  'Business Meeting': [
    {
      name: 'Corporate Sharp',
      desc: 'Crisp collared shirts, blazers, and tailored trousers.',
      img: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Smart Casual',
      desc: 'Polished button-downs or knitwear with clean chinos.',
      img: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Modern Executive',
      desc: 'Understated monochrome palette with structured clean lines.',
      img: 'https://images.unsplash.com/photo-1434389678369-1834224d5885?auto=format&fit=crop&q=80&w=600',
    },
  ],
  'Casual Weekend': [
    {
      name: 'Relaxed Streetwear',
      desc: 'Urban graphic tees, casual denim, and comfortable sneakers.',
      img: 'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Effortless Casual',
      desc: 'Comfortable everyday cotton tees, chinos, and easy layers.',
      img: 'https://images.unsplash.com/photo-1516826957135-700dedea698c?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Minimalist Clean',
      desc: 'Neutral tones, clean silhouettes, and timeless essentials.',
      img: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&q=80&w=600',
    },
  ],
  'Smart Dinner': [
    {
      name: 'Elegant Evening',
      desc: 'Sophisticated dark tones, tailored trousers, and sharp cuts.',
      img: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Refined Smart Casual',
      desc: 'Tailored button-downs paired with clean pressed pants.',
      img: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Monochrome Luxe',
      desc: 'Sleek all-black or deep charcoal modern evening aesthetic.',
      img: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=600',
    },
  ],
  'Night Out': [
    {
      name: 'Edgy Nightlife',
      desc: 'Dark statement layers, leather accents, and bold attitude.',
      img: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Party Chic',
      desc: 'Elevated evening contrasts, stylish jackets, and standout pieces.',
      img: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Modern Midnight',
      desc: 'Sleek dark monochrome styling with contemporary silhouettes.',
      img: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=600',
    },
  ],
  Activewear: [
    {
      name: 'High Performance',
      desc: 'Athletic moisture-wicking tees and active training shorts.',
      img: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Urban Athleisure',
      desc: 'Sporty joggers, comfortable hoodies, and stylish sneakers.',
      img: 'https://images.unsplash.com/photo-1556906781-9a412961c28c?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Outdoor & Utility',
      desc: 'Durable, breathable layers built for active all-day movement.',
      img: 'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?auto=format&fit=crop&q=80&w=600',
    },
  ],
  'Vacation & Resort': [
    {
      name: 'Breezy Linen',
      desc: 'Lightweight breathable fabrics, airy cuts, and sun-washed neutrals.',
      img: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Resort Smart Casual',
      desc: 'Camp-collar shirts, relaxed tailored shorts, and casual luxury.',
      img: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=600',
    },
    {
      name: 'Tropical Vibes',
      desc: 'Playful vacation prints, relaxed summer shorts, and pool wear.',
      img: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&q=80&w=600',
    },
  ],
};

// ── Garment Classification Helpers ───────────────────────────────────────────

const UPPER_BODY_CATEGORIES = ['tops', 'top', 'shirt', 'tshirt', 't-shirt', 'jacket', 'hoodie', 'outerwear', 'blouse', 'sweater'];
const LOWER_BODY_CATEGORIES = ['bottoms', 'bottom', 'pants', 'trousers', 'jeans', 'shorts', 'skirt'];
const UPPER_BODY_KEYWORDS = ['shirt', 'tshirt', 't-shirt', 'tee', 'top', 'jacket', 'hoodie', 'blouse', 'sweater', 'cardigan', 'coat'];
const LOWER_BODY_KEYWORDS = ['pant', 'pants', 'trouser', 'trousers', 'jeans', 'jean', 'shorts', 'short', 'skirt', 'chinos', 'joggers', 'slacks'];

/** Returns the upper-body garment from an outfit, or null if none exists. Never returns a bottom. */
export const getTopGarment = (outfit) => {
  if (!Array.isArray(outfit) || outfit.length === 0) return null;

  const byCategory = outfit.find((item) =>
    UPPER_BODY_CATEGORIES.includes(item?.category?.toLowerCase())
  );
  if (byCategory) return byCategory;

  return (
    outfit.find(
      (item) =>
        !LOWER_BODY_CATEGORIES.includes(item?.category?.toLowerCase()) &&
        UPPER_BODY_KEYWORDS.some((kw) => item?.name?.toLowerCase().includes(kw))
    ) || null
  );
};

/** Returns the lower-body garment from an outfit, guaranteed not to duplicate the top piece. */
export const getBottomGarment = (outfit) => {
  if (!Array.isArray(outfit) || outfit.length === 0) return null;

  const top = getTopGarment(outfit);
  const candidates = outfit.filter(
    (item) => item !== top && (!top?._id || item?._id !== top._id)
  );
  if (candidates.length === 0) return null;

  const byCategory = candidates.find((item) =>
    LOWER_BODY_CATEGORIES.includes(item?.category?.toLowerCase())
  );
  if (byCategory) return byCategory;

  return (
    candidates.find(
      (item) =>
        !UPPER_BODY_CATEGORIES.includes(item?.category?.toLowerCase()) &&
        LOWER_BODY_KEYWORDS.some((kw) => item?.name?.toLowerCase().includes(kw))
    ) || null
  );
};
