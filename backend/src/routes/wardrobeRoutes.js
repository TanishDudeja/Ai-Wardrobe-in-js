const express = require('express');
const router = express.Router();
const { getItems, addItem, deleteItem } = require('../controllers/wardrobeController');
const { upload } = require('../config/cloudinary');
const { requireAuth } = require('../middleware/authMiddleware');

router.route('/')
  .get(requireAuth, getItems)
  .post(requireAuth, upload.single('image'), addItem);

router.route('/:id').delete(requireAuth, deleteItem);

module.exports = router;
