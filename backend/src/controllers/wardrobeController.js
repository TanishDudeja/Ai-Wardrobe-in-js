const { supabase, isSupabaseConfigured } = require('../config/supabase');

const ALLOWED_CATEGORIES = ['tops', 'bottoms', 'outerwear', 'shoes', 'accessories'];

const normalizeItem = (item) => ({
  _id: item.id,
  id: item.id,
  userId: item.user_id,
  name: item.name,
  category: item.category,
  color: item.color,
  imageUrl: item.image_url,
  createdAt: item.created_at,
  updatedAt: item.updated_at,
});

const ensureSupabase = (res) => {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      message: 'Database service is not configured on the server.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return false;
  }
  return true;
};

// @desc    Get authenticated user's wardrobe items from Supabase PostgreSQL
// @route   GET /api/wardrobe
// @access  Private (Supabase JWT)
const getItems = async (req, res) => {
  if (!ensureSupabase(res)) return;

  try {
    const userId = req.user.id;
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getItems error:', error.message);
      return res.status(500).json({ message: 'Failed to load wardrobe items.', error: error.message });
    }

    return res.json((data || []).map(normalizeItem));
  } catch (error) {
    console.error('Error fetching wardrobe items:', error.message);
    return res.status(500).json({ message: 'Server Error', error: error.message });
  }
};

// @desc    Add a new clothing item for the authenticated user
// @route   POST /api/wardrobe
// @access  Private (Supabase JWT)
const addItem = async (req, res) => {
  if (!ensureSupabase(res)) return;

  try {
    const { name, category, color } = req.body;
    const imageUrl = req.file ? req.file.path : req.body.imageUrl;
    const normalizedCategory = String(category || '').trim().toLowerCase();

    if (!name?.trim() || !normalizedCategory || !color?.trim() || !imageUrl) {
      return res.status(400).json({
        message: 'Please provide all required fields, including an image.',
      });
    }

    if (!ALLOWED_CATEGORIES.includes(normalizedCategory)) {
      return res.status(400).json({
        message: `Invalid category. Must be one of: ${ALLOWED_CATEGORIES.join(', ')}.`,
      });
    }

    const { data, error } = await supabase
      .from('items')
      .insert([
        {
          user_id: req.user.id,
          name: name.trim(),
          category: normalizedCategory,
          color: color.trim(),
          image_url: imageUrl,
        },
      ])
      .select('*')
      .single();

    if (error) {
      console.error('Supabase addItem error:', error.message);
      return res.status(500).json({ message: 'Failed to save wardrobe item.', error: error.message });
    }

    return res.status(201).json(normalizeItem(data));
  } catch (error) {
    console.error('Error adding wardrobe item:', error.message);
    return res.status(500).json({ message: 'Server Error', error: error.message });
  }
};

// @desc    Delete a wardrobe item owned by the authenticated user
// @route   DELETE /api/wardrobe/:id
// @access  Private (Supabase JWT)
const deleteItem = async (req, res) => {
  if (!ensureSupabase(res)) return;

  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: 'Item ID is required.' });
    }

    const { data, error } = await supabase
      .from('items')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('Supabase deleteItem error:', error.message);
      return res.status(500).json({ message: 'Failed to delete item.', error: error.message });
    }

    if (!data) {
      return res.status(404).json({ message: 'Item not found or not owned by this user.' });
    }

    return res.json({ success: true, message: 'Item deleted successfully', id: data.id });
  } catch (error) {
    console.error('Error deleting wardrobe item:', error.message);
    return res.status(500).json({ message: 'Server Error', error: error.message });
  }
};

module.exports = {
  getItems,
  addItem,
  deleteItem,
};
