import express from 'express';
import { agentHubService } from '../services/agentHub.service.js';
import { authService } from '../services/auth.service.js';

const router = express.Router();

// List all nodes (Local + Registered Remote Agents)
router.get('/', (req, res) => {
  try {
    const isOwner = req.user?.role === 'owner';
    const rawNodes = agentHubService.getNodesListForUi();

    // Only expose agent token to owner users
    const nodes = rawNodes.map((n) => {
      if (isOwner) return n;
      const { token, ...publicNode } = n;
      return publicNode;
    });

    res.json({ nodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create a new remote node & generate AGENT_TOKEN (Owner only)
router.post('/', authService.requireOwner(), (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Sunucu adı en az 2 karakter olmalıdır.' });
    }

    const created = agentHubService.createNode(name);
    res.json({
      success: true,
      node: created,
      nodes: agentHubService.getNodesListForUi()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a remote node (Owner only)
router.delete('/:id', authService.requireOwner(), (req, res) => {
  try {
    const { id } = req.params;
    if (id === 'local') {
      return res.status(400).json({ error: 'Varsayılan Local (Ana Sunucu) silinemez.' });
    }
    agentHubService.deleteNode(id);
    res.json({
      success: true,
      message: 'Sunucu silindi.',
      nodes: agentHubService.getNodesListForUi()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

