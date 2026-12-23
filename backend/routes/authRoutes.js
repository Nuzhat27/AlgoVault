const express = require('express');
const auth = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const { register, login, me, updateTheme, updateProfile, changePassword } = require('../controllers/authController');

const router = express.Router();

router.post('/register', asyncHandler(register));
router.post('/login', asyncHandler(login));
router.get('/me', auth, asyncHandler(me));
router.patch('/theme', auth, asyncHandler(updateTheme));
router.patch('/profile', auth, asyncHandler(updateProfile));
router.post('/change-password', auth, asyncHandler(changePassword));

module.exports = router;
