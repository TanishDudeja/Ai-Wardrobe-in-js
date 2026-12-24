const Groq = require('groq-sdk');
const axios = require('axios');
const { client, handle_file } = require('@gradio/client');
const {
  consumeChainToken,
  issueChainToken,
  checkVtonAccess,
  consumeVtonCredit,
  getOrInitEntitlement,
} = require('../services/entitlementService');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// ── Constants ────────────────────────────────────────────────────────────────

// Ordered fallback list so deprecations or HTTP 429 rate limits degrade gracefully.
const GROQ_MODELS = [
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
];

const TOP_CATEGORIES = ['tops', 'shirts', 'tshirts', 't-shirts', 'top', 'shirt'];
const BOTTOM_CATEGORIES = ['bottoms', 'pants', 'jeans', 'trousers', 'shorts', 'skirts', 'bottom'];
const FORMAL_OCCASIONS = ['Business Meeting', 'Smart Dinner'];

const FORMAL_BOTTOM_KEYWORDS = ['trouser', 'chino', 'pant', 'pants', 'slack', 'dress', 'formal', 'straight', 'slim'];
const FORMAL_TOP_KEYWORDS = ['shirt', 'button', 'oxford', 'polo', 'formal', 'dress', 'blazer'];
const BOTTOM_NAME_KEYWORDS = ['pant', 'pants', 'trouser', 'trousers', 'jeans', 'shorts', 'skirt', 'jogger', 'cargo', 'legging'];
const TOP_NAME_KEYWORDS = ['shirt', 'tee', 'tshirt', 't-shirt', 'hoodie', 'sweater', 'blazer', 'jacket', 'top', 'blouse'];
const LOWER_VTON_KEYWORDS = ['pant', 'pants', 'trouser', 'jeans', 'shorts', 'skirt', 'bottom', 'lower'];
const DRESS_VTON_KEYWORDS = ['dress', 'gown', 'overall', 'jumpsuit', 'romper', 'outfit'];

const STYLE_RULES = {
  Corporate: {
    topPos: ['shirt', 'button', 'oxford', 'formal', 'dress', 'blazer', 'collar', 'suit'],
    topNeg: ['graphic', 'tee', 'tshirt', 'hoodie', 'sweat', 'oversized', 'cargo', 'shorts'],
    bottomPos: ['trouser', 'formal', 'dress', 'pant', 'pants', 'slack', 'chino'],
    bottomNeg: ['cargo', 'jogger', 'shorts', 'baggy', 'ripped', 'jeans', 'denim'],
    colorPos: ['black', 'navy', 'white', 'grey', 'charcoal', 'beige'],
  },
  'Smart Casual': {
    topPos: ['shirt', 'button', 'polo', 'oxford', 'collar', 'knit', 'blazer', 'tee', 'plain'],
    topNeg: ['graphic', 'hoodie', 'sweat', 'ripped', 'oversized'],
    bottomPos: ['chino', 'trouser', 'pant', 'pants', 'slim', 'straight', 'khaki'],
    bottomNeg: ['cargo', 'jogger', 'shorts', 'baggy', 'ripped'],
    colorPos: ['navy', 'beige', 'white', 'black', 'grey', 'brown', 'khaki', 'olive'],
  },
  Minimalist: {
    topPos: ['plain', 'solid', 'basic', 'simple', 'shirt', 'tee', 'clean'],
    topNeg: ['graphic', 'print', 'logo', 'pattern', 'floral', 'loud'],
    bottomPos: ['chino', 'trouser', 'slim', 'straight', 'plain', 'pants'],
    bottomNeg: ['cargo', 'jogger', 'baggy', 'ripped', 'printed'],
    colorPos: ['black', 'white', 'grey', 'navy', 'beige', 'cream', 'off-white', 'charcoal'],
  },
  Streetwear: {
    topPos: ['graphic', 'tee', 'tshirt', 't-shirt', 'print', 'logo', 'oversized', 'hoodie', 'sweat'],
    topNeg: ['formal', 'dress', 'blazer', 'suit'],
    bottomPos: ['cargo', 'jogger', 'baggy', 'wide', 'denim', 'jeans', 'shorts'],
    bottomNeg: ['trouser', 'formal', 'dress', 'slack'],
    colorPos: ['black', 'grey', 'navy', 'white', 'brown', 'beige', 'khaki', 'olive'],
  },
  Casual: {
    topPos: ['tee', 'tshirt', 'polo', 'shirt', 'casual', 'plain'],
    topNeg: ['formal', 'dress', 'blazer', 'suit'],
    bottomPos: ['jeans', 'chino', 'pant', 'pants', 'shorts', 'denim'],
    bottomNeg: ['formal', 'dress', 'slack'],
    colorPos: ['blue', 'navy', 'white', 'grey', 'beige', 'black'],
  },
  Classic: {
    topPos: ['shirt', 'button', 'oxford', 'polo', 'formal', 'dress', 'blazer'],
    topNeg: ['graphic', 'hoodie', 'sweat', 'oversized'],
    bottomPos: ['trouser', 'chino', 'dress', 'straight', 'formal', 'pants'],
    bottomNeg: ['cargo', 'jogger', 'shorts', 'baggy', 'ripped'],
    colorPos: ['black', 'navy', 'white', 'grey', 'khaki', 'beige', 'brown'],
  },
  Athleisure: {
    topPos: ['tee', 'tshirt', 'hoodie', 'sweat', 'tank', 'track', 'sport'],
    topNeg: ['shirt', 'formal', 'dress', 'button', 'blazer'],
    bottomPos: ['jogger', 'shorts', 'track', 'sweat', 'athletic'],
    bottomNeg: ['trouser', 'formal', 'dress', 'chino', 'slack'],
    colorPos: ['black', 'grey', 'navy', 'white', 'olive'],
  },
  Sporty: {
    topPos: ['active', 'sport', 'tee', 'tshirt', 'dry', 'tank', 'running'],
    topNeg: ['shirt', 'formal', 'dress', 'button', 'blazer', 'knit'],
    bottomPos: ['shorts', 'jogger', 'track', 'running', 'sport', 'athletic'],
    bottomNeg: ['trouser', 'formal', 'dress', 'chino', 'slack', 'jeans', 'denim'],
    colorPos: ['black', 'grey', 'navy', 'white', 'blue'],
  },
};

const LOOK_CONFIG = [
  { id: 'look_1', title: 'Look 1: Signature Pairing', badge: 'Top Match', baseScore: 98 },
  { id: 'look_2', title: 'Look 2: Contemporary Alternative', badge: 'Modern Twist', baseScore: 94 },
  { id: 'look_3', title: 'Look 3: Versatile Contrast', badge: 'Casual Shift', baseScore: 89 },
];

// ── Outfit Scoring Helpers ───────────────────────────────────────────────────

/** Maps descriptive UI style labels (e.g. "Corporate Sharp") to scoring rules. */
const resolveStyleRules = (style) => {
  if (STYLE_RULES[style]) return STYLE_RULES[style];
  const norm = (style || '').toLowerCase();
  if (norm.includes('corporate') || norm.includes('formal') || norm.includes('executive')) return STYLE_RULES.Corporate;
  if (norm.includes('smart') || norm.includes('refined')) return STYLE_RULES['Smart Casual'];
  if (norm.includes('street') || norm.includes('edgy') || norm.includes('tropical') || norm.includes('party')) return STYLE_RULES.Streetwear;
  if (norm.includes('sport') || norm.includes('performance') || norm.includes('gym')) return STYLE_RULES.Sporty;
  if (norm.includes('athleisure') || norm.includes('jogger')) return STYLE_RULES.Athleisure;
  if (norm.includes('casual') || norm.includes('linen') || norm.includes('outdoor')) return STYLE_RULES.Casual;
  if (norm.includes('classic') || norm.includes('evening')) return STYLE_RULES.Classic;
  return STYLE_RULES.Minimalist;
};

/** Scores one garment using style keywords, color harmony, and formality penalties. */
const scoreGarment = (item, posKeywords, negKeywords, rules, isFormal) => {
  const text = `${item.name} ${item.color} ${item.category}`.toLowerCase();
  const color = (item.color || '').toLowerCase();
  let score = 0;

  posKeywords.forEach((kw) => { if (text.includes(kw)) score += 3; });
  negKeywords.forEach((kw) => { if (text.includes(kw)) score -= 5; });
  rules.colorPos.forEach((c) => { if (color.includes(c)) score += 2; });

  if (isFormal) {
    if (['graphic', 'tshirt', 'tee', 'hoodie', 'sweat'].some((kw) => text.includes(kw))) {
      score -= 10;
    }

    const category = (item.category || '').toLowerCase();
    if (BOTTOM_CATEGORIES.includes(category) && !FORMAL_BOTTOM_KEYWORDS.some((kw) => text.includes(kw))) {
      score -= 8;
    }
    if (TOP_CATEGORIES.includes(category) && !FORMAL_TOP_KEYWORDS.some((kw) => text.includes(kw))) {
      score -= 6;
    }

    ['cargo', 'baggy', 'wide', 'jogger', 'shorts', 'ripped'].forEach((kw) => {
      if (text.includes(kw)) score -= 8;
    });
  }

  return score;
};

/** Splits wardrobe items into tops and bottoms while guarding against miscategorized names. */
const splitTopsAndBottoms = (availableItems) => {
  const allTops = availableItems.filter((item) => {
    const cat = (item.category || '').toLowerCase();
    const name = (item.name || '').toLowerCase();
    return TOP_CATEGORIES.includes(cat) && !BOTTOM_NAME_KEYWORDS.some((kw) => name.includes(kw));
  });

  const allBottoms = availableItems.filter((item) => {
    const cat = (item.category || '').toLowerCase();
    const name = (item.name || '').toLowerCase();
    return BOTTOM_CATEGORIES.includes(cat) && !TOP_NAME_KEYWORDS.some((kw) => name.includes(kw));
  });

  return { allTops, allBottoms };
};

/** Excludes previously shown items only if at least one suitable alternative remains. */
const filterWithNoveltyGuard = (items, posKw, negKw, rules, isFormal, excludeSet) => {
  const remaining = items.filter((item) => !excludeSet.has(String(item._id)));
  const hasGoodOption = remaining.some((item) => scoreGarment(item, posKw, negKw, rules, isFormal) >= 0);
  return (remaining.length > 0 && hasGoodOption) ? remaining : items;
};

/** Builds all candidate (top, bottom) pairings and picks up to 3 distinct looks. */
const pickDiverseOutfitPairs = (scoredTops, scoredBottoms) => {
  const allPairs = [];

  if (scoredTops.length > 0 && scoredBottoms.length > 0) {
    for (const top of scoredTops) {
      for (const bottom of scoredBottoms) {
        allPairs.push({
          top: top.item,
          bottom: bottom.item,
          topScore: top.score,
          bottomScore: bottom.score,
          totalScore: top.score + bottom.score,
        });
      }
    }
    allPairs.sort((a, b) => b.totalScore - a.totalScore);
  } else if (scoredTops.length > 0) {
    scoredTops.forEach((top) => allPairs.push({ top: top.item, bottom: null, totalScore: top.score }));
  } else {
    scoredBottoms.forEach((bottom) => allPairs.push({ top: null, bottom: bottom.item, totalScore: bottom.score }));
  }

  if (allPairs.length === 0) return [];

  const pairKey = (pair) => `${pair.top?._id || 'none'}_${pair.bottom?._id || 'none'}`;
  const selected = [];
  const seen = new Set();

  const pushUnique = (pair) => {
    if (!pair || seen.has(pairKey(pair))) return;
    selected.push(pair);
    seen.add(pairKey(pair));
  };

  // Look 1: Highest-scoring overall pairing
  const best = allPairs[0];
  pushUnique(best);

  // Look 2: Prefer swapping either the top or the bottom
  const alt1 = allPairs.find((p) =>
    !seen.has(pairKey(p)) &&
    ((p.top?._id !== best.top?._id && p.bottom?._id === best.bottom?._id) ||
     (p.bottom?._id !== best.bottom?._id && p.top?._id === best.top?._id))
  ) || allPairs.find((p) => !seen.has(pairKey(p)));
  pushUnique(alt1);

  // Look 3: Prefer a completely fresh variation
  const alt2 = allPairs.find((p) =>
    !seen.has(pairKey(p)) &&
    p.top?._id !== best.top?._id &&
    p.bottom?._id !== (alt1?.bottom?._id || best.bottom?._id)
  ) || allPairs.find((p) => !seen.has(pairKey(p)));
  pushUnique(alt2);

  return selected;
};

// ── Groq LLM Copywriting Helpers ─────────────────────────────────────────────

/** Calls Groq models in priority order until one succeeds. */
const callGroqWithFallback = async (messages) => {
  let lastError;
  for (const model of GROQ_MODELS) {
    try {
      console.log(`Trying Groq model: ${model}`);
      const completion = await groq.chat.completions.create({
        messages,
        model,
        temperature: 0.7,
        max_tokens: 500,
      });
      console.log(`Success with model: ${model}`);
      return completion;
    } catch (err) {
      const code = err?.error?.error?.code || err?.code || '';
      const isModelIssue = code === 'model_not_found' || code === 'model_decommissioned' || err?.status === 404;
      const isRateLimit = code === 'rate_limit_exceeded' || err?.status === 429;
      if (isModelIssue || isRateLimit) {
        console.warn(`Model ${model} unavailable/rate-limited (${code}), trying next...`);
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('All Groq models failed. Check your API key or model availability.');
};

/** Generates short styling explanations for each selected outfit via Groq. */
const generateStylingNotes = async (selectedPairs, occasion, style) => {
  try {
    const summaryText = selectedPairs
      .map((pair, idx) => {
        const items = [pair.top, pair.bottom].filter(Boolean);
        return `Look ${idx + 1}: ${items.map((i) => `${i.color} ${i.name} (${i.category})`).join(' + ')}`;
      })
      .join('\n');

    const messages = [
      {
        role: 'system',
        content: 'You are an elite fashion copywriter. Return ONLY valid JSON in format: {"look_1": "1-2 sentence note", "look_2": "1-2 sentence note", "look_3": "1-2 sentence note"}. No thinking blocks, no markdown formatting outside JSON.',
      },
      {
        role: 'user',
        content: `Occasion: ${occasion}. Aesthetic: ${style}.\nOutfit Combinations:\n${summaryText}\nProvide a sharp 1-2 sentence styling note for each look explaining why the colors and silhouettes fit the occasion.`,
      },
    ];

    const completion = await callGroqWithFallback(messages);
    let rawContent = completion.choices[0]?.message?.content?.trim() || '';

    // Strip chain-of-thought tags emitted by reasoning models before parsing JSON.
    const thinkEnd = rawContent.lastIndexOf('</think>');
    if (thinkEnd !== -1) rawContent = rawContent.substring(thinkEnd + 8).trim();

    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : {};
  } catch (err) {
    console.warn('Could not generate styling reasons via Groq:', err.message);
    return {};
  }
};

// ── Virtual Try-On Helpers ───────────────────────────────────────────────────

const detectClothType = (category, garmentName) => {
  const nameLower = (garmentName || '').toLowerCase();
  if (category === 'lower' || LOWER_VTON_KEYWORDS.some((kw) => nameLower.includes(kw))) {
    return 'lower';
  }
  if (category === 'overall' || DRESS_VTON_KEYWORDS.some((kw) => nameLower.includes(kw))) {
    return 'overall';
  }
  return category || 'upper';
};

const extractOotdUrl = (hfImage) => {
  if (Array.isArray(hfImage) && hfImage[0]?.image?.url) return hfImage[0].image.url;
  if (hfImage?.url) return hfImage.url;
  if (typeof hfImage === 'string') return hfImage;
  return null;
};

/** Runs multi-engine Hugging Face diffusion (IDM-VTON + OOTDiffusion fallback). */
const runVirtualTryOnEngine = async ({ clothType, humanImageUrl, garmentUrl, garmentName }) => {
  const hfOptions = process.env.HF_TOKEN ? { token: process.env.HF_TOKEN } : {};
  const engineErrors = [];

  if (clothType === 'lower' || clothType === 'overall') {
    try {
      console.log(`Attempting OOTDiffusion (${clothType})...`);
      const app = await client('levihsu/OOTDiffusion', hfOptions);
      const result = await app.predict('/process_dc', [
        handle_file(humanImageUrl),
        handle_file(garmentUrl),
        clothType === 'overall' ? 'Dress' : 'Lower-body',
        1, 20, 2, -1,
      ]);
      const url = extractOotdUrl(result?.data?.[0]);
      if (url) return url;
    } catch (err) {
      engineErrors.push(`OOTDiffusion: ${err.message}`);
      console.warn('OOTDiffusion failed:', err.message);
    }
  } else {
    // Primary upper-body model
    try {
      console.log('Attempting IDM-VTON for upper-body garment...');
      const app = await client('yisol/IDM-VTON', hfOptions);
      const result = await app.predict('/tryon', [
        { background: handle_file(humanImageUrl), layers: [], composite: null },
        handle_file(garmentUrl),
        garmentName || 'A fashionable piece of clothing',
        true, false, 20, 42,
      ]);
      const hfImage = result?.data?.[0];
      const url = hfImage?.url || (typeof hfImage === 'string' ? hfImage : null);
      if (url) return url;
    } catch (err) {
      engineErrors.push(`IDM-VTON: ${err.message}`);
      console.warn('IDM-VTON failed, trying OOTDiffusion /process_hd fallback:', err.message);
    }

    // Fallback upper-body model
    try {
      console.log('Fallback: Attempting OOTDiffusion (/process_hd) for upper-body...');
      const app = await client('levihsu/OOTDiffusion', hfOptions);
      const result = await app.predict('/process_hd', [
        handle_file(humanImageUrl),
        handle_file(garmentUrl),
        1, 20, 2, -1,
      ]);
      const url = extractOotdUrl(result?.data?.[0]);
      if (url) return url;
    } catch (err) {
      engineErrors.push(`OOTDiffusion: ${err.message}`);
      console.warn('OOTDiffusion (/process_hd) fallback failed:', err.message);
    }
  }

  throw new Error(engineErrors.join(' | ') || 'AI Model did not return an image URL. Please retry.');
};

// ── Route Controllers ────────────────────────────────────────────────────────

// @desc    Generate up to 3 curated outfits (deterministic scoring + Groq styling copy)
// @route   POST /api/ai/generate
// @access  Public
const generateOutfit = async (req, res) => {
  try {
    const { occasion, style, availableItems, excludeIds = [] } = req.body;

    if (!occasion || !style) {
      return res.status(400).json({ message: 'Please provide occasion and style.' });
    }
    if (!Array.isArray(availableItems) || availableItems.length === 0) {
      return res.status(400).json({ message: 'No items in wardrobe to style.' });
    }

    const rules = resolveStyleRules(style);
    const isFormal = FORMAL_OCCASIONS.includes(occasion);
    const excludeSet = new Set(excludeIds.map(String));

    const { allTops, allBottoms } = splitTopsAndBottoms(availableItems);
    const tops = filterWithNoveltyGuard(allTops, rules.topPos, rules.topNeg, rules, isFormal, excludeSet);
    const bottoms = filterWithNoveltyGuard(allBottoms, rules.bottomPos, rules.bottomNeg, rules, isFormal, excludeSet);

    if (tops.length === 0 && bottoms.length === 0) {
      return res.status(400).json({ message: 'No tops or bottoms found in wardrobe.' });
    }

    const scoredTops = tops
      .map((item) => ({ item, score: scoreGarment(item, rules.topPos, rules.topNeg, rules, isFormal) }))
      .sort((a, b) => b.score - a.score);

    const scoredBottoms = bottoms
      .map((item) => ({ item, score: scoreGarment(item, rules.bottomPos, rules.bottomNeg, rules, isFormal) }))
      .sort((a, b) => b.score - a.score);

    const selectedPairs = pickDiverseOutfitPairs(scoredTops, scoredBottoms);
    if (selectedPairs.length === 0) {
      return res.status(400).json({ message: 'No valid outfit combinations could be formed.' });
    }

    const reasonsMap = await generateStylingNotes(selectedPairs, occasion, style);

    const outfits = selectedPairs.map((pair, idx) => {
      const config = LOOK_CONFIG[idx] || {
        id: `look_${idx + 1}`,
        title: `Look ${idx + 1}: Curated Styling`,
        badge: 'Recommended',
        baseScore: Math.max(80, 95 - idx * 5),
      };

      const items = [pair.top, pair.bottom].filter(Boolean);
      const fallbackReason = items.length === 2
        ? `${items[0].color} ${items[0].name} paired with ${items[1].color} ${items[1].name} offers a sharp, balanced silhouette aligned with ${occasion}.`
        : `A refined ${style.toLowerCase()} piece chosen to complement your ${occasion} plans.`;

      return {
        id: config.id,
        title: config.title,
        badge: config.badge,
        matchScore: config.baseScore,
        selected_ids: items.map((i) => String(i._id)),
        items,
        styling_reason: (reasonsMap[config.id] || fallbackReason).trim(),
      };
    });

    console.log(`Generated ${outfits.length} combinations for [${style}/${occasion}]`);
    return res.json({
      success: true,
      outfits,
      selected_ids: outfits[0]?.selected_ids || [],
      styling_reason: outfits[0]?.styling_reason || `A curated ${style} look for ${occasion}.`,
    });
  } catch (error) {
    console.error('Outfit generation error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to generate outfit. Please try again.', error: error.message });
  }
};

// @desc    Virtual try-on (JWT-gated, deducts 1 credit only after success)
// @route   POST /api/ai/try-on
// @access  Private (requires auth + active Pro pass or >= 1 credit)
const generateTryOn = async (req, res) => {
  try {
    const userId = req.user?.id;
    const incomingChainToken = req.headers['x-vton-chain-token'] || req.body?.chainToken;
    let usedChainPass = false;

    // Pass 2 of a "Full Outfit" try-on consumes a server-issued single-use token (no extra credit).
    if (incomingChainToken) {
      if (!consumeChainToken(incomingChainToken, userId)) {
        return res.status(402).json({
          message: 'Virtual Try-On pass expired. Please start a new try-on.',
          code: 'PAYMENT_REQUIRED',
        });
      }
      usedChainPass = true;
    } else {
      const { allowed, entitlement } = await checkVtonAccess(userId);
      if (!allowed) {
        return res.status(402).json({
          message: 'You have 0 Virtual Try-On credits left. Buy a credit pack or upgrade to Pro to continue.',
          code: 'PAYMENT_REQUIRED',
          entitlement,
        });
      }
    }

    const { garmentUrl, garmentName, garmentImageUrl, category, expectChain } = req.body;
    const uploadedFile = req.file || (Array.isArray(req.files) ? req.files[0] : null);
    const humanImageUrl = uploadedFile?.path;
    const finalGarmentUrl = garmentUrl || garmentImageUrl;
    const finalGarmentName = garmentName || 'Garment';

    if (!humanImageUrl) {
      return res.status(400).json({ message: 'Please upload a photo of yourself.' });
    }
    if (!finalGarmentUrl) {
      return res.status(400).json({ message: 'Garment image URL is required.' });
    }

    const clothType = detectClothType(category, finalGarmentName);
    console.log(`Starting VTON try-on: garment="${finalGarmentName}", type=${clothType}`);

    const hfImageUrl = await runVirtualTryOnEngine({
      clothType,
      humanImageUrl,
      garmentUrl: finalGarmentUrl,
      garmentName: finalGarmentName,
    });

    // Convert temporary HF URL to base64 so frontend rendering never hits expired links or CORS.
    const imgResponse = await axios.get(hfImageUrl, { responseType: 'arraybuffer', timeout: 60000 });
    const base64Image = `data:image/jpeg;base64,${Buffer.from(imgResponse.data).toString('base64')}`;

    const updatedEntitlement = usedChainPass
      ? await getOrInitEntitlement(userId)
      : (await consumeVtonCredit(userId)).entitlement;

    const nextChainToken = (!usedChainPass && expectChain === 'true')
      ? issueChainToken(userId)
      : null;

    console.log(`VTON inference complete! (${clothType})`);
    return res.json({
      success: true,
      image_url: base64Image,
      resultImageUrl: base64Image,
      chainToken: nextChainToken,
      entitlement: updatedEntitlement,
    });
  } catch (error) {
    console.error('VTON Error:', error.message);
    const isQuotaError = /quota|rate limit|gpu/i.test(error.message || '');
    return res.status(500).json({
      message: isQuotaError
        ? 'The free Hugging Face GPU quota is temporarily full. Add HF_TOKEN in Render env vars or try again in a minute.'
        : 'Failed to generate try-on. The AI server may be busy — please try again in a moment.',
      error: error.message,
    });
  }
};

module.exports = {
  generateOutfit,
  generateTryOn,
};
