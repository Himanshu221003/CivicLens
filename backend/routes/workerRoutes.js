const express = require('express');
const workerController = require('../controllers/workerController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect, authorize('worker'));

router.get('/tasks', workerController.getWorkerTasks);
router.patch('/tasks/:id/accept', workerController.acceptTask);
router.patch('/tasks/:id/reject', workerController.rejectTask);
router.patch('/tasks/:id/start', upload.array('images', 5), workerController.startTask);
router.patch('/tasks/:id/progress', upload.array('images', 5), workerController.addTaskProgress);
router.patch('/tasks/:id/resolve', upload.array('images', 5), workerController.resolveTask);

module.exports = router;
