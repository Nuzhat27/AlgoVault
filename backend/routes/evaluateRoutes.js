const express = require('express');
const auth = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const { evaluateTranscript, evaluatorStatus } = require('../controllers/evaluateController');

const router = express.Router();
router.use(auth);

router.get('/status', asyncHandler(evaluatorStatus));
router.post('/', asyncHandler(evaluateTranscript));

module.exports = router;
