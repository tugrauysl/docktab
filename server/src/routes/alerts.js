import express from 'express';
import { AlertsDB } from '../db/database.js';
import { authService } from '../services/auth.service.js';

const router = express.Router();

// Get alert logs
router.get('/logs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '50', 10);
    const logs = AlertsDB.getRecentLogs(limit);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get alert rules
router.get('/rules', (req, res) => {
  try {
    const rules = AlertsDB.getRules();
    res.json(rules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update alert rule (Admin only)
router.put('/rules/:id', authService.requireAdmin(), (req, res) => {
  try {
    const { id } = req.params;
    const { threshold, enabled } = req.body;
    const updates = {};
    if (threshold !== undefined) updates.threshold = parseFloat(threshold);
    if (enabled !== undefined) updates.enabled = enabled ? 1 : 0;

    AlertsDB.updateRule(id, updates);
    res.json({ success: true, message: 'Kural güncellendi' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

